import base64
import hashlib
import json
import os
import re
import secrets
import subprocess
import time
import urllib.error
import urllib.request
import uuid
import sys
sys.path.insert(0, "/usr/local/lib/gaia-nemisis-delivery")
from briefing_adapter import adapt_briefing
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

ISSUER = "gaia-nemisis-auth"
AUTH = "http://127.0.0.1:3101/auth/me"

ALLOWED_ATTACH_EXT = {
    ".pdf", ".png", ".jpg", ".jpeg", ".webp", ".svg", ".csv", ".txt", ".json", ".xlsx", ".docx"
}
FORBIDDEN_ATTACH_EXT = {
    ".exe", ".sh", ".bat", ".cmd", ".ps1", ".js", ".mjs", ".php", ".py", ".html", ".htm", ".dll", ".so", ".msi"
}
ALL_SUPPORTED_SKUS = {
    "documentos_pdf", "redacao_comercial", "planilhas_inteligentes", "ebook_profissional",
    "identidade_visual", "site_profissional", "landing_page", "loja_virtual",
    "sistema_personalizado", "automacao_processos", "legendas20", "calendario30",
    "auditoria", "relatorio", "configuracao", "free", "starter", "pro", "studio"
}
SCOPED_SOLUTION_SKUS = {"loja_virtual", "sistema_personalizado", "automacao_processos"}


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


opener = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect())


def portal_query(query, values, readonly=True):
    encoded = base64.b64encode(json.dumps(values, ensure_ascii=False).encode("utf-8")).decode("ascii")
    query = query.replace("PAYLOAD_B64", encoded)
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-h", "/var/run/postgresql", "-d", "gaia_nemisis", "-v", "ON_ERROR_STOP=1"],
        input=query,
        capture_output=True,
        text=True,
        timeout=12,
        check=True,
        env={
            "PATH": "/usr/bin:/bin",
            "PGOPTIONS": "-c statement_timeout=8000 -c default_transaction_read_only=" + ("on" if readonly else "off"),
        },
    )
    return json.loads(result.stdout)


def auth_query(query, values):
    encoded = base64.b64encode(json.dumps(values, ensure_ascii=False).encode("utf-8")).decode("ascii")
    query = query.replace("PAYLOAD_B64", encoded)
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-h", "/var/run/postgresql", "-d", "gaia_nemisis_auth", "-v", "ON_ERROR_STOP=1"],
        input=query, capture_output=True, text=True, timeout=12, check=True,
        env={"PATH": "/usr/bin:/bin", "PGOPTIONS": "-c statement_timeout=8000"},
    )
    return json.loads(result.stdout)


def token_hash(token_header):
    raw = str(token_header or "")
    if raw.startswith("Bearer "):
        raw = raw[7:]
    return hashlib.sha256(raw.encode("utf-8")).hexdigest()


def is_revoked(token_header):
    h = token_hash(token_header)
    rev = portal_query(
        """
        WITH payload AS (
            SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
        )
        SELECT to_json(gaia_portal_v1.is_session_revoked(j->>'h')) FROM payload;
        """,
        {"h": h},
        True,
    )
    return bool(rev)


def identity(token):
    if is_revoked(token):
        return None, 401
    request = urllib.request.Request(AUTH, headers={"Authorization": token, "Accept": "application/json"})
    try:
        with opener.open(request, timeout=8) as response:
            if response.status != 200:
                return None, 403
            data = json.loads(response.read(16384))
    except urllib.error.HTTPError as error:
        if error.code in (401, 403):
            return None, error.code
        raise

    user = data.get("data", {})
    subject = user.get("account_subject")
    if (
        data.get("success") is not True
        or user.get("email_verified") is not True
        or not isinstance(subject, str)
        or not re.fullmatch(r"[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}", subject, re.I)
    ):
        return None, 403
    return subject.lower(), 200


def summary(subject):
    query = """
SELECT coalesce(json_agg(q),'[]'::json)
FROM (
    SELECT project_count, open_tickets
    FROM gaia_portal_v1.read_account_summary(:'issuer', :'subject')
) q;
"""
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-h", "/var/run/postgresql", "-d", "gaia_nemisis", "-v", "ON_ERROR_STOP=1", "-v", "issuer=" + ISSUER, "-v", "subject=" + subject],
        input=query,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
        env={"PATH": "/usr/bin:/bin", "PGOPTIONS": "-c default_transaction_read_only=on -c statement_timeout=5000"},
    )
    rows = json.loads(result.stdout)
    if len(rows) > 1:
        raise RuntimeError("Vinculo duplicado")
    if not rows:
        return {"linked": False, "project_count": 0, "open_tickets": 0}
    return {"linked": True, "project_count": int(rows[0]["project_count"]), "open_tickets": int(rows[0]["open_tickets"])}


def account_link(subject):
    query = """
SELECT coalesce(json_agg(q),'[]'::json)
FROM (
    SELECT customer_id::text AS customer_id
    FROM gaia_portal_v1.read_account_summary(:'issuer', :'subject')
) q;
"""
    result = subprocess.run(
        ["psql", "-X", "-qAt", "-h", "/var/run/postgresql", "-d", "gaia_nemisis", "-v", "ON_ERROR_STOP=1", "-v", "issuer=" + ISSUER, "-v", "subject=" + subject],
        input=query,
        capture_output=True,
        text=True,
        timeout=10,
        check=True,
        env={"PATH": "/usr/bin:/bin", "PGOPTIONS": "-c default_transaction_read_only=on -c statement_timeout=5000"},
    )
    rows = json.loads(result.stdout)
    if len(rows) > 1:
        raise RuntimeError("Vinculo duplicado")
    return rows[0]["customer_id"] if rows else None


class Handler(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def reply(self, status, data):
        content = json.dumps(data, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Content-Length", str(len(content)))
        self.end_headers()
        self.wfile.write(content)

    def authenticate(self):
        pass
        if self.headers.get("Host") != "127.0.0.1:8093":
            self.reply(403, {"success": False})
            return None
        token = self.headers.get("Authorization", "")
        if token.strip() in ('','Bearer'):
            pass
            m=re.search(r'(?:gaia_session|gaia_token|session)=([^;]+)',ck)
            if m: token='Bearer '+m.group(1)
        if not re.fullmatch(r"Bearer [A-Za-z0-9._-]{20,4096}", token):
            self.reply(401, {"success": False})
            return None
        try:
            subject, code = identity(token)
        except Exception:
            self.reply(503, {"success": False})
            return None
        if not subject:
            self.reply(code or 403, {"success": False})
            return None
        return subject

    def _require_admin(self):
        subject = self.authenticate()
        if not subject:
            return None, None
        try:
            info = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.verify_admin_subject('gaia-nemisis-auth', j->>'account') FROM payload;
                """,
                {"account": subject},
                True,
            )
            open('/tmp/admin-identity.log','a').write(str(subject)[:8]+' is_admin='+str(info.get('is_admin'))+'\n');
            if info.get("is_admin") is not True:
                self.reply(403, {"success": False, "code": "ADMIN_ONLY", "message": "Acesso restrito ao administrador autorizado."})
                return None, None
            return subject, info
        except Exception:
            self.reply(503, {"success": False})
            return None, None

    def _log_admin(self, subject, action, detail):
        try:
            portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT coalesce(to_json(gaia_portal_v1.log_admin_action('gaia-nemisis-auth', j->>'account', j->>'action', j->'detail')), 'null'::json) FROM payload;
                """,
                {"account": subject, "action": action, "detail": detail},
                False,
            )
        except Exception:
            pass

    def _read_json_body(self):
        if self.headers.get("Transfer-Encoding"):
            raise ValueError()
        if self.headers.get_content_type() != "application/json":
            return None, 415
        size = int(self.headers.get("Content-Length", "0"))
        if not 2 <= size <= 32768:
            raise ValueError()
        self.connection.settimeout(15)
        raw = self.rfile.read(size)
        if len(raw) != size:
            raise ValueError()
        body = json.loads(raw)
        if not isinstance(body, dict):
            raise ValueError()
        return body, 200


    def _handle_admin_users_list(self):
        subject, info = self._require_admin()
        if not subject:
            return
        from urllib.parse import urlparse, parse_qs
        qs = parse_qs(urlparse(self.path).query)
        search = (qs.get("search") or [""])[0][:120]
        try:
            limit = min(max(int((qs.get("limit") or ["50"])[0]), 1), 100)
            offset = max(int((qs.get("offset") or ["0"])[0]), 0)
        except Exception:
            return self.reply(400, {"success": False, "code": "BAD_PAGINATION"})
        try:
            data = auth_query(
                "WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) "
                "SELECT gaia_admin_v1.list_users(j->>'admin', j->>'search', (j->>'limit')::int, (j->>'offset')::int) FROM payload;",
                {"admin": subject, "search": search, "limit": limit, "offset": offset})
            plans = portal_query(
                "WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) "
                "SELECT gaia_portal_v1.admin_user_plans(j->>'admin') FROM payload;",
                {"admin": subject}, True)
        except Exception:
            return self.reply(503, {"success": False})
        if isinstance(data, dict) and data.get("error"):
            return self.reply(403, {"success": False, "code": data["error"]})
        by_plan = {}
        for u in data.get("users", []):
            p = (plans or {}).get(u["id"]) or {}
            u["plan_sku"] = p.get("plan_sku") or "free"
            u["plan_status"] = p.get("plan_status")
            u["period_end"] = p.get("period_end")
            by_plan[u["plan_sku"]] = by_plan.get(u["plan_sku"], 0) + 1
        data["by_plan_page"] = by_plan
        self._log_admin(subject, "users_list", {"search_len": len(search), "returned": len(data.get("users", []))})
        return self.reply(200, {"success": True, "data": data})

    def _handle_admin_users_delete(self):
        subject, info = self._require_admin()
        if not subject:
            return
        try:
            body, code = self._read_json_body()
        except Exception:
            return self.reply(400, {"success": False, "code": "BAD_BODY"})
        if body is None:
            return self.reply(code or 400, {"success": False})
        target = str(body.get("user_id") or "")
        confirm = str(body.get("confirm_email") or "")
        if not re.fullmatch(r"[a-f0-9-]{36}", target, re.I):
            return self.reply(400, {"success": False, "code": "BAD_USER_ID"})
        self._log_admin(subject, "user_delete_attempt", {"target": target})
        try:
            out = auth_query(
                "WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) "
                "SELECT gaia_admin_v1.delete_user(j->>'admin', (j->>'target')::uuid, j->>'confirm') FROM payload;",
                {"admin": subject, "target": target, "confirm": confirm})
        except Exception:
            return self.reply(503, {"success": False})
        if isinstance(out, dict) and out.get("error"):
            self._log_admin(subject, "user_delete_rejected", {"target": target, "error": out["error"]})
            status = 404 if out["error"] == "NOT_FOUND" else 403 if out["error"] == "ADMIN_ONLY" else 400
            return self.reply(status, {"success": False, "code": out["error"]})
        cleanup = {}
        try:
            cleanup = portal_query(
                "WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) "
                "SELECT gaia_portal_v1.admin_delete_user_cleanup(j->>'admin', j->>'target') FROM payload;",
                {"admin": subject, "target": target}, False)
        except Exception:
            cleanup = {"error": "CLEANUP_FAILED"}
        self._log_admin(subject, "user_deleted", {"target": target, "email": out.get("email"), "cleanup": cleanup})
        return self.reply(200, {"success": True, "data": {"deleted": True, "cleanup": cleanup}})


    def _handle_lgpd_export(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            auth = auth_query("WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) SELECT gaia_admin_v1.lgpd_export((j->>'subject')::uuid) FROM payload;", {"subject": subject})
            portal = portal_query("WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) SELECT gaia_portal_v1.lgpd_export(j->>'subject') FROM payload;", {"subject": subject}, True)
        except Exception:
            return self.reply(503, {"success": False})
        if not auth or not auth.get("perfil"):
            return self.reply(404, {"success": False, "code": "NOT_FOUND"})
        self._log_admin(subject, "lgpd_export", {})
        return self.reply(200, {"success": True, "data": {"exportado_em": __import__("datetime").datetime.utcnow().isoformat()+"Z", "conta": auth, "portal": portal}})

    def _handle_lgpd_delete(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            email = str(body.get("email") or "").strip()
            senha = str(body.get("senha") or "")
            if not email or not senha:
                return self.reply(400, {"success": False, "code": "CONFIRM_REQUIRED"})
            # reautenticacao: login com e-mail+senha precisa ser do mesmo subject
            req = urllib.request.Request("http://127.0.0.1:3101/auth/login", data=json.dumps({"email": email, "senha": senha}).encode(), headers={"Content-Type": "application/json"}, method="POST")
            try:
                with opener.open(req, timeout=8) as resp:
                    login = json.loads(resp.read(16384))
            except urllib.error.HTTPError:
                return self.reply(403, {"success": False, "code": "REAUTH_FAILED"})
            tok = (login.get("data") or {}).get("token") or login.get("token") or (login.get("data") or {}).get("access_token")
            if tok:
                who, code = identity("Bearer " + tok)
                if who != subject:
                    return self.reply(403, {"success": False, "code": "REAUTH_MISMATCH"})
            elif login.get("success") is not True:
                return self.reply(403, {"success": False, "code": "REAUTH_FAILED"})
            out = auth_query("WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) SELECT gaia_admin_v1.delete_self((j->>'subject')::uuid, j->>'confirm') FROM payload;", {"subject": subject, "confirm": email})
            if isinstance(out, dict) and out.get("error"):
                self._log_admin(subject, "lgpd_delete_rejected", {"error": out["error"]})
                return self.reply(403, {"success": False, "code": out["error"]})
            cleanup = portal_query("WITH payload AS (SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j) SELECT gaia_portal_v1.lgpd_delete_cleanup(j->>'subject', j->>'th') FROM payload;", {"subject": subject, "th": token_hash(self.headers.get("Authorization", ""))}, False)
            self._log_admin(subject, "lgpd_deleted", {"email": out.get("email"), "cleanup": cleanup})
            return self.reply(200, {"success": True, "data": {"deleted": True, "cleanup": cleanup}})
        except Exception:
            return self.reply(503, {"success": False})

    def do_GET(self):
        if self.path.split('?')[0] in ('/api/admin/users', '/api/client/admin/users'):
            return self._handle_admin_users_list()
        if self.path.split('?')[0] == '/api/portal/lgpd/export':
            return self._handle_lgpd_export()
        if self.path.startswith('/auth/google/callback'):
            return self._handle_auth_google_proxy('GET')
        if self.path.startswith("/auth/google/callback"):
            return self.reply(200,{"success":True,"message":"Login Google recebido. Volte para a area do cliente.","redirect":"/cliente.html"})
        if self.headers.get("Host") != "127.0.0.1:8093":
            return self.reply(403, {"success": False})
        if self.path == "/health":
            return self.reply(200, {"status": "online"})
        if self.path == "/internal/token-status":
            subject = self.authenticate()
            if not subject:
                return
            return self.reply(200, {"success": True, "valid": True, "account_subject": subject})

        if self.path == "/internal/account-link":
            subject = self.authenticate()
            if not subject:
                return
            try:
                cid = account_link(subject)
                return self.reply(200, {"success": True, "account_subject": subject, "customer_id": cid})
            except Exception:
                return self.reply(503, {"success": False})

        if self.path == "/api/portal/resumo":
            subject = self.authenticate()
            if not subject:
                return
            try:
                return self.reply(200, {"success": True, "data": summary(subject)})
            except Exception:
                return self.reply(503, {"success": False})

        if self.path == "/api/admin/overview":
            return self._handle_admin_overview()

        if self.path == "/api/admin/expansion" or self.path == "/api/admin/expansion.csv":
            # Reuse strict admin authentication from _handle_admin_overview by verifying session
            if not self._is_authorized_admin():
                return self.reply(403, {"success": False, "error": "admin_required"})
            import json as _j, csv as _csv, io as _io
            def _rj(fp):
                try:
                    return _j.loads(Path(fp).read_text(encoding="utf-8"))
                except Exception:
                    return {}
            from pathlib import Path as _P
            Path = _P
            mk = _rj("/var/lib/gaia-marketing/status.json")
            az = _rj("/var/lib/gaia-azure/status.json")
            if self.path == "/api/admin/expansion.csv":
                buf = _io.StringIO()
                w = _csv.writer(buf)
                w.writerow(["arm", "locale", "target_captured", "target_qualified", "target_mautic_synced", "target_emails_sent", "bottleneck_code", "bottleneck_detail"])
                bn = mk.get("bottleneck") or {}
                for t in (mk.get("daily_targets") or []):
                    w.writerow([t.get("arm"), t.get("locale"), t.get("target_captured"), t.get("target_qualified"), t.get("target_mautic_synced"), t.get("target_emails_sent"), bn.get("code", ""), bn.get("detail", "")])
                raw = buf.getvalue().encode("utf-8")
                self.send_response(200)
                self.send_header("Content-Type", "text/csv; charset=utf-8")
                self.send_header("Content-Disposition", "attachment; filename=gaia-expansion-daily.csv")
                self.send_header("Content-Length", str(len(raw)))
                self.end_headers()
                self.wfile.write(raw)
                return
            oh_runs = []
            try:
                for fp in sorted(_P("/var/lib/gaia-openhands/runs").glob("*.json"), reverse=True):
                    if fp.name == "latest.json": continue
                    oh_runs.append(_j.loads(fp.read_text(encoding="utf-8")))
                    if len(oh_runs) >= 10: break
            except Exception:
                pass
            return self.reply(200, {"success": True, "azure": az, "marketing": mk, "openhands_runs": oh_runs})

        if self.path == "/api/portal/pedidos":
            subject = self.authenticate()
            if not subject:
                return
            try:
                data = portal_query(
                    """
                    WITH payload AS (
                        SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                    )
                    SELECT gaia_portal_v1.list_account_orders(j->>'account') FROM payload;
                    """,
                    {"account": subject},
                    True,
                )
                return self.reply(200, {"success": True, "data": data})
            except Exception:
                return self.reply(503, {"success": False})

        if self.path == "/api/portal/assinatura":
            subject = self.authenticate()
            if not subject:
                return
            try:
                data = portal_query(
                    """
                    WITH payload AS (
                        SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                    )
                    SELECT gaia_portal_v1.read_subscription_workspace(j->>'account') FROM payload;
                    """,
                    {"account": subject},
                    True,
                )
                return self.reply(200, {"success": True, "data": data})
            except Exception:
                return self.reply(503, {"success": False})

        if self.path == "/api/portal/detalhes":
            subject = self.authenticate()
            if not subject:
                return
            try:
                data = portal_query(
                    """
                    WITH payload AS (
                        SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                    )
                    SELECT gaia_portal_v1.read_details(j->>'account') FROM payload;
                    """,
                    {"account": subject},
                    True,
                )
                return self.reply(200, {"success": True, "data": data})
            except Exception:
                return self.reply(503, {"success": False})

        return self.reply(404, {"success": False})

    def _is_authorized_admin(self):
        subject, _info = self._require_admin()
        return bool(subject)

    def _handle_admin_overview(self):
        subject, info = self._require_admin()
        if not subject:
            return
        try:
            with open("/var/lib/gaia-admin/snapshot.json", "r", encoding="utf-8") as fh:
                snap = json.load(fh)
        except Exception:
            return self.reply(503, {"success": False, "message": "Snapshot administrativo indisponivel."})
        try:
            audit = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.list_admin_audit('gaia-nemisis-auth', j->>'account') FROM payload;
                """,
                {"account": subject},
                True,
            )
        except Exception:
            audit = []
        snap["admin_email"] = info.get("email")
        snap["admin_role"] = info.get("role")
        snap["audit_log"] = audit if isinstance(audit, list) else []
        # Visitas sincronizadas (2026-12-23, ordem do David): contador
        # proprio local, leitura fresca a cada overview (polling 60s).
        # Falha do contador nao derruba o admin.
        try:
            import urllib.request as _ur
            with _ur.urlopen("http://127.0.0.1:8097/summary?days=30", timeout=3) as _r:
                snap["traffic"] = json.loads(_r.read().decode("utf-8"))
        except Exception:
            snap["traffic"] = {"error": "contador_indisponivel"}
        self._log_admin(subject, "overview_read", {"source": "admin_panel"})
        return self.reply(200, {"success": True, "data": snap})

    def _handle_admin_agent_run(self):
        subject, _info = self._require_admin()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            agent = str(body.get("agent") or "").strip().upper()
            prompt = str(body.get("prompt") or "").strip()
            if agent not in ("HUNTER", "SALES", "QUALITY", "SUPPORT", "CREATIVE", "DEVELOPER"):
                raise ValueError()
            if not 5 <= len(prompt) <= 2000:
                raise ValueError()
        except Exception:
            return self.reply(400, {"success": False, "message": "Agente ou prompt invalido."})
        self._log_admin(subject, "agent_run", {"agent": agent, "prompt_len": len(prompt)})
        try:
            req = urllib.request.Request(
                "http://127.0.0.1:8090/api/task",
                data=json.dumps({"agent": agent, "prompt": prompt}).encode("utf-8"),
                headers={"Host": "127.0.0.1:8090", "Origin": "http://127.0.0.1:8090", "Content-Type": "application/json", "Accept": "application/json"},
                method="POST",
            )
            with opener.open(req, timeout=21) as resp:
                data = json.loads(resp.read(262144).decode("utf-8"))
                return self.reply(resp.status, {"success": resp.status == 200, "data": data})
        except urllib.error.HTTPError as exc:
            try:
                err_obj = json.loads(exc.read(65536).decode("utf-8"))
            except Exception:
                err_obj = {"error": f"HTTP {exc.code}"}
            return self.reply(exc.code, {"success": False, "message": err_obj.get("error", "Falha no agente.")})
        except Exception:
            return self.reply(503, {"success": False, "message": "Central de agentes indisponivel ou tempo limite excedido."})

    def _handle_auth_logout(self):
        if self.headers.get("Host") != "127.0.0.1:8093":
            return self.reply(403, {"success": False})
        token = self.headers.get("Authorization", "")
        if not re.fullmatch(r"Bearer [A-Za-z0-9._-]{20,4096}", token):
            return self.reply(200, {"success": True, "revoked": False})
        subject = None
        try:
            subject, _code = identity(token)
        except Exception:
            subject = None
        try:
            res = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.revoke_session_token(j->>'h', j->>'account') FROM payload;
                """,
                {"h": token_hash(token), "account": subject or ""},
                False,
            )
            return self.reply(200, {"success": True, "revoked": bool(res.get("revoked"))})
        except Exception:
            return self.reply(503, {"success": False})

    def _handle_public_contato(self):
        if self.headers.get("Host") != "127.0.0.1:8093":
            return self.reply(403, {"success": False})
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            if str(body.get("website") or body.get("website_url") or "").strip():
                return self.reply(400, {"success": False, "code": "SPAM_REJECTED", "message": "Solicitação inválida."})
            name = str(body.get("name") or "").strip()
            email = str(body.get("email") or "").strip()
            company = str(body.get("company") or "").strip()[:120]
            service_code = str(body.get("service_code") or "").strip().upper()
            message = str(body.get("message") or "").strip()
            consent = body.get("consent_accepted") is True
            origin = str(body.get("source_page") or "https://gaia.lamayoai.com")[:200]
            is_test = body.get("test_isolation") is True and email.lower().endswith(".invalid")
            if not (2 <= len(name) <= 120 and 5 <= len(email) <= 254 and 1 <= len(service_code) <= 30 and 10 <= len(message) <= 2000):
                raise ValueError()
        except Exception:
            return self.reply(400, {"success": False, "message": "Verifique os dados informados."})

        try:
            data = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.create_inbound_lead(
                    j->>'name', j->>'email', j->>'company', j->>'service_code', j->>'message',
                    coalesce((j->>'consent_accepted')::boolean, false), j->>'origin', coalesce((j->>'is_test')::boolean, false)
                ) FROM payload;
                """,
                {"name": name, "email": email, "company": company, "service_code": service_code, "message": message, "consent_accepted": consent, "origin": origin, "is_test": is_test},
                False,
            )
            if data.get("accepted") is True:
                return self.reply(201, {"success": True, "data": data})
            if data.get("reason") == "opted_out":
                return self.reply(409, {"success": False, "code": "OPTED_OUT", "message": "Este e-mail optou por não receber comunicações comerciais."})
            return self.reply(400, {"success": False, "code": data.get("reason"), "message": "Verifique os dados e confirme a autorização de contato."})
        except Exception:
            return self.reply(503, {"success": False})

    def _handle_portal_contratacao(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            sku = str(body.get("sku") or "").strip().lower()
            if sku not in ALL_SUPPORTED_SKUS:
                raise ValueError()
        except Exception:
            return self.reply(400, {"success": False, "message": "Produto inválido."})

        req_token = secrets.token_hex(32)
        try:
            created = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.create_authenticated_checkout(
                    j->>'account', j->>'sku', j->>'token'
                ) FROM payload;
                """,
                {"account": subject, "sku": sku, "token": req_token},
                False,
            )
            if created.get("accepted") is not True:
                return self.reply(400, {"success": False, "message": "Produto não suportado."})
        except Exception:
            return self.reply(503, {"success": False})

        deadline = time.monotonic() + 14.0
        while time.monotonic() < deadline:
            try:
                cur = portal_query(
                    """
                    WITH payload AS (
                        SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                    )
                    SELECT gaia_portal_v1.read_authenticated_checkout(
                        j->>'account', j->>'token'
                    ) FROM payload;
                    """,
                    {"account": subject, "token": req_token},
                    True,
                )
                if cur.get("status") == "ready":
                    return self.reply(200, {"success": True, "data": {"order_ref": cur.get("order_ref"), "offer_url": cur.get("offer_url"), "checkout_url": cur.get("checkout_url")}})
                if cur.get("status") == "failed":
                    return self.reply(503, {"success": False, "message": "Falha ao preparar checkout."})
            except Exception:
                return self.reply(503, {"success": False})
            time.sleep(0.4)
        return self.reply(503, {"success": False, "message": "Tempo limite ao preparar checkout no Mercado Pago."})

    def _validate_attachments(self, raw_atts):
        if raw_atts is None:
            return []
        if not isinstance(raw_atts, list) or len(raw_atts) > 5:
            raise ValueError("INVALID_ATTACHMENTS")
        cleaned = []
        for item in raw_atts:
            if not isinstance(item, dict):
                raise ValueError("INVALID_ATTACHMENTS")
            name = str(item.get("name") or "").strip()
            if not 3 <= len(name) <= 120 or "/" in name or "\\" in name or ".." in name:
                raise ValueError("DANGEROUS_ATTACHMENT_NAME")
            low = name.lower()
            ext = "." + low.rsplit(".", 1)[-1] if "." in low else ""
            if ext in FORBIDDEN_ATTACH_EXT or ext not in ALLOWED_ATTACH_EXT:
                raise ValueError("DANGEROUS_ATTACHMENT_TYPE")
            size_b = int(item.get("size_bytes", 0))
            if not 1 <= size_b <= 5242880:
                raise ValueError("ATTACHMENT_SIZE_LIMIT")
            sha_hex = str(item.get("sha256") or "").strip().lower()
            if sha_hex and not re.fullmatch(r"[a-f0-9]{64}", sha_hex):
                raise ValueError("ATTACHMENT_SHA_INVALID")
            cleaned.append({"name": name, "ext": ext, "size_bytes": size_b, "sha256": sha_hex, "mime": str(item.get("mime") or "")[:80]})
        return cleaned

    def _handle_portal_briefings(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            order_ref = str(body.get("order_ref") or "").strip()
            briefing = body.get("briefing")
            if not (4 <= len(order_ref) <= 100 and isinstance(briefing, dict) and briefing):
                raise ValueError("INVALID_BRIEFING")
            if not (briefing.get("brand") or briefing.get("marca") or briefing.get("title") or briefing.get("titulo")):
                raise ValueError("MISSING_BRAND_OR_TITLE")
            attachments = self._validate_attachments(body.get("attachments"))
            payload_sha = hashlib.sha256(json.dumps(briefing, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()
        except ValueError as exc:
            code = str(exc) or "INVALID_BRIEFING"
            msg = "Anexo nao permitido ou acima do limite (max. 5 arquivos de ate 5 MB em formato seguro)." if "ATTACHMENT" in code else "Dados do briefing inválidos."
            return self.reply(400, {"success": False, "code": code, "message": msg})
        except Exception:
            return self.reply(400, {"success": False, "message": "Dados do briefing inválidos."})

        try:
            orders = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT coalesce(jsonb_agg(m), '[]'::jsonb) FROM gaia_portal_v1.order_mirror m, payload
                WHERE m.order_ref = payload.j->>'order_ref' AND m.account_subject = payload.j->>'account';
                """,
                {"account": subject, "order_ref": order_ref},
                True,
            )
            if orders and orders[0].get("sku") in SCOPED_SOLUTION_SKUS and briefing.get("scope_confirmed") is not True:
                return self.reply(400, {"success": False, "code": "SCOPE_CONFIRMATION_REQUIRED", "message": "Soluções modulares exigem confirmação explícita de escopo."})

            if len(orders) == 1 and orders[0].get("sku") in {"planilhas_inteligentes", "relatorio", "loja_virtual"}:
                try:
                    adapt_briefing(orders[0]["sku"], briefing)
                except (ValueError, TypeError, KeyError, OverflowError):
                    return self.reply(400, {"success": False, "code": "REAL_ITEMS_REQUIRED", "message": "Informe os dados reais dos itens no formulário atualizado."})

            data = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.submit_order_briefing(
                    j->>'account', j->>'order_ref', j->'briefing', j->>'sha', j->'attachments'
                ) FROM payload;
                """,
                {"account": subject, "order_ref": order_ref, "briefing": briefing, "sha": payload_sha, "attachments": attachments},
                False,
            )
            if data.get("accepted") is True:
                return self.reply(200 if data.get("idempotent") else 201, {"success": True, "data": data})
            reason = data.get("reason", "")
            if reason == "already_delivered":
                return self.reply(409, {"success": False, "code": reason, "message": "Entrega já concluída para este pedido; use os chamados de suporte para revisões."})
            if reason in ("order_not_found", "order_not_eligible"):
                return self.reply(403, {"success": False, "code": reason, "message": "Pedido não pertencente a esta conta ou ainda não elegível."})
            return self.reply(400, {"success": False, "code": reason})
        except Exception:
            return self.reply(503, {"success": False})

    def _handle_claim_order(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            order_ref = str(body.get("order_ref") or "").strip()
            proof = str(body.get("proof_token") or "").strip()
            if not (4 <= len(order_ref) <= 100 and 12 <= len(proof) <= 256):
                raise ValueError()
            proof_sha = hashlib.sha256(proof.encode("utf-8")).hexdigest()
        except Exception:
            return self.reply(400, {"success": False, "message": "Informe a referência do pedido e o token de comprovação."})

        try:
            data = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.claim_order_with_proof(
                    j->>'account', j->>'order_ref', j->>'proof_sha'
                ) FROM payload;
                """,
                {"account": subject, "order_ref": order_ref, "proof_sha": proof_sha},
                False,
            )
            if data.get("claimed") is True:
                return self.reply(200, {"success": True, "data": data})
            reason = data.get("reason", "")
            if reason == "already_owned_by_other":
                return self.reply(409, {"success": False, "code": reason, "message": "Este pedido já está vinculado a outro titular."})
            return self.reply(403, {"success": False, "code": reason or "PROOF_INVALID", "message": "Não foi possível comprovar a titularidade deste pedido."})
        except Exception:
            return self.reply(503, {"success": False})

    def _handle_workspace_create(self):
        subject = self.authenticate()
        if not subject:
            return
        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            kind = str(body.get("kind") or "").strip().lower()
            name = str(body.get("name") or "").strip()
            ikey = str(body.get("idempotency_key") or "").strip()
            meta = body.get("metadata") if isinstance(body.get("metadata"), dict) else {}
            if kind not in ("brand", "channel", "task") or not 2 <= len(name) <= 120 or not 8 <= len(ikey) <= 120:
                raise ValueError()
        except Exception:
            return self.reply(400, {"success": False, "message": "Dados do item do workspace inválidos."})

        try:
            data = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.create_workspace_item(
                    j->>'account', j->>'kind', j->>'name', j->'metadata', j->>'ikey'
                ) FROM payload;
                """,
                {"account": subject, "kind": kind, "name": name, "metadata": meta, "ikey": ikey},
                False,
            )
            if data.get("allowed") is True:
                return self.reply(200 if data.get("idempotent") else 201, {"success": True, "data": data})
            reason = data.get("reason", "")
            if reason == "quota_exceeded":
                return self.reply(403, {"success": False, "code": reason, "message": "Limite do seu plano atingido para este recurso."})
            if reason.startswith("subscription_not_active_") or reason == "no_subscription_linked":
                return self.reply(403, {"success": False, "code": reason, "message": "Sua assinatura não está ativa para criar novos recursos."})
            return self.reply(400, {"success": False, "code": reason})
        except Exception:
            return self.reply(503, {"success": False})

    def _handle_auth_google_proxy(self, method):
        import http.client
        length=int(self.headers.get('Content-Length') or 0)
        if length<0 or length>16384:
            return self.reply(413, {'success': False})
        body=self.rfile.read(length) if method=='POST' and length else None
        headers={'Host':'gaia.lamayoai.com','X-Forwarded-Proto':'https'}
        for name in ('Content-Type','Cookie','Authorization','Origin','Referer','User-Agent','X-Forwarded-For'):
            value=self.headers.get(name)
            if value: headers[name]=value
        conn=http.client.HTTPConnection('127.0.0.1',3101,timeout=15)
        try:
            conn.request(method,self.path,body=body,headers=headers)
            resp=conn.getresponse(); data=resp.read(1048576)
            self.send_response(resp.status)
            for name in ('Content-Type','Location','Cache-Control'):
                value=resp.getheader(name)
                if value: self.send_header(name,value)
            for name,value in resp.getheaders():
                if name.lower()=='set-cookie': self.send_header('Set-Cookie',value)
            self.send_header('Content-Length',str(len(data))); self.end_headers()
            if method!='HEAD': self.wfile.write(data)
        except Exception:
            return self.reply(502, {'success': False})
        finally:
            conn.close()
    def do_POST(self):
        if self.path.split('?')[0] == '/api/admin/users/delete':
            return self._handle_admin_users_delete()
        if self.path.split('?')[0] == '/api/portal/lgpd/delete':
            return self._handle_lgpd_delete()
        if self.path == '/auth/google':
            return self._handle_auth_google_proxy('POST')
        if self.path == "/auth/logout":
            return self._handle_auth_logout()
        if self.path == "/api/admin/agent-run":
            return self._handle_admin_agent_run()
        if self.path == "/api/public/contato":
            return self._handle_public_contato()
        if self.path == "/api/portal/contratacao":
            return self._handle_portal_contratacao()
        if self.path == "/api/portal/briefings":
            return self._handle_portal_briefings()
        if self.path == "/api/portal/reivindicar-pedido":
            return self._handle_claim_order()
        if self.path == "/api/portal/workspace":
            return self._handle_workspace_create()
        if self.path != "/api/portal/chamados":
            return self.reply(404, {"success": False})

        subject = self.authenticate()
        if not subject:
            return

        try:
            body, st = self._read_json_body()
            if st != 200:
                return self.reply(st, {"success": False})
            title = body["title"]
            description = body["description"]
            if not isinstance(title, str) or not isinstance(description, str) or not 5 <= len(title.strip()) <= 160 or not 10 <= len(description.strip()) <= 3000:
                raise ValueError()
            values = {
                "account": subject,
                "project": str(uuid.UUID(body["project_id"])),
                "request": str(uuid.UUID(body["request_id"])),
                "title": title,
                "description": description,
            }
        except Exception:
            return self.reply(400, {"success": False})

        try:
            data = portal_query(
                """
                WITH payload AS (
                    SELECT convert_from(decode('PAYLOAD_B64','base64'),'UTF8')::jsonb AS j
                )
                SELECT gaia_portal_v1.create_support_request(
                    j->>'account', (j->>'project')::uuid, j->>'title', j->>'description', (j->>'request')::uuid
                ) FROM payload;
                """,
                values,
                False,
            )
            if data.get("rate_limited"):
                return self.reply(429, {"success": False})
            if data.get("accepted") is not True:
                return self.reply(403, {"success": False})
            return self.reply(201, {"success": True, "data": data})
        except Exception:
            return self.reply(503, {"success": False})


SupportHandler = Handler

ThreadingHTTPServer(("127.0.0.1", 8093), SupportHandler).serve_forever()
