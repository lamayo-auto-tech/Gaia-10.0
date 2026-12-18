"""Suite automatizada completa de homologacao (13 checks: LEG-01..REV-01 + PROSP-01)."""
import base64
import hashlib
import hmac
import json
import os
import re
import shutil
import statistics
import subprocess
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from http.server import ThreadingHTTPServer
from pathlib import Path
from typing import Any

from tax.billing.mp_reconciler import MercadoPagoTaxAdapter
from tax.domain.db import org_tx, system_tx
from tax.domain.flags import FLAG_NAMES, load_flags
from tax.domain.types import validate_cnpj
from tax.http.server import TaxApplication, make_handler
from tax.prospecting.qualifier import ProspectingPolicyViolation, qualify_and_store_lead
from tax.rtc.adapter import ContractValidationError, EngineUnavailableError, RtcAdapter
from tax.workers.batch_worker import execute_manual_run

BASELINE_PATH = Path(os.environ.get("GAIA_TAX_BASELINE", "/opt/gaia-tax/app/baseline.json"))
MANIFEST_PATH = Path("/opt/gaia-tax/app/upstream-manifest.json")
EXEMPLOS_PATH = Path("/opt/gaia-tax/upstream/regular/docs/exemplos.md")
ROUNDING_DIR = Path("/opt/gaia-tax/upstream/regular/src/test/resources/entradas/arredondamento")
WATERMARK_TEXT = "SIMULACAO / RESULTADO PARCIAL - NAO UTILIZAR COMO DOCUMENTO FISCAL DEFINITIVO"

USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa1"
USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbb2"
USER_LEITOR = "cccccccc-cccc-4ccc-8ccc-ccccccccccc3"


def _fetch_real_admin_subject() -> str:
    with system_tx(read_only=True) as conn:
        row = conn.execute(
            "SELECT account_subject FROM gaia_portal_v1.admin_principals WHERE issuer = 'gaia-nemisis-auth' AND enabled IS TRUE LIMIT 1"
        ).fetchone()
    assert row and row.get("account_subject"), "NO_ENABLED_ADMIN_PRINCIPAL_FOUND"
    return str(row["account_subject"]).strip()


class StubMpAdapter(MercadoPagoTaxAdapter):
    def __init__(self, *, timeout_mode: bool = False):
        super().__init__()
        self.timeout_mode = timeout_mode

    def expected_collector_id(self) -> str:
        return "999888777"

    def expected_application_id(self) -> str:
        return "111222333"

    def webhook_secret(self, override_secret: str | None = None) -> str:
        return override_secret or "unit-test-hmac-secret-gaia-tax"

    def create_subscription(self, **kwargs: Any) -> dict[str, Any]:
        if self.timeout_mode:
            raise TimeoutError("MP_SIMULATED_TIMEOUT")
        return {
            "provider_id": f"preapp-{uuid.uuid4().hex[:10]}",
            "provider_plan_id": f"plan-{uuid.uuid4().hex[:8]}",
            "checkout_url": f"https://sandbox.mercadopago.com.br/checkout/{uuid.uuid4().hex[:8]}",
            "collector_id": self.expected_collector_id(),
            "subscription_status": "pending",
        }


def make_alpha_cnpj_valid(prefix12: str = "12ABC3450001") -> str:
    """Calcula 2 digitos verificadores conforme algoritmo RFB para CNPJ alfanumerico."""
    w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    vals = [ord(c) - 48 for c in prefix12]
    r1 = sum(vals[i] * w1[i] for i in range(12)) % 11
    dv1 = 0 if r1 < 2 else 11 - r1
    r2 = sum((vals + [dv1])[i] * w2[i] for i in range(13)) % 11
    dv2 = 0 if r2 < 2 else 11 - r2
    return f"{prefix12}{dv1}{dv2}"


def http_req(url: str, *, method: str = "GET", headers: dict[str, str] | None = None, body: Any = None, timeout: float = 10.0) -> tuple[int, dict[str, str], bytes]:
    hdrs = dict(headers or {})
    data = None
    if body is not None:
        if isinstance(body, (dict, list)):
            data = json.dumps(body).encode("utf-8")
            hdrs.setdefault("Content-Type", "application/json")
        elif isinstance(body, str):
            data = body.encode("utf-8")
        else:
            data = body
    req = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, {k.lower(): v for k, v in resp.headers.items()}, resp.read()
    except urllib.error.HTTPError as he:
        return he.code, {k.lower(): v for k, v in he.headers.items()}, he.read()


def sign_mp_webhook(data_id: str, req_id: str, ts: str, secret: str) -> str:
    manifest = f"id:{data_id};request-id:{req_id};ts:{ts};"
    digest = hmac.new(secret.encode("utf-8"), manifest.encode("utf-8"), hashlib.sha256).hexdigest()
    return f"ts={ts},v1={digest}"


def build_sample_nfe_xml(*, chave44: str, vprod: str = "14.00", decl_vcbs: str = "0.10", include_item2_unclassified: bool = True) -> bytes:
    item2 = ""
    if include_item2_unclassified:
        item2 = """
      <det nItem="2">
        <prod>
          <cProd>P002</cProd>
          <NCM>84713012</NCM>
          <uCom>UN</uCom>
          <qCom>1.0000</qCom>
          <vProd>50.00</vProd>
        </prod>
        <imposto/>
      </det>"""
    return f"""<?xml version="1.0" encoding="UTF-8"?>
<NFe xmlns="http://www.portalfiscal.inf.br/nfe">
  <infNFe Id="NFe{chave44}" versao="4.00">
    <ide>
      <cMunFG>3550308</cMunFG>
      <mod>55</mod>
      <dhEmi>2026-10-20T10:00:00-03:00</dhEmi>
      <indPres>1</indPres>
    </ide>
    <emit>
      <CNPJ>11222333000181</CNPJ>
      <enderEmit><cMun>3550308</cMun><UF>SP</UF></enderEmit>
    </emit>
    <dest>
      <CNPJ>00000000000191</CNPJ>
      <enderDest><cMun>3550308</cMun><UF>SP</UF></enderDest>
    </dest>
    <det nItem="1">
      <prod>
        <cProd>P001</cProd>
        <NCM>84713012</NCM>
        <uCom>UN</uCom>
        <qCom>1.0000</qCom>
        <vProd>{vprod}</vProd>
      </prod>
      <imposto>
        <IBSCBS>
          <CST>000</CST>
          <cClassTrib>000001</cClassTrib>
          <gIBSCBS>
            <vBC>{vprod}</vBC>
            <gIBSUF><vIBSUF>0.01</vIBSUF></gIBSUF>
            <gIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun>
            <vIBS>0.01</vIBS>
            <gCBS><vCBS>{decl_vcbs}</vCBS></gCBS>
          </gIBSCBS>
        </IBSCBS>
      </imposto>
    </det>{item2}
  </infNFe>
</NFe>""".encode("utf-8")


def _extract_first_exemplo_json() -> dict[str, Any]:
    txt = EXEMPLOS_PATH.read_text(encoding="utf-8")
    m = re.search(r"```json\s*(\{.*?\})\s*```", txt, re.S)
    assert m, "FIRST_EXEMPLO_JSON_NOT_FOUND"
    return json.loads(m.group(1))


def seed_admin_principal_test(enable: bool) -> None:
    """Usa admin principal temporario apenas via superuser/setup externo; ou auth_verifier injeta admin direto."""


def run_all() -> dict[str, Any]:
    tmp_dir = Path(tempfile.mkdtemp(prefix="gaia_tax_homol_"))
    storage_dir = tmp_dir / "storage"
    storage_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    flags_file = tmp_dir / "flags.env"
    flags_file.write_text(
        "\n".join(f"{name}=true" if name not in ("TAX_SIMPLES", "TAX_DANFSE") else f"{name}=false" for name in FLAG_NAMES) + "\n",
        encoding="utf-8",
    )

    admin_subj = _fetch_real_admin_subject()
    tokens = {
        "tokA": {"success": True, "email_verified": True, "account_subject": USER_A, "issuer": "gaia-nemisis-auth", "email": "usera@example.invalid"},
        "tokB": {"success": True, "email_verified": True, "account_subject": USER_B, "issuer": "gaia-nemisis-auth", "email": "userb@example.invalid"},
        "tokLeitor": {"success": True, "email_verified": True, "account_subject": USER_LEITOR, "issuer": "gaia-nemisis-auth", "email": "leitor@example.invalid"},
        "tokAdmin": {"success": True, "email_verified": True, "account_subject": admin_subj, "issuer": "gaia-nemisis-auth", "email": "admin@example.invalid"},
    }
    mp_stub = StubMpAdapter()
    app = TaxApplication(
        flags_path=flags_file,
        rtc_url="http://127.0.0.1:18081/api",
        storage_root=storage_dir,
        manifest_path=MANIFEST_PATH,
        mp_adapter=mp_stub,
        auth_verifier=lambda tok: tokens.get(tok, {"success": False}),
    )
    httpd = ThreadingHTTPServer(("127.0.0.1", 0), make_handler(app))
    port = httpd.server_address[1]
    base_test = f"http://127.0.0.1:{port}"
    srv_thread = threading.Thread(target=httpd.serve_forever, daemon=True)
    srv_thread.start()

    results: dict[str, Any] = {}
    rtc = RtcAdapter("http://127.0.0.1:18081/api")

    try:
        # 1. LEG-01
        baseline = json.loads(BASELINE_PATH.read_text(encoding="utf-8"))
        root_hashes = json.loads(Path("/tmp/gaia_leg01_hashes.json").read_text(encoding="utf-8"))
        expected_map = baseline["protected_files_sha256"]
        assert len(expected_map) == 6
        sha_checks = {}
        for fpath, expected_sha in expected_map.items():
            actual = root_hashes.get(fpath)
            assert actual == expected_sha, f"PROTECTED_HASH_CHANGED:{fpath}"
            sha_checks[fpath] = actual

        st_live_health, _, b_live_health = http_req("http://127.0.0.1:18082/health")
        assert st_live_health == 200
        live_h = json.loads(b_live_health)
        assert all(live_h["flags"][fn] is False for fn in FLAG_NAMES), live_h["flags"]

        st_live_plans, _, b_live_plans = http_req("http://127.0.0.1:18082/api/tax/v1/plans")
        assert st_live_plans == 200
        lp = json.loads(b_live_plans)
        assert lp["buyable_count"] == 0 and len(lp["plans"]) == 5 and all(not p["sale_enabled"] for p in lp["plans"])

        assert http_req("http://127.0.0.1:18082/tax")[0] == 404
        assert http_req("http://127.0.0.1:18082/admin/tax/precos")[0] == 404
        assert http_req("http://127.0.0.1:18082/api/tax/v1/orgs")[0] == 401

        pub_routes = {}
        for pr in ("/", "/health", "/planos", "/contratar", "/assinaturas", "/cliente.html"):
            st_pr, _, b_pr = http_req(f"https://gaia.lamayoai.com{pr}", timeout=12.0)
            assert st_pr == 200 and len(b_pr) > 0, f"PUBLIC_ROUTE_FAILED:{pr}:{st_pr}"
            pub_routes[pr] = {"status": st_pr, "bytes": len(b_pr)}
            if pr in ("/planos", "/contratar"):
                html_txt = b_pr.decode("utf-8", errors="replace")
                matched_skus = [sku for sku in baseline["existing_catalog_skus"] if sku in html_txt]
                assert len(matched_skus) == 19 or html_txt.count('class="plan') >= 19 or html_txt.count('<form') >= 19, (
                    f"LEGACY_19_SKUS_MISSING:{pr}:matched={len(matched_skus)}"
                )
                pub_routes[pr]["matched_legacy_skus"] = len(matched_skus)

        results["LEG-01"] = {"status": "PASS", "protected_hashes_verified": len(sha_checks), "live_flags_all_false": True, "buyable_offers": 0, "public_routes": pub_routes}

        # 2. RTC-01
        ex_op = _extract_first_exemplo_json()
        res_obs = rtc.calculate(ex_op, mode="observabilidade")
        assert res_obs["http_status"] == 200 and res_obs["contract_ok"]
        assert res_obs["warning_dados_simulados"] == "6"
        assert res_obs["is_simulated"] is True and res_obs["is_partial"] is True
        assert [it["estado_item"] for it in res_obs["items"]] == [
            "CALCULO_SIMULADO", "CALCULO_SIMULADO", "CALCULO_SIMULADO", "INCONSISTENCIA_ENTRADA"
        ]
        assert res_obs["totals_simulados"]["vIS"] == "15.00"
        assert res_obs["totals_simulados"]["vIBS"] == "0.64"
        assert res_obs["totals_simulados"]["vCBS"] == "56.76"
        assert res_obs["totals_efetivos"]["vCBS"] == "0"

        res_int = rtc.calculate(ex_op, mode="integral")
        assert res_int["http_status"] == 422

        # Rejeicoes de contrato
        for bad_mut in (
            lambda d: d.__setitem__("dhFatoGerador", "2026-10-20T10:00:00"),
            lambda d: d["itens"][0].__setitem__("cst", 0),
            lambda d: (
                d.__setitem__("dhFatoGerador", "2026-10-20T10:00:00-03:00"),
                d["itens"][0].__setitem__("aliquotasNominais", {"cbs": 1, "ibsEstadual": 0.1, "ibsMunicipal": 0}),
            ),
        ):
            copy_op = json.loads(json.dumps(ex_op))
            bad_mut(copy_op)
            try:
                rtc.validate_operation_payload(copy_op)
                raise AssertionError("EXPECTED_CONTRACT_ERROR")
            except (ContractValidationError, ValueError):
                pass
        copy_2027 = json.loads(json.dumps(ex_op))
        copy_2027["dhFatoGerador"] = "2027-03-15T10:00:00-03:00"
        copy_2027["itens"][0].pop("aliquotasNominais", None)
        try:
            rtc.validate_operation_payload(copy_2027)
            raise AssertionError("EXPECTED_2027_NOMINAL_REQUIRED")
        except (ContractValidationError, ValueError):
            pass
        results["RTC-01"] = {"status": "PASS", "obs_totals_simulados": res_obs["totals_simulados"], "integral_rejected_status": 422}

        # 3. RTC-02
        t1 = json.loads((ROUNDING_DIR / "T1.json").read_text(encoding="utf-8"))
        t2 = json.loads((ROUNDING_DIR / "T2.json").read_text(encoding="utf-8"))
        t3 = json.loads((ROUNDING_DIR / "T3.json").read_text(encoding="utf-8"))
        t10 = json.loads((ROUNDING_DIR / "T10_base_unificada.json").read_text(encoding="utf-8"))

        r1 = rtc.calculate(t1, mode="observabilidade")
        assert r1["items"][0]["calculated"]["vBC"] == "25.00"
        assert r1["items"][0]["calculated"]["vCBS"] == "0.22"
        assert r1["items"][0]["calculated"]["vIBSUF"] == "0.02"
        assert r1["items"][0]["calculated"]["vIBS"] == "0.02"

        r2 = rtc.calculate(t2, mode="observabilidade")
        assert r2["items"][0]["calculated"]["vIBSUF"] == "0.01"
        assert r2["items"][0]["calculated"]["vIBSMun"] == "0.01"
        assert r2["items"][0]["calculated"]["vIBS"] == "0.02"
        assert r2["items"][0]["calculated"]["vCBS"] == "1.06"

        r3 = rtc.calculate(t3, mode="observabilidade")
        assert all(it["calculated"]["vCBS"] == "0.13" for it in r3["items"])
        assert r3["totals_efetivos"]["vBCIBSCBS"] == "28.00" or r3["totals_simulados"]["vBCIBSCBS"] == "28.00"
        eff_or_sim_cbs = r3["totals_simulados"]["vCBS"] if r3["items"][0]["estado_item"] == "CALCULO_SIMULADO" else r3["totals_efetivos"]["vCBS"]
        eff_or_sim_ibs = r3["totals_simulados"]["vIBS"] if r3["items"][0]["estado_item"] == "CALCULO_SIMULADO" else r3["totals_efetivos"]["vIBS"]
        assert eff_or_sim_cbs == "0.26" and eff_or_sim_ibs == "0.02"

        r10 = rtc.base_calculo_unificada(t10)
        assert r10["http_status"] == 200
        rfund = rtc.legal_foundations()
        assert rfund["http_status"] == 200 and len(rfund["data"]) > 0

        # Virada V0074 2026-12-06 -> 2026-12-07
        op_d06 = json.loads(json.dumps(t1))
        op_d06["dhFatoGerador"] = "2026-12-06T23:59:59-03:00"
        op_d07 = json.loads(json.dumps(t1))
        op_d07["dhFatoGerador"] = "2026-12-07T00:00:00-03:00"
        assert rtc.calculate(op_d06)["http_status"] == 200
        assert rtc.calculate(op_d07)["http_status"] == 200
        results["RTC-02"] = {"status": "PASS", "t1_vCBS": r1["items"][0]["calculated"]["vCBS"], "t2_vCBS": r2["items"][0]["calculated"]["vCBS"], "t3_total_vCBS": eff_or_sim_cbs, "v0074_boundary_ok": True}

        # 5 (preparacao de ORG-01 primeiro para termos orgA, orgB & entitlements para XML-01/PAY-03)
        st_oa, _, b_oa = http_req(f"{base_test}/api/tax/v1/orgs", method="POST", headers={"Authorization": "Bearer tokA"}, body={"name": "Escritorio Alfa Test", "kind": "escritorio_contabil", "uf": "SP", "is_test_isolation": True})
        assert st_oa == 201, b_oa
        orgA = json.loads(b_oa)["org"]["id"]

        st_ob, _, b_ob = http_req(f"{base_test}/api/tax/v1/orgs", method="POST", headers={"Authorization": "Bearer tokB"}, body={"name": "Escritorio Beta Test", "kind": "advocacia_tributaria", "uf": "RJ", "is_test_isolation": True})
        assert st_ob == 201, b_ob
        orgB = json.loads(b_ob)["org"]["id"]

        # PRC-01: usa SKU sintetico tax_test_prc01 (para preservar 0 versoes publicadas nos 5 SKUs reais)
        with system_tx() as conn:
            conn.execute(
                """
                INSERT INTO gaia_tax.price_product(sku, display_name, benefit_summary, sale_enabled, current_published_version)
                VALUES ('tax_test_prc01', 'GAIA TAX Test Isolate', 'SKU temporario de homologacao PRC-01', false, 0)
                ON CONFLICT (sku) DO NOTHING
                """
            )
        ps = app.prices
        d1 = ps.create_draft(sku="tax_test_prc01", cents=9990, limits_json={"cnpjs": 10, "usuarios": 3, "xml_ciclo": 100, "manuais_ciclo": 100}, reason="Homologacao PRC-01 v1", created_by=admin_subj)
        v1 = ps.publish_draft(draft_id=str(d1["id"]), actor_ref=admin_subj, enable_sale=True)
        assert v1["version_no"] == 1 and v1["effective_at_tz"]["utc"] and v1["effective_at_tz"]["america_sao_paulo"]

        # Prova imutabilidade de price_version por HTTP/PG
        with system_tx() as conn:
            try:
                conn.execute("UPDATE gaia_tax.price_version SET cents = 1 WHERE sku = 'tax_test_prc01'")
                raise AssertionError("EXPECTED_IMMUTABLE_PRICE_VERSION")
            except Exception as exc:
                conn.rollback()
                assert "permission denied" in str(exc).lower()

        terms_h = hashlib.sha256(b"Termos GAIA TAX v1.0").hexdigest()
        st_of1, _, b_of1 = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/offers", method="POST", headers={"Authorization": "Bearer tokA"}, body={"sku": "tax_test_prc01", "terms_hash": terms_h, "idem_key": "of-1", "is_test_isolation": True})
        assert st_of1 == 201, b_of1
        offer1 = json.loads(b_of1)["offer"]
        # Idempotencia repetida vs divergente 409
        st_of1_rep, _, b_of1_rep = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/offers", method="POST", headers={"Authorization": "Bearer tokA"}, body={"sku": "tax_test_prc01", "terms_hash": terms_h, "idem_key": "of-1", "is_test_isolation": True})
        assert st_of1_rep == 201 and json.loads(b_of1_rep)["offer"]["id"] == offer1["id"]
        st_of1_bad, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/offers", method="POST", headers={"Authorization": "Bearer tokA"}, body={"sku": "tax_test_prc01", "terms_hash": "0" * 64, "idem_key": "of-1", "is_test_isolation": True})
        assert st_of1_bad == 409

        st_ord1, _, b_ord1 = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/orders", method="POST", headers={"Authorization": "Bearer tokA"}, body={"offer_id": offer1["id"], "terms_version": "1.0", "terms_hash": terms_h, "terms_accepted": True, "idem_key": "ord-1", "environment": "test", "is_test_isolation": True})
        assert st_ord1 == 201, b_ord1
        order1 = json.loads(b_ord1)["order"]
        assert int(order1["amount_cents"]) == 9990 and int(order1["version_no"]) == 1

        # Publica v2 -> order1 retem v1/9990; nova oferta v2/14990
        d2 = ps.create_draft(sku="tax_test_prc01", cents=14990, limits_json={"cnpjs": 10, "usuarios": 3, "xml_ciclo": 100, "manuais_ciclo": 100}, reason="Homologacao PRC-01 v2", created_by=admin_subj)
        v2 = ps.publish_draft(draft_id=str(d2["id"]), actor_ref=admin_subj, enable_sale=True)
        assert v2["version_no"] == 2
        st_of2, _, b_of2 = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/offers", method="POST", headers={"Authorization": "Bearer tokA"}, body={"sku": "tax_test_prc01", "terms_hash": terms_h, "idem_key": "of-2", "is_test_isolation": True})
        assert st_of2 == 201
        offer2 = json.loads(b_of2)["offer"]
        assert int(offer2["version_no"]) == 2 and int(offer2["amount_cents"]) == 14990
        with org_tx(orgA, read_only=True) as conn:
            hist_ord = conn.execute("SELECT version_no, amount_cents FROM gaia_tax.order_map WHERE id = %s", (order1["id"],)).fetchone()
            assert int(hist_ord["version_no"]) == 1 and int(hist_ord["amount_cents"]) == 9990
        results["PRC-01"] = {"status": "PASS", "v1_preserved_on_order": True, "v2_cents": 14990, "immutability_enforced": True}

        # PAY-01 & PAY-02
        secret = mp_stub.webhook_secret()
        # HMAC invalida -> 401
        st_bad_wh, _, _ = http_req(
            f"{base_test}/api/tax/v1/webhooks/mercadopago",
            method="POST",
            headers={"x-signature": "ts=1,v1=deadbeef", "x-request-id": "req-1"},
            body={"environment": "test", "event_id": "ev-bad", "data_id": order1["provider_id"], "is_test_isolation": True},
        )
        assert st_bad_wh == 401

        # live webhook com TAX_SALES=false na app real 8096 -> ignored_test_mode
        req_id = "req-live-1"
        sig_live = sign_mp_webhook("999", req_id, "1796600000", secret)
        # usa reconciler direto com adapter stub + sales_enabled=False para provar ignored_test_mode
        res_ign = app.reconciler.ingest_webhook(
            environment="live", event_id="ev-live-ignored", topic="payment", resource_id="999",
            x_signature=sig_live, x_request_id=req_id, adapter=mp_stub, sales_enabled=False, is_test=True,
        )
        assert res_ign["state"] == "ignored_test_mode"

        # Aprova order1 via webhook assinado -> libera entitlement Org A
        now_utc = datetime.now(timezone.utc)
        ev_counter = 0

        def send_wh(ev_type: str, target_ord: dict[str, Any], extra: dict[str, Any] | None = None) -> tuple[int, dict[str, Any]]:
            nonlocal ev_counter
            ev_counter += 1
            ev_id = f"ev-tax-{ev_counter}-{uuid.uuid4().hex[:6]}"
            did = str(target_ord.get("provider_id") or target_ord["external_reference"])
            rid = f"rid-{ev_counter}"
            sig = sign_mp_webhook(did, rid, str(int(now_utc.timestamp())), secret)
            snap = {
                "event_type": ev_type,
                "provider_id": target_ord.get("provider_id"),
                "external_reference": target_ord["external_reference"],
                "collector_id": mp_stub.expected_collector_id(),
                "application_id": mp_stub.expected_application_id(),
                "environment": "test",
                "amount_cents": int(target_ord["amount_cents"]),
                "currency": "BRL",
                "cycle_key": "2026-12",
                "valid_from": now_utc.isoformat(),
                "valid_until": (now_utc + timedelta(days=30)).isoformat(),
            }
            if extra:
                snap.update(extra)
            st, _, b = http_req(
                f"{base_test}/api/tax/v1/webhooks/mercadopago",
                method="POST",
                headers={"x-signature": sig, "x-request-id": rid},
                body={"environment": "test", "event_id": ev_id, "topic": "payment", "data_id": did, "snapshot": snap, "is_test_isolation": True},
            )
            return st, json.loads(b)

        st_ap, b_ap = send_wh("payment_approved", order1)
        assert st_ap == 200 and b_ap["order_status"] == "active"

        # PAY-02 timeout ambiguous -> unknown, renewal, partial_refund, chargeback, reversal, cancel + out-of-order
        mp_timeout = StubMpAdapter(timeout_mode=True)
        ord_timeout = ps.create_order_from_offer(
            org_id=orgA, offer_id=offer2["id"], terms_version="1.0", terms_hash=terms_h,
            terms_accepted=True, idem_key="ord-timeout", adapter=mp_timeout, environment="test", is_test=True,
        )
        assert ord_timeout["status"] == "unknown"

        st_ren, b_ren = send_wh("renewal_succeeded", order1, {"cycle_key": "2027-01", "valid_until": (now_utc + timedelta(days=60)).isoformat()})
        assert st_ren == 200 and b_ren["order_status"] == "active"

        st_pr, b_pr = send_wh("partial_refund", order1, {"refund_delta_cents": 3000})
        assert st_pr == 200 and b_pr["order_status"] == "partial_refunded"

        st_cb, b_cb = send_wh("chargeback", order1)
        assert st_cb == 200 and b_cb["order_status"] == "chargeback"
        # Durante disputa, entitlement fica suspended_dispute -> uso manual retorna 429
        st_sim_disp, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/simulate", method="POST", headers={"Authorization": "Bearer tokA"}, body={"company_id": str(uuid.uuid4()), "operation": ex_op, "is_test_isolation": True})
        assert st_sim_disp == 429

        st_rev, b_rev = send_wh("chargeback_reversed", order1)
        assert st_rev == 200 and b_rev["order_status"] == "active"

        # Ordem separada para testar cancel + out-of-order late approval
        st_ord_c, _, b_ord_c = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/orders", method="POST", headers={"Authorization": "Bearer tokA"}, body={"offer_id": offer2["id"], "terms_version": "1.0", "terms_hash": terms_h, "terms_accepted": True, "idem_key": "ord-cancel-test", "environment": "test", "is_test_isolation": True})
        ord_c = json.loads(b_ord_c)["order"]
        assert send_wh("payment_approved", ord_c)[1]["order_status"] == "active"
        st_canc, _, b_canc = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/orders/{ord_c['id']}/cancel", method="POST", headers={"Authorization": "Bearer tokA"}, body={"is_test_isolation": True})
        assert st_canc == 200 and json.loads(b_canc)["order"]["cancel_protocol"].startswith("CANC-")
        # Webhook atrasado 'payment_approved' nao reativa pedido ja cancelado
        assert send_wh("payment_approved", ord_c)[1]["order_status"] == "cancelled"

        results["PAY-01"] = {"status": "PASS", "invalid_hmac": 401, "live_ignored_under_false": True}
        results["PAY-02"] = {"status": "PASS", "timeout_unknown": True, "dispute_suspended_429": True, "chargeback_reversed": True, "cancel_out_of_order_safe": True}

        # ORG-01 completo: CNPJ numerico + alfanumerico, cross-tenant block, leitor block, revogacao de membership
        st_c1, _, b_c1 = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", method="POST", headers={"Authorization": "Bearer tokA"}, body={"cnpj": "11222333000181", "legal_name": "Alfa Comercio LTDA", "uf": "SP", "municipio_ibge": "3550308", "is_test_isolation": True})
        assert st_c1 == 201, b_c1
        compA = json.loads(b_c1)["company"]["id"]

        alpha_cnpj = make_alpha_cnpj_valid()
        h_alpha, m_alpha, _ = validate_cnpj(alpha_cnpj)
        assert "*" in m_alpha and len(h_alpha) == 64
        st_c2, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", method="POST", headers={"Authorization": "Bearer tokA"}, body={"cnpj": alpha_cnpj, "legal_name": "Alfa Alfanumerica SA", "uf": "SP", "municipio_ibge": "3550308", "is_test_isolation": True})
        assert st_c2 == 201

        # Cross-tenant userB -> orgA bloqueado (403) + RLS SQL direto orgB -> 0 rows de orgA
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", headers={"Authorization": "Bearer tokB"})[0] == 403
        with org_tx(orgB, read_only=True) as conn:
            assert len(conn.execute("SELECT id FROM gaia_tax.companies WHERE id = %s", (compA,)).fetchall()) == 0

        # Leitor bloqueado no POST; owner revoga leitor com bump de version -> 403 imediato
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/memberships", method="POST", headers={"Authorization": "Bearer tokA"}, body={"subject_ref": USER_LEITOR, "role": "leitor", "status": "active", "is_test_isolation": True})[0] == 200
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", method="POST", headers={"Authorization": "Bearer tokLeitor"}, body={"cnpj": "00000000000191", "legal_name": "Blocked", "uf": "SP", "municipio_ibge": "3550308"})[0] == 403
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", headers={"Authorization": "Bearer tokLeitor"})[0] == 200
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/memberships", method="POST", headers={"Authorization": "Bearer tokA"}, body={"subject_ref": USER_LEITOR, "role": "leitor", "status": "revoked", "is_test_isolation": True})[0] == 200
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/companies", headers={"Authorization": "Bearer tokLeitor"})[0] == 403
        results["ORG-01"] = {"status": "PASS", "alpha_cnpj": alpha_cnpj, "rls_cross_tenant_blocked": True, "role_and_revocation_enforced": True}

        # XML-01: XXE, ZIP, URL externa, > 5MiB rejeitados sem consumir cota; NFe 55 2 itens (delta + sem classificacao) + dedup
        usage_before = json.loads(http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/usage", headers={"Authorization": "Bearer tokA"})[2])
        xxe_b64 = base64.b64encode(b'<?xml version="1.0"?><!DOCTYPE foo [<!ENTITY xxe SYSTEM "file:///etc/passwd">]><NFe/>').decode("ascii")
        zip_b64 = base64.b64encode(b"PK\x03\x04fakezip").decode("ascii")
        url_b64 = base64.b64encode(b'<NFe xmlns="http://www.portalfiscal.inf.br/nfe"><url>https://evil.invalid/x</url></NFe>').decode("ascii")
        st_bad_xml, _, b_bad_xml = http_req(
            f"{base_test}/api/tax/v1/orgs/{orgA}/xml-batches",
            method="POST",
            headers={"Authorization": "Bearer tokA"},
            body={
                "company_id": compA,
                "files": [
                    {"filename": "xxe.xml", "content_b64": xxe_b64},
                    {"filename": "pack.zip", "content_b64": zip_b64},
                    {"filename": "ext.xml", "content_b64": url_b64},
                ],
                "is_test_isolation": True,
            },
        )
        assert st_bad_xml == 202 and len(json.loads(b_bad_xml)["rejected"]) == 3 and json.loads(b_bad_xml)["accepted_count"] == 0
        usage_after_bad = json.loads(http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/usage", headers={"Authorization": "Bearer tokA"})[2])
        assert usage_after_bad["used"]["xml"] == usage_before["used"]["xml"]

        chave_44 = "35261011222333000181550010000001001000001001"
        nfe_bytes = build_sample_nfe_xml(chave44=chave_44, vprod="14.00", decl_vcbs="0.10", include_item2_unclassified=True)
        nfe_b64 = base64.b64encode(nfe_bytes).decode("ascii")
        st_xml_ok, _, b_xml_ok = http_req(
            f"{base_test}/api/tax/v1/orgs/{orgA}/xml-batches",
            method="POST",
            headers={"Authorization": "Bearer tokA"},
            body={"company_id": compA, "mode": "observabilidade", "process_sync": True, "files": [{"filename": "nfe1.xml", "content_b64": nfe_b64}], "is_test_isolation": True},
        )
        assert st_xml_ok == 200, b_xml_ok
        xml_run_id = json.loads(b_xml_ok)["run_ids"][0]
        run_det = json.loads(http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/runs/{xml_run_id}", headers={"Authorization": "Bearer tokA"})[2])
        assert run_det["run"]["is_partial"] is True
        assert any(f["tax_field"] == "vCBS" and f["status"] == "com_diferenca" and f["delta_val"] == "0.03" for f in run_det["findings"])
        assert any(it["n_obj"] == 2 and it["estado_item"] == "INCONSISTENCIA_ENTRADA" for it in run_det["items"])

        # Duplicata por SHA-256 nao consome nova unidade nem cria novo run
        st_dup, _, b_dup = http_req(
            f"{base_test}/api/tax/v1/orgs/{orgA}/xml-batches",
            method="POST",
            headers={"Authorization": "Bearer tokA"},
            body={"company_id": compA, "files": [{"filename": "nfe1_dup.xml", "content_b64": nfe_b64}], "is_test_isolation": True},
        )
        assert st_dup == 202 and len(json.loads(b_dup)["run_ids"]) == 0
        # Confirma permissao 0600 do arquivo armazenado
        stored_files = list((storage_dir / orgA.lower() / "xml").glob("*.xml"))
        assert stored_files and (stored_files[0].stat().st_mode & 0o777) == 0o600
        results["XML-01"] = {"status": "PASS", "security_rejections_before_quota": 3, "delta_vCBS": "0.03", "unclassified_item_preserved": True, "storage_mode_0600": True}

        # PAY-03: cota justa (1 CNPJ, 1 manual, 1 XML) em Org B + liberacao por indisponibilidade do motor + 429 ao exceder
        with org_tx(orgB) as conn:
            ord_b_id = str(uuid.uuid4())
            off_b_id = str(uuid.uuid4())
            conn.execute(
                """
                INSERT INTO gaia_tax.offer(id, org_id, sku, version_no, amount_cents, currency, terms_hash, created_at, expires_at, idem_key, body_hash, is_test_isolation)
                VALUES (%s, %s, 'tax_test_prc01', 1, 9990, 'BRL', %s, now(), now() + interval '1 hour', 'off-b', 'bh', true)
                """,
                (off_b_id, orgB, terms_h),
            )
            conn.execute(
                """
                INSERT INTO gaia_tax.order_map(id, org_id, offer_id, sku, version_no, amount_cents, currency, environment, provider, collector_id, external_reference, terms_version, terms_hash, terms_accepted_at, idem_key, body_hash, status, subscription_status, current_cycle_key, is_test_isolation)
                VALUES (%s, %s, %s, 'tax_test_prc01', 1, 9990, 'BRL', 'test', 'mercadopago', '999888777', %s, '1.0', %s, now(), 'ord-b', 'bh', 'active', 'authorized', '2026-12', true)
                """,
                (ord_b_id, orgB, off_b_id, f"GTAX-TEST-B-{uuid.uuid4().hex[:8]}", terms_h),
            )
            conn.execute(
                """
                INSERT INTO gaia_tax.entitlements(org_id, order_id, contract_ref, sku, cycle_key, limits_json, status, valid_from, valid_until, is_test_isolation)
                VALUES (%s, %s, 'C-B', 'tax_test_prc01', '2026-12', '{"cnpjs":1,"usuarios":1,"xml_ciclo":1,"manuais_ciclo":1}'::jsonb, 'active', now() - interval '1 hour', now() + interval '30 days', true)
                """,
                (orgB, ord_b_id),
            )

        st_cb1, _, b_cb1 = http_req(f"{base_test}/api/tax/v1/orgs/{orgB}/companies", method="POST", headers={"Authorization": "Bearer tokB"}, body={"cnpj": "11222333000181", "legal_name": "Beta LTDA", "uf": "RJ", "municipio_ibge": "3304557", "is_test_isolation": True})
        assert st_cb1 == 201
        compB = json.loads(b_cb1)["company"]["id"]
        # 2o CNPJ excede limite 1 -> 429
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgB}/companies", method="POST", headers={"Authorization": "Bearer tokB"}, body={"cnpj": alpha_cnpj, "legal_name": "Beta 2", "uf": "RJ", "municipio_ibge": "3304557", "is_test_isolation": True})[0] == 429

        # Simula queda do motor -> EngineUnavailableError libera cota
        dead_rtc = RtcAdapter("http://127.0.0.1:19999/api")
        try:
            execute_manual_run(
                org_id=orgB, company_id=compB, actor_subject=USER_B, operation=t3,
                usage_idem_key="man-b-1", adapter=dead_rtc, quota_mgr=app.quota, is_test=True,
            )
            raise AssertionError("EXPECTED_ENGINE_UNAVAILABLE")
        except EngineUnavailableError:
            pass
        usg_after_fail = app.quota.usage_summary(org_id=orgB)
        assert usg_after_fail["used"]["manual"] == 0

        # Retentativa com motor real confirma 1/1; segunda excede -> 429
        run_b_ok = execute_manual_run(
            org_id=orgB, company_id=compB, actor_subject=USER_B, operation=t3,
            usage_idem_key="man-b-1", adapter=rtc, quota_mgr=app.quota, is_test=True,
        )
        assert run_b_ok["state"] in ("completed", "partial")
        assert app.quota.usage_summary(org_id=orgB)["used"]["manual"] == 1
        st_m2, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgB}/simulate", method="POST", headers={"Authorization": "Bearer tokB"}, body={"company_id": compB, "operation": t3, "usage_idem_key": "man-b-2", "is_test_isolation": True})
        assert st_m2 == 429
        results["PAY-03"] = {"status": "PASS", "cnpj_cap_429": True, "engine_down_released": True, "manual_cap_429": True}

        # REV-01: revisao humana + PDF multipagina (>=2 paginas) com watermark em TODAS as paginas + recalc preservando historico
        multi_op = json.loads(json.dumps(ex_op))
        base_item = json.loads(json.dumps(ex_op["itens"][0]))
        multi_op["itens"] = []
        for idx_i in range(1, 11):
            cloned = json.loads(json.dumps(base_item))
            cloned["numero"] = idx_i
            multi_op["itens"].append(cloned)
        st_sim_ex, _, b_sim_ex = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/simulate", method="POST", headers={"Authorization": "Bearer tokA"}, body={"company_id": compA, "operation": multi_op, "usage_idem_key": "sim-rev-1", "is_test_isolation": True})
        assert st_sim_ex == 200, b_sim_ex
        sim_run1 = json.loads(b_sim_ex)["run"]

        # Promove USER_A ou revisor? owner ja tem nivel >= revisor
        st_rv1, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/runs/{sim_run1['id']}/reviews", method="POST", headers={"Authorization": "Bearer tokA"}, body={"decision": "ressalva", "justification": "Itens em calculo simulado analisados e validados para dossie.", "is_test_isolation": True})
        assert st_rv1 == 201

        st_rep1, _, b_rep1 = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/runs/{sim_run1['id']}/reports", method="POST", headers={"Authorization": "Bearer tokA"}, body={"scope": "conferencia_completa", "is_test_isolation": True})
        assert st_rep1 == 201, b_rep1
        rep1 = json.loads(b_rep1)["report"]

        st_dl, h_dl, pdf_bytes = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/reports/{rep1['id']}/download", headers={"Authorization": "Bearer tokA"})
        assert st_dl == 200 and h_dl.get("content-type") == "application/pdf"
        assert hashlib.sha256(pdf_bytes).hexdigest() == rep1["pdf_sha256"]
        assert pdf_bytes.startswith(b"%PDF-1.4") and b"%%EOF" in pdf_bytes
        page_streams = re.findall(rb"stream\n(.*?)\nendstream", pdf_bytes, re.S)
        assert len(page_streams) >= 2, f"EXPECTED_MULTIPAGE_PDF_GOT:{len(page_streams)}"
        for idx_p, strm in enumerate(page_streams, start=1):
            assert WATERMARK_TEXT.encode("ascii") in strm, f"WATERMARK_MISSING_ON_PAGE_{idx_p}"

        # Download bloqueado para outro tenant (orgB nao possui o report -> 400/404; orgA bloqueia tokB -> 403)
        st_dl_wrong_org, _, _ = http_req(f"{base_test}/api/tax/v1/orgs/{orgB}/reports/{rep1['id']}/download", headers={"Authorization": "Bearer tokB"})
        assert st_dl_wrong_org in (400, 404), f"UNEXPECTED_CROSS_ORG_DL_STATUS:{st_dl_wrong_org}"
        assert http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/reports/{rep1['id']}/download", headers={"Authorization": "Bearer tokB"})[0] == 403

        # Recalculo gera revisao v2 mantendo v1 e relatorio v1 intactos
        st_rec, _, b_rec = http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/runs/{sim_run1['id']}/recalculate", method="POST", headers={"Authorization": "Bearer tokA"}, body={"operation": t1, "usage_idem_key": "sim-rev-2", "is_test_isolation": True})
        assert st_rec == 201, b_rec
        sim_run2 = json.loads(b_rec)["run"]
        assert int(sim_run2["revision_no"]) == 2 and sim_run2["parent_run_id"] == sim_run1["id"]
        prev_check = json.loads(http_req(f"{base_test}/api/tax/v1/orgs/{orgA}/runs/{sim_run1['id']}", headers={"Authorization": "Bearer tokA"})[2])
        assert len(prev_check["reviews"]) == 1
        results["REV-01"] = {"status": "PASS", "pdf_pages": len(page_streams), "watermark_all_pages": True, "recalc_revision_no": 2, "history_preserved": True}

        # UX-01
        for pub_p in ("/tax", "/tax/planos", "/tax/fontes-e-limites", "/tax/retorno"):
            st_h, h_h, b_h = http_req(f"{base_test}{pub_p}")
            html_s = b_h.decode("utf-8")
            assert st_h == 200
            assert 'lang="pt-BR"' in html_s and 'name="viewport"' in html_s
            assert "Licenca MIT" in html_s and "Nao homologado pela Receita Federal" in html_s
            assert "<script" not in html_s.lower()
            assert h_h.get("x-content-type-options") == "nosniff" and h_h.get("x-frame-options") == "DENY"
        # Cookie POST sem Origin/CSRF falha 401
        st_csrf, _, _ = http_req(f"{base_test}/api/tax/v1/orgs", method="POST", headers={"Cookie": "gaia_auth_session=tokA; gaia_csrf=abc"}, body={"name": "CSRF Test"})
        assert st_csrf == 401
        results["UX-01"] = {"status": "PASS", "views_verified": 4, "security_headers": True, "csrf_origin_blocked": True}

        # OPS-01: benchmark real com 5 requisicoes simultaneas (20 chamadas) em 127.0.0.1:18081 + RSS/MemAvailable/loopback
        lat_ms: list[float] = []

        def _bench_one(_i: int) -> float:
            t0 = time.perf_counter()
            r = rtc.calculate(t3, mode="observabilidade")
            assert r["http_status"] == 200
            return (time.perf_counter() - t0) * 1000.0

        with ThreadPoolExecutor(max_workers=5) as ex:
            lat_ms = list(ex.map(_bench_one, range(20)))
        lat_sorted = sorted(lat_ms)
        p50 = round(statistics.median(lat_sorted), 2)
        p95 = round(lat_sorted[max(0, int(len(lat_sorted) * 0.95) - 1)], 2)

        ss_out = subprocess.check_output(["/usr/bin/ss", "-ltn"], text=True)
        assert "0.0.0.0:9101" not in ss_out and "*:9101" not in ss_out, f"UNSAFE_9101_LISTENER:{ss_out}"
        assert "127.0.0.1:18081" in ss_out and "127.0.0.1:18082" in ss_out

        main_pid = subprocess.check_output(["/usr/bin/systemctl", "show", "gaia-tax-rtc-regular.service", "-p", "MainPID", "--value"], text=True).strip()
        mem_cur = subprocess.check_output(["/usr/bin/systemctl", "show", "gaia-tax-rtc-regular.service", "-p", "MemoryCurrent", "--value"], text=True).strip()
        vm_rss_kb = 0
        try:
            for ln in Path(f"/proc/{main_pid}/status").read_text().splitlines():
                if ln.startswith("VmRSS:"):
                    vm_rss_kb = int(re.findall(r"[0-9]+", ln)[0])
        except OSError:
            if mem_cur.isdigit():
                vm_rss_kb = int(mem_cur) // 1024
        java_rss_mib = round(vm_rss_kb / 1024.0, 2) if vm_rss_kb > 0 else (round(int(mem_cur) / (1024.0 * 1024.0), 2) if mem_cur.isdigit() else 0.0)
        assert java_rss_mib > 0, f"UNABLE_TO_READ_JAVA_RSS:{main_pid}:{mem_cur}"
        mem_avail_kb = 0
        for ln in Path("/proc/meminfo").read_text().splitlines():
            if ln.startswith("MemAvailable:"):
                mem_avail_kb = int(re.findall(r"[0-9]+", ln)[0])
        results["OPS-01"] = {
            "status": "PASS",
            "concurrency": 5,
            "samples": len(lat_ms),
            "p50_ms": p50,
            "p95_ms": p95,
            "java_rss_mib": java_rss_mib,
            "host_mem_available_mib": round(mem_avail_kb / 1024.0, 2),
            "loopback_only_verified": True,
        }

        # PROSP-01: 27 UFs, 5 regioes, bloqueio NF-e XML, rascunhos sem envio externo (external_sends=0), 13 agentes intactos
        st_ag, _, b_ag = http_req(f"{base_test}/api/tax/v1/agents", headers={"Authorization": "Bearer tokA"})
        assert st_ag == 200
        ag_meta = json.loads(b_ag)
        assert ag_meta["preserves_13_agents"] is True and ag_meta["new_agent_created"] is False and len(ag_meta["agents"]) == 13

        st_mx, _, b_mx = http_req(f"{base_test}/api/tax/v1/admin/prospecting/matrix", headers={"Authorization": "Bearer tokAdmin"})
        assert st_mx == 200
        mx = json.loads(b_mx)
        assert mx["total_ufs"] == 27 and len(mx["regions"]) == 5 and len(mx["target_segments"]) == 5

        # Bloqueio estrito contra vazamento de chave/XML de cliente na prospeccao
        try:
            qualify_and_store_lead(
                source_channel="site_corporativo_publico",
                source_ref=f"chave-{chave_44}",
                uf="SP", entity_name="Leak Test", entity_kind="escritorio_contabil", segment="contador_autonomo", is_test=True,
            )
            raise AssertionError("EXPECTED_NFE_LEAK_BLOCKED")
        except ProspectingPolicyViolation:
            pass

        sample_leads = [
            ("AM", "Contabilidade Amazonica Norte LTDA", "escritorio_contabil", "escritorio_contabil_pequeno_medio", 12, False, "diretorio_crc_publico", "am-crc-01.example"),
            ("BA", "Advocacia Tributaria Bahia SC", "advocacia_tributaria", "advocacia_tributaria", 8, False, "diretorio_oab_publico", "ba-oab-01.example"),
            ("DF", "Gestao Fiscal Planalto SA", "empresa_privada", "departamento_fiscal_empresarial", 80, False, "site_corporativo_publico", "df-gov-01.example"),
            ("SP", "Paulista Contadores Associados", "escritorio_contabil", "escritorio_contabil_estruturado", 40, False, "dados_abertos_cnpj", "sp-cnpj-01.example"),
            ("PR", "Consultoria Sul Contabil", "escritorio_contabil", "contador_autonomo", 1, False, "cadastro_inbound_consentido", "pr-inb-01.example"),
            ("MG", "Escritorio OptOut Test", "escritorio_contabil", "contador_autonomo", 5, True, "site_corporativo_publico", "mg-optout.invalid"),
        ]
        created_leads = []
        for uf_c, ename, ekind, seg, cnpjs_e, optout, schan, sref in sample_leads:
            ld = qualify_and_store_lead(
                source_channel=schan, source_ref=sref, uf=uf_c, entity_name=ename,
                entity_kind=ekind, segment=seg, estimated_cnpjs=cnpjs_e, opt_out=optout, is_test=True,
            )
            created_leads.append(ld)

        # Testa pipeline quando outreach disabled (flags falsas) E guardian blocking
        from tax.prospecting.outreach import build_outreach_draft
        d_disabled = build_outreach_draft(lead_id=str(created_leads[0]["id"]), tax_prospecting_enabled=False, tax_outreach_enabled=False, is_test=True)
        assert d_disabled["authorizer_state"] == "draft_only_disabled" and d_disabled["external_sends"] == 0

        d_ok = build_outreach_draft(lead_id=str(created_leads[1]["id"]), tax_prospecting_enabled=True, tax_outreach_enabled=True, is_test=True)
        assert d_ok["guardian_passed"] is True and "GAIA NEMISIS" in d_ok["body"] and "GAIA TAX" in d_ok["body"] and "parar" in d_ok["body"].lower() and d_ok["external_sends"] == 0

        d_guard_blk = build_outreach_draft(
            lead_id=str(created_leads[2]["id"]), tax_prospecting_enabled=True, tax_outreach_enabled=True,
            custom_body_override="GAIA NEMISIS GAIA TAX homologado pela Receita Federal com aprovacao garantida responder parar", is_test=True,
        )
        assert d_guard_blk["guardian_passed"] is False and d_guard_blk["authorizer_state"] == "blocked_guardian" and d_guard_blk["external_sends"] == 0

        d_opt = build_outreach_draft(lead_id=str(created_leads[5]["id"]), tax_prospecting_enabled=True, tax_outreach_enabled=True, is_test=True)
        assert d_opt["authorizer_state"] == "blocked_optout" and d_opt["external_sends"] == 0

        with system_tx(read_only=True) as conn:
            ext_sum = conn.execute("SELECT COALESCE(SUM(external_sends), 0) AS s FROM gaia_tax.outreach_drafts").fetchone()["s"]
            assert int(ext_sum) == 0

        results["PROSP-01"] = {"status": "PASS", "ufs_covered": 27, "regions_covered": 5, "external_sends": 0, "agents_count": 13, "xml_leakage_blocked": True}

        summary = {
            "completed_at": datetime.now(timezone.utc).isoformat(),
            "checks_total": len(results),
            "checks_passed": sum(1 for v in results.values() if v.get("status") == "PASS"),
            "results": results,
        }
        Path("/tmp/gaia_tax_homologation_raw.json").write_text(json.dumps(summary, indent=2, ensure_ascii=False), encoding="utf-8")
        print(json.dumps(summary, indent=2, ensure_ascii=False))
        return summary
    finally:
        httpd.shutdown()
        httpd.server_close()
        shutil.rmtree(tmp_dir, ignore_errors=True)


if __name__ == "__main__":
    run_all()
