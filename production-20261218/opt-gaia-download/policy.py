import hashlib
import json
import os
import re
import sqlite3
import stat
import subprocess
import tempfile
import time
import urllib.error
import urllib.request
import zipfile
from pathlib import Path

BASE = Path("/var/lib/gaia-operacao-comercial")
GRANTS = Path("/var/lib/gaia-download/authorizations")
BRIEFS = Path("/var/lib/gaia-pedidos/briefings")
PACKAGES = Path("/var/lib/gaia-entregas/comercial-privado")
TEST_ORDERS_FILE = Path("/var/lib/gaia-download/test-fixtures/orders-test.json")
AUDIT_LOG = Path("/var/lib/gaia-download/audit.jsonl")
ISSUER = "gaia-nemisis-auth"
DEFAULT_TTL_SECONDS = 7 * 86400


def require(condition, message):
    if not condition:
        raise ValueError(message)


def sha(data):
    return hashlib.sha256(data).hexdigest()


def valid_key(key):
    return isinstance(key, str) and bool(re.fullmatch(r"[a-f0-9]{64}", key))


def audit_event(action, key, subject, outcome, reason, size_bytes=0, test_isolation=False):
    entry = {
        "ts": int(time.time()),
        "action": str(action),
        "order_sha256": str(key or "")[:64],
        "account_subject": str(subject or "")[:64],
        "outcome": str(outcome),
        "reason": str(reason)[:120],
        "bytes": int(size_bytes or 0),
        "test_isolation": bool(test_isolation),
    }
    try:
        AUDIT_LOG.parent.mkdir(parents=True, exist_ok=True)
        flags = os.O_WRONLY | os.O_CREAT | os.O_APPEND | getattr(os, "O_NOFOLLOW", 0)
        fd = os.open(AUDIT_LOG, flags, 0o600)
        with os.fdopen(fd, "a", encoding="utf-8") as fh:
            fh.write(json.dumps(entry, ensure_ascii=False) + "\n")
            fh.flush()
    except Exception:
        pass


def read_private(path, limit=1000000):
    fd = os.open(path, os.O_RDONLY | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as f:
        info = os.fstat(f.fileno())
        require(stat.S_ISREG(info.st_mode), "FILE_TYPE")
        require(info.st_uid == 0, "FILE_OWNER")
        require(info.st_mode & 0o077 == 0, "FILE_MODE")
        require(info.st_size <= limit, "FILE_SIZE")
        raw = f.read(limit + 1)
        require(len(raw) <= limit, "FILE_LIMIT")
        return raw


def read_json(path):
    return json.loads(read_private(path))


def atomic_json(path, data):
    path.parent.mkdir(parents=True, exist_ok=True)
    fd, temp = tempfile.mkstemp(dir=path.parent)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            json.dump(data, f, indent=2, ensure_ascii=False)
            f.flush()
            os.fsync(f.fileno())
        os.chmod(temp, 0o600)
        os.replace(temp, path)
    finally:
        if os.path.exists(temp):
            os.unlink(temp)


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


_PORTAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), _NoRedirect())


def verify_link(subject, customer, token=None):
    if token:
        req = urllib.request.Request(
            "http://127.0.0.1:8093/internal/account-link",
            headers={"Host": "127.0.0.1:8093", "Authorization": token, "Accept": "application/json"},
            method="GET",
        )
        try:
            with _PORTAL_OPENER.open(req, timeout=8) as resp:
                data = json.loads(resp.read(16384))
        except urllib.error.HTTPError as exc:
            if exc.code in (401, 403):
                raise ValueError("ACCOUNT_LINK_INVALID") from exc
            raise
        require(
            data.get("success") is True
            and str(data.get("account_subject") or "").lower() == str(subject).lower()
            and str(data.get("customer_id") or "") == str(customer),
            "ACCOUNT_LINK_INVALID",
        )
        return

    query = """
        SELECT count(*)
        FROM gaia_portal_v1.read_account_summary(
            :'issuer',:'subject'
        )
        WHERE customer_id::text=:'customer';
    """

    result = subprocess.run(
        [
            "runuser",
            "-u",
            "gaia_portal_reader",
            "--",
            "psql",
            "-X",
            "-qAt",
            "-h",
            "/var/run/postgresql",
            "-d",
            "gaia_nemisis",
            "-v",
            "ON_ERROR_STOP=1",
            "-v",
            "issuer=" + ISSUER,
            "-v",
            "subject=" + subject,
            "-v",
            "customer=" + customer,
        ],
        input=query,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
    )

    require(result.stdout.strip() == "1", "ACCOUNT_LINK_INVALID")


def verify_payment(record, state):
    # Dados de teste isolados explicitamente marcados nao tocam orders.sqlite3.
    if (
        record.get("test_isolation") is True
        and state.get("test_isolation") is True
        and str(record.get("order_ref", "")).startswith("qa-test-download-")
    ):
        fixtures = json.loads(read_private(TEST_ORDERS_FILE, 200000))
        row = fixtures.get(record["order_ref"])
        require(isinstance(row, dict), "ORDER_NOT_FOUND")
        require(row.get("test_isolation") is True, "ORDER_NOT_ISOLATED")
        require(row.get("customer") == state["account_subject"], "PAYMENT_ACCOUNT_MISMATCH")
        require(row.get("sku") == state["sku"], "SKU_MISMATCH")
        require(
            row.get("kind") == "item"
            and int(row.get("eligible", 0)) == 1
            and int(row.get("fulfilled", 0)) == 0,
            "PAYMENT_NOT_ELIGIBLE",
        )
        return

    uri = "file:/var/lib/gaia-nemisis-payments/orders.sqlite3?mode=ro"
    with sqlite3.connect(uri, uri=True, timeout=5) as db:
        db.execute("PRAGMA query_only=ON")
        rows = db.execute(
            """
            SELECT
                o.customer,
                o.sku,
                o.kind,
                d.eligible,
                d.fulfilled
            FROM billing_orders o
            JOIN billing_deliveries d
              ON d.ref=o.ref
            WHERE o.ref=?
        """,
            (record["order_ref"],),
        ).fetchall()

    require(len(rows) == 1, "ORDER_NOT_FOUND")
    customer, sku, kind, eligible, fulfilled = rows[0]
    require(customer == state["account_subject"], "PAYMENT_ACCOUNT_MISMATCH")
    require(sku == state["sku"], "SKU_MISMATCH")
    require(kind == "item" and eligible == 1 and fulfilled == 0, "PAYMENT_NOT_ELIGIBLE")


def verify_zip(data, expected):
    import io

    with zipfile.ZipFile(io.BytesIO(data)) as archive:
        entries = archive.infolist()
        names = archive.namelist()
        require(0 < len(names) <= 2000 and len(names) == len(set(names)), "ZIP_ENTRIES")
        require(set(names) == set(expected), "ZIP_MANIFEST_MISMATCH")
        require(sum(x.file_size for x in entries) <= 200000000, "ZIP_EXPANSION_LIMIT")
        for entry in entries:
            path = Path(entry.filename)
            require(
                not path.is_absolute() and ".." not in path.parts and "\\" not in entry.filename,
                "ZIP_PATH",
            )
            require(not stat.S_ISLNK(entry.external_attr >> 16), "ZIP_SYMLINK")
            require(sha(archive.read(entry)) == expected[entry.filename], "ZIP_FILE_HASH")
        require(archive.testzip() is None, "ZIP_CRC")


def validate_order(key, subject=None, check_package=True, token=None):
    require(valid_key(key), "ORDER_KEY")

    state_path = BASE / "state" / (key + ".json")
    state_raw = read_private(state_path)
    state = json.loads(state_raw)

    if subject is not None:
        require(state.get("account_subject") == subject, "ACCOUNT_MISMATCH")

    require(
        state.get("order_sha256") == key
        and state.get("issuer") == ISSUER
        and state.get("status") == "ready_for_authenticated_delivery"
        and state.get("editorial_review") == "approved"
        and state.get("technical_validation") == "passed",
        "ORDER_NOT_APPROVED",
    )

    decision_path = BASE / "decisoes" / (key + ".json")
    decision_raw = read_private(decision_path)
    decision = json.loads(decision_raw)

    require(
        sha(decision_raw) == state["editorial_decision_sha256"]
        and decision["decision"] == "aprovar"
        and decision["order_sha256"] == key
        and decision["package_sha256"] == state["package_sha256"]
        and decision["briefing_sha256"] == state["briefing_sha256"],
        "EDITORIAL_DECISION_INVALID",
    )

    records = []
    for path in BRIEFS.glob("*.json"):
        raw = read_private(path, 200000)
        if sha(raw) != state["briefing_sha256"]:
            continue
        record = json.loads(raw)
        if sha(record["order_ref"].encode()) == key:
            records.append(record)

    require(len(records) == 1, "BRIEFING_NOT_FOUND")
    record = records[0]
    require(record.get("production_authorized") is True, "PRODUCTION_NOT_AUTHORIZED")

    for field in ("issuer", "customer_id", "account_subject", "approval_reference"):
        require(record[field] == state[field], "BRIEFING_IDENTITY_MISMATCH")

    verify_link(state["account_subject"], state["customer_id"], token=token)
    verify_payment(record, state)
    require(state["package"] == key + ".zip", "PACKAGE_NAME")

    data = None
    if check_package:
        data = read_private(PACKAGES / (key + ".zip"), 100000000)
        require(sha(data) == state["package_sha256"], "PACKAGE_HASH")
        verify_zip(data, state["files"])

    return state, sha(state_raw), data


def verify_grant(grant, state, state_hash):
    require(grant.get("status") == "authorized", "DOWNLOAD_NOT_AUTHORIZED")
    require(
        grant.get("order_sha256") == state["order_sha256"]
        and grant.get("state_sha256") == state_hash
        and grant.get("package_sha256") == state["package_sha256"]
        and grant.get("account_subject") == state["account_subject"],
        "DOWNLOAD_NOT_AUTHORIZED",
    )
    now = int(time.time())
    exp = int(grant.get("expires_at") or (int(grant.get("authorized_at") or 0) + DEFAULT_TTL_SECONDS))
    require(now <= exp, "DOWNLOAD_GRANT_EXPIRED")


def safe_filename(sku, key):
    slug = re.sub(r"[^a-z0-9_-]+", "-", str(sku or "produto").lower()).strip("-") or "produto"
    return f"gaia-entrega-{slug[:30]}-{key[:12]}.zip"


def authorize(key, package_hash, reference, ttl_seconds=DEFAULT_TTL_SECONDS):
    require(10 <= len(reference.strip()) <= 500, "REFERENCE")
    ttl = int(ttl_seconds)
    state, state_hash, _ = validate_order(key)
    require(state["package_sha256"] == package_hash, "PACKAGE_HASH_MISMATCH")
    now = int(time.time())
    grant = {
        "status": "authorized",
        "order_sha256": key,
        "state_sha256": state_hash,
        "package_sha256": package_hash,
        "account_subject": state["account_subject"],
        "reference": reference,
        "authorized_at": now,
        "expires_at": now + ttl,
        "test_isolation": bool(state.get("test_isolation") is True),
    }
    atomic_json(GRANTS / (key + ".json"), grant)
    audit_event("authorize", key, state["account_subject"], "ok", "AUTHORIZED", 0, grant["test_isolation"])


def revoke(key):
    require(valid_key(key), "ORDER_KEY")
    path = GRANTS / (key + ".json")
    grant = read_json(path)
    grant["status"] = "revoked"
    grant["revoked_at"] = int(time.time())
    atomic_json(path, grant)
    audit_event("revoke", key, grant.get("account_subject"), "ok", "REVOKED", 0, bool(grant.get("test_isolation")))


def download(key, subject, token=None):
    require(valid_key(key), "ORDER_KEY")
    is_test = False
    try:
        grant = read_json(GRANTS / (key + ".json"))
        is_test = bool(grant.get("test_isolation") is True)
    except FileNotFoundError as exc:
        audit_event("download", key, subject, "denied", "GRANT_NOT_FOUND", 0, False)
        raise FileNotFoundError("GRANT_NOT_FOUND") from exc

    try:
        state, state_hash, data = validate_order(key, subject, True, token=token)
        is_test = is_test or bool(state.get("test_isolation") is True)
        verify_grant(grant, state, state_hash)
        verify_grant(read_json(GRANTS / (key + ".json")), state, state_hash)
    except FileNotFoundError as exc:
        audit_event("download", key, subject, "denied", "FILE_MISSING", 0, is_test)
        raise
    except Exception as exc:
        audit_event("download", key, subject, "denied", str(exc)[:100], 0, is_test)
        raise

    fname = safe_filename(state.get("sku"), key)
    audit_event("download", key, subject, "ok", "DELIVERED", len(data), is_test)
    return data, fname


def list_downloads(subject, token=None):
    result = []
    if not GRANTS.is_dir():
        return result
    for path in sorted(GRANTS.glob("*.json")):
        try:
            grant = read_json(path)
            if grant.get("account_subject") != subject:
                continue
            if grant.get("status") != "authorized":
                continue
            key = path.stem
            state, state_hash, _ = validate_order(key, subject, False, token=token)
            verify_grant(grant, state, state_hash)
            pkg_path = PACKAGES / (key + ".zip")
            size_bytes = pkg_path.stat().st_size if pkg_path.is_file() else 0
            result.append({
                "id": key,
                "sku": state["sku"],
                "sha256": state["package_sha256"],
                "filename": safe_filename(state["sku"], key),
                "bytes": int(size_bytes),
                "authorized_at": int(grant.get("authorized_at") or 0),
                "expires_at": int(grant.get("expires_at") or (int(grant.get("authorized_at") or 0) + DEFAULT_TTL_SECONDS)),
                "test_isolation": bool(grant.get("test_isolation") is True),
            })
        except Exception:
            continue
        if len(result) >= 50:
            break
    return result


def selftest():
    import io

    data = io.BytesIO()
    with zipfile.ZipFile(data, "w") as z:
        z.writestr("teste.txt", b"GAIA QA")
    verify_zip(data.getvalue(), {"teste.txt": sha(b"GAIA QA")})

    now = int(time.time())
    state = {"order_sha256": "a" * 64, "package_sha256": "b" * 64, "account_subject": "account-a"}
    grant = {
        "status": "authorized",
        "order_sha256": "a" * 64,
        "package_sha256": "b" * 64,
        "state_sha256": "c" * 64,
        "account_subject": "account-a",
        "authorized_at": now,
        "expires_at": now + 3600,
    }
    verify_grant(grant, state, "c" * 64)

    cases = [
        {**grant, "status": "revoked"},
        {**grant, "account_subject": "account-b"},
        {**grant, "package_sha256": "d" * 64},
        {**grant, "state_sha256": "e" * 64},
        {**grant, "expires_at": now - 1},
    ]
    for item in cases:
        try:
            verify_grant(item, state, "c" * 64)
        except ValueError:
            continue
        raise RuntimeError("Autorizacao invalida aceita")

    print("POLITICA DE ENTREGA: TESTES ISOLADOS APROVADOS")
