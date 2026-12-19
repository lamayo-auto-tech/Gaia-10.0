"""Servidor HTTP dedicado do GAIA TAX em 127.0.0.1:18082 com flags fail-closed, RLS e seguranca."""
import base64
import hashlib
import hmac
import json
import logging
import os
import re
import signal
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timezone
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

from tax.agents.capabilities import get_tax_agent_registry_metadata
from tax.billing.mp_reconciler import (
    BillingReconciler,
    CollectorMismatchError,
    MercadoPagoTaxAdapter,
    WebhookAuthError,
)
from tax.billing.price_service import (
    IdempotencyConflictError,
    OfferExpiredError,
    PriceNotPublishedError,
    PriceService,
)
from tax.billing.quota import QuotaExceededError, QuotaManager
from tax.domain.db import is_principal_admin, is_session_revoked, org_tx, system_tx
from tax.domain.flags import TaxFlags, load_flags
from tax.domain.types import is_uuid, sanitize_log_text, validate_cnpj
from tax.http import views
from tax.import_xml.nfe55 import (
    DEFAULT_STORAGE_ROOT,
    MAX_BATCH_FILES,
    MAX_XML_BYTES,
    NORM_VERSION,
    XmlSecurityRejection,
    quarantine_expiry,
    store_private_xml,
    validate_and_parse_nfe55,
)
from tax.prospecting.national_catalog import national_matrix_summary
from tax.prospecting.outreach import build_outreach_draft
from tax.prospecting.qualifier import ProspectingPolicyViolation, qualify_and_store_lead
from tax.reports.pdf_gen import generate_run_pdf_report, read_report_for_download
from tax.rtc.adapter import ContractValidationError, EngineUnavailableError, RtcAdapter
from tax.rtc.danfse_adapter import DanfseAdapter
from tax.rtc.simples_adapter import SimplesAdapter
from tax.workers.batch_worker import _load_manifest_meta, execute_manual_run, process_queued_xml_run, recalculate_run
from tax.workers.outreach_dispatcher import (
    _check_meta_template_status,
    run_whatsapp_automation,
    send_whatsapp_template_single,
)

ALLOWED_ORIGINS = frozenset({
    "https://gaia.lamayoai.com",
    "https://igmixxbch2.execute-api.us-east-1.amazonaws.com",
    "http://127.0.0.1:18082",
    "http://localhost:18082",
})

MAX_JSON_BODY_BYTES = 1 * 1024 * 1024
MAX_XML_BATCH_BODY_BYTES = 26 * 1024 * 1024  # ate 25 XMLs codificados
ROLE_HIERARCHY = {"leitor": 1, "analista": 2, "revisor": 3, "financeiro": 3, "gestor": 4, "owner": 5}


class AuthError(PermissionError):
    """Falha de autenticacao ou autorizacao."""


class ActivePlanRequiredError(PermissionError):
    """Assinatura paga ativa obrigatoria para o recurso solicitado."""


DEFAULT_WA_ENV_FILE = Path("/var/lib/gaia-tax/whatsapp-meta.env")
DEFAULT_WA_DATA_DIR = Path("/var/lib/gaia-tax/whatsapp")
DEFAULT_WA_BRIDGE_URL = "http://127.0.0.1:8096"
_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))

TAX_AUDIT_LOG_PATH = os.environ.get("GAIA_TAX_AUDIT_LOG", "/var/lib/gaia-tax/security_audit.jsonl")


def _tax_sec_bridge():
    try:
        import sys as _sys
        for _d in ("/opt/gaia-security-kit", "/opt/pandora-one/connectors"):
            if _d not in _sys.path:
                _sys.path.insert(0, _d)
        from gaia_defensive_kit import runtime_bridge
        return runtime_bridge
    except Exception:
        return None


OLLAMA_CHAT_URL = os.environ.get("GAIA_OLLAMA_CHAT_URL", "http://127.0.0.1:11434/api/chat")
OLLAMA_CHAT_MODEL = os.environ.get("GAIA_CLIENT_CHAT_MODEL", "pandora-one:1.5b")
OLLAMA_CHAT_FALLBACK_URL = "http://127.0.0.1:11436/api/chat"
CLIENT_CHAT_QUEUE_WAIT_SEC = 8.0
CLIENT_CHAT_REQUEST_TIMEOUT_SEC = 24.0
CLIENT_CHAT_TOTAL_BUDGET_SEC = 75.0
CLIENT_CHAT_MAX_PREDICT = 192

SPOT_OLLAMA_HOST = os.environ.get("GAIA_SPOT_OLLAMA_HOST", "172.31.17.86")
SPOT_OLLAMA_URL = os.environ.get("GAIA_SPOT_OLLAMA_URL", f"http://{SPOT_OLLAMA_HOST}:11434/api/chat")
SPOT_OLLAMA_MODEL = os.environ.get("GAIA_SPOT_OLLAMA_MODEL", "qwen3:8b")
_SPOT_REACHABLE_CACHE = {"ts": 0.0, "val": False}
_SPOT_CACHE_LOCK = __import__("threading").Lock()

def _spot_ollama_reachable():
    now = __import__("time").monotonic()
    with _SPOT_CACHE_LOCK:
        if now - _SPOT_REACHABLE_CACHE["ts"] < 30.0:
            return _SPOT_REACHABLE_CACHE["val"]
    ok = False
    try:
        with __import__("socket").create_connection((SPOT_OLLAMA_HOST, 11434), timeout=0.25):
            ok = True
    except Exception:
        ok = False
    with _SPOT_CACHE_LOCK:
        _SPOT_REACHABLE_CACHE["ts"] = __import__("time").monotonic()
        _SPOT_REACHABLE_CACHE["val"] = ok
    return ok
CLIENT_CHAT_MAX_REQ = 45
CLIENT_CHAT_WINDOW_SEC = 300.0
_CHAT_LOCK = threading.Lock()
_CHAT_BUCKETS: dict[str, list[float]] = {}
TAX_CHAT_SLOT = threading.BoundedSemaphore(6)
_TAX_JOBS: dict[str, dict[str, Any]] = {}
_TAX_JOBS_LOCK = threading.Lock()

CLIENT_CHAT_AGENTS: dict[str, tuple[str, str]] = {
    "TAX": (
        "GAIA TAX — Inteligência Tributária",
        "Especialista em Reforma Tributária (CBS, IBS e Imposto Seletivo no Regime Regular 2026 teste e 2027+ nominal), auditoria em lote XML NF-e 55, NCM/CST/cClassTrib (motor RTC 1.7.3 MIT RFB), gestão multi-CNPJ (numérico/alfanumérico) e equipes RBAC.",
    ),
    "HUNTER": (
        "GAIA HUNTER — Qualificação & Diagnóstico",
        "Especialista em levantamento de requisitos B2B, diagnóstico inicial de escopo, gargalos de captação digital e enquadramento entre projetos avulsos e assinaturas.",
    ),
    "SALES": (
        "GAIA SALES — Consultor Comercial & Planos",
        "Consultor comercial oficial de planos GAIA NEMISIS (Free R$ 0, Starter R$ 39,90, Pro R$ 79,90, Studio R$ 149,90 + serviços avulsos) e GAIA TAX (Individual R$ 49,90/1 CNPJ, Contador R$ 99,90/10 CNPJs, Advocacia R$ 149,90/15 CNPJs, Escritório R$ 299,90/50 CNPJs, Empresarial R$ 599,90/150 CNPJs).",
    ),
    "QUALITY": (
        "GAIA QUALITY — Revisão, QA & Segurança",
        "Especialista em critérios de aceitação, auditoria técnica, validação SHA-256 de entregas/PDFs e boas práticas de segurança.",
    ),
    "SUPPORT": (
        "GAIA SUPPORT — Atendimento em Tempo Real",
        "Atendente sênior para dúvidas sobre Portal do Cliente, acompanhamento de pedidos, fluxo de assinatura Mercado Pago, cancelamento sem fidelidade e abertura de chamados.",
    ),
    "CREATIVE": (
        "GAIA CREATIVE — Editorial, UX & Copywriting",
        "Especialista em identidade visual, posicionamento de marca, estrutura de landing pages de alta conversão, redação comercial e e-books executivos.",
    ),
    "DEVELOPER": (
        "GAIA DEVELOPER — Arquitetura & Integrações",
        "Arquiteto de software para planejamento técnico de sites, sistemas web personalizados, lojas virtuais, integrações REST e automações de fluxo.",
    ),
}


def _wa_env_path() -> Path:
    return Path(os.environ.get("GAIA_TAX_WA_ENV_FILE", str(DEFAULT_WA_ENV_FILE)))


def _wa_data_dir() -> Path:
    return Path(os.environ.get("GAIA_TAX_WA_DATA_DIR", str(DEFAULT_WA_DATA_DIR)))


def _read_env_kv(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.is_file():
        return out
    for line in path.read_text(encoding="utf-8", errors="replace").splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        out[k.strip()] = v.strip().strip('"').strip("'")
    return out


def _write_env_kv_atomic(path: Path, data: dict[str, str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"{k}={v}" for k, v in sorted(data.items()) if v != ""]
    tmp = path.with_name(f".{path.name}.{uuid.uuid4().hex[:8]}.tmp")
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    try:
        with os.fdopen(fd, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + ("\n" if lines else ""))
        os.chmod(tmp, 0o600)
        os.replace(tmp, path)
    finally:
        if tmp.exists():
            try:
                tmp.unlink()
            except OSError:
                pass


def _mask_secret(val: str) -> str:
    s = (val or "").strip()
    if not s:
        return ""
    if len(s) <= 8:
        return "*" * len(s)
    return f"{s[:4]}...{s[-4:]} ({len(s)} chars)"


def _parse_cookies(cookie_hdr: str | None) -> dict[str, str]:
    out: dict[str, str] = {}
    if not cookie_hdr:
        return out
    for part in cookie_hdr.split(";"):
        if "=" in part:
            k, v = part.split("=", 1)
            out[k.strip()] = v.strip()
    return out


class TaxApplication:
    """Nucleo HTTP agnostico de socket; pode rodar em ThreadingHTTPServer ou testes isolados."""

    def __init__(
        self,
        *,
        flags_path: Path | None = None,
        rtc_url: str | None = None,
        storage_root: Path | None = None,
        auth_me_url: str | None = None,
        manifest_path: Path | None = None,
        mp_adapter: MercadoPagoTaxAdapter | None = None,
        auth_verifier: Any | None = None,
    ):
        self.flags_path = flags_path
        self.rtc = RtcAdapter(base_url=rtc_url or os.environ.get("GAIA_TAX_RTC_URL", "http://127.0.0.1:18081/api"))
        self.simples = SimplesAdapter(base_url=os.environ.get("GAIA_TAX_SIMPLES_URL", "http://127.0.0.1:18083/api"))
        self.danfse = DanfseAdapter(base_url=os.environ.get("GAIA_TAX_DANFSE_URL", "http://127.0.0.1:18084"))
        self.storage_root = storage_root or DEFAULT_STORAGE_ROOT
        self.auth_me_url = auth_me_url or os.environ.get("GAIA_AUTH_ME_URL", "http://127.0.0.1:3101/auth/me")
        self.manifest_path = manifest_path or Path(os.environ.get("GAIA_TAX_MANIFEST", "/opt/gaia-tax/app/upstream-manifest.json"))
        self.prices = PriceService()
        self.quota = QuotaManager()
        self.mp = mp_adapter or MercadoPagoTaxAdapter()
        self.reconciler = BillingReconciler()
        self._auth_verifier = auth_verifier

    def flags(self) -> TaxFlags:
        return load_flags(self.flags_path)

    def _manifest(self) -> dict[str, Any]:
        if self.manifest_path.is_file():
            try:
                return json.loads(self.manifest_path.read_text(encoding="utf-8"))
            except Exception:
                pass
        return {"regular": {"commit": "0d4b073da96db8d015e50736d1552bbc7623224e", "db_sha256": "unknown"}, "simples": {}, "danfse": {}}

    def _verify_auth(self, headers: dict[str, str], method: str) -> dict[str, Any]:
        hdr = {k.lower(): v for k, v in headers.items()}
        auth_h = hdr.get("authorization", "")
        cookies = _parse_cookies(hdr.get("cookie"))
        used_cookie = False
        token = ""
        if auth_h.lower().startswith("bearer "):
            token = auth_h[7:].strip()
        elif cookies.get("gaia_auth_session"):
            token = cookies["gaia_auth_session"]
            used_cookie = True

        if not token:
            raise AuthError("MISSING_AUTH_TOKEN")

        if used_cookie and method not in ("GET", "HEAD", "OPTIONS"):
            origin = hdr.get("origin") or ""
            referer = hdr.get("referer") or ""
            ok_origin = origin in ALLOWED_ORIGINS or any(referer.startswith(o) for o in ALLOWED_ORIGINS)
            if not ok_origin:
                raise AuthError("COOKIE_ORIGIN_FORBIDDEN")
            csrf_hdr = hdr.get("x-gaia-csrf", "")
            csrf_cookie = cookies.get("gaia_csrf", "")
            if csrf_cookie:
                if not csrf_hdr or not hmac.compare_digest(csrf_hdr, csrf_cookie):
                    raise AuthError("CSRF_TOKEN_INVALID")
            else:
                xrw = hdr.get("x-requested-with", "").strip().lower()
                ctype = hdr.get("content-type", "").split(";")[0].strip().lower()
                if xrw != "fetch" or ctype != "application/json":
                    raise AuthError("CSRF_HEADER_REQUIRED")

        tok_sha = hashlib.sha256(token.encode("utf-8")).hexdigest()
        if is_session_revoked(tok_sha):
            raise AuthError("SESSION_REVOKED")

        if self._auth_verifier is not None:
            info = self._auth_verifier(token)
        else:
            req = urllib.request.Request(
                self.auth_me_url,
                headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            )
            try:
                with _LOCAL_OPENER.open(req, timeout=4.0) as resp:
                    info = json.load(resp)
            except Exception as exc:
                raise AuthError(f"AUTH_UPSTREAM_REJECTED:{sanitize_log_text(exc)}") from exc

        user_data = info.get("data") if isinstance(info, dict) and isinstance(info.get("data"), dict) else info
        if not isinstance(info, dict) or not info.get("success") or not isinstance(user_data, dict) or not user_data.get("email_verified"):
            raise AuthError("EMAIL_NOT_VERIFIED_OR_INVALID_SESSION")
        subj = str(user_data.get("account_subject") or "").strip()
        if not is_uuid(subj):
            raise AuthError("INVALID_ACCOUNT_SUBJECT_UUID")
        return {
            "subject": subj.lower(),
            "issuer": str(user_data.get("issuer") or info.get("issuer") or "gaia-nemisis-auth"),
            "email": str(user_data.get("email") or info.get("email") or ""),
            "is_admin": is_principal_admin("gaia-nemisis-auth", subj),
        }

    def _require_org_role(self, org_id: str, subject: str, min_role: str = "leitor") -> dict[str, Any]:
        if not is_uuid(org_id):
            raise ValueError("INVALID_ORG_ID")
        with org_tx(org_id, read_only=True) as conn:
            org = conn.execute("SELECT * FROM gaia_tax.organizations WHERE id = %s", (org_id,)).fetchone()
            if not org or org["status"] != "active":
                raise PermissionError("ORG_NOT_FOUND_OR_SUSPENDED")
            mem = conn.execute(
                """
                SELECT * FROM gaia_tax.memberships
                WHERE org_id = %s AND subject_ref = %s AND status = 'active'
                  AND (valid_until IS NULL OR valid_until > now())
                """,
                (org_id, subject),
            ).fetchone()
        if not mem:
            raise PermissionError("ORG_MEMBERSHIP_REQUIRED")
        if ROLE_HIERARCHY.get(mem["role"], 0) < ROLE_HIERARCHY.get(min_role, 99):
            raise PermissionError(f"INSUFFICIENT_ORG_ROLE:{mem['role']}<{min_role}")
        return {"org": dict(org), "membership": dict(mem)}

    def _wa_bridge_url(self) -> str:
        return os.environ.get("GAIA_TAX_WA_BRIDGE_URL", DEFAULT_WA_BRIDGE_URL).rstrip("/")

    def _wa_bridge_health(self) -> dict[str, Any]:
        req = urllib.request.Request(f"{self._wa_bridge_url()}/health", headers={"Accept": "application/json"}, method="GET")
        try:
            with _LOCAL_OPENER.open(req, timeout=2.0) as resp:
                return json.load(resp)
        except Exception as exc:
            return {"ok": False, "error": sanitize_log_text(exc)[:120]}

    def _proxy_whatsapp_webhook(self, *, method: str, raw_query: str, headers: dict[str, str], body: bytes) -> tuple[int, dict[str, str], bytes]:
        if len(body) > 262144:
            return self._json(413, {"error": "WEBHOOK_PAYLOAD_TOO_LARGE"})
        target = f"{self._wa_bridge_url()}/webhook/whatsapp" + (f"?{raw_query}" if raw_query else "")
        hdr_in = {k.lower(): v for k, v in headers.items()}
        fwd: dict[str, str] = {"Accept": "application/json,text/plain"}
        if method == "POST":
            fwd["Content-Type"] = hdr_in.get("content-type") or "application/json"
            if hdr_in.get("x-hub-signature-256"):
                fwd["X-Hub-Signature-256"] = hdr_in["x-hub-signature-256"]
        req = urllib.request.Request(target, data=(body if method == "POST" else None), headers=fwd, method=method)
        try:
            with _LOCAL_OPENER.open(req, timeout=18.0) as resp:
                data = resp.read(262144)
                ctype = resp.headers.get("Content-Type") or "application/json; charset=utf-8"
                return resp.status, {"Content-Type": ctype, "Cache-Control": "no-store"}, data
        except urllib.error.HTTPError as he:
            data = he.read(65536)
            ctype = he.headers.get("Content-Type") or "application/json; charset=utf-8"
            return he.code, {"Content-Type": ctype, "Cache-Control": "no-store"}, data
        except Exception as exc:
            return self._json(503, {"error": "WHATSAPP_BRIDGE_UNAVAILABLE", "detail": sanitize_log_text(exc)[:120]})

    def _wa_stats(self) -> dict[str, int]:
        wa_dir = _wa_data_dir()
        leads_ready = 0
        try:
            leads_file = Path(os.environ.get("GAIA_TAX_WA_LEADS_FILE", "/var/lib/gaia-tax/whatsapp_tax_leads.json"))
            if leads_file.is_file():
                leads_ready = len(json.loads(leads_file.read_text(encoding="utf-8")).get("leads") or [])
        except Exception:
            pass
        inbound_cnt = 0
        try:
            cap = wa_dir / "inbound_captures.jsonl"
            if cap.is_file():
                inbound_cnt = sum(1 for ln in cap.read_text(encoding="utf-8", errors="replace").splitlines() if ln.strip())
        except Exception:
            pass
        sent_cnt = 0
        try:
            sf = wa_dir / "sent_log.json"
            if sf.is_file():
                d = json.loads(sf.read_text(encoding="utf-8"))
                sent_cnt = len(d.get("sent") or d) if isinstance(d, dict) else 0
        except Exception:
            pass
        opt_cnt = 0
        try:
            of = wa_dir / "optouts.json"
            if of.is_file():
                d = json.loads(of.read_text(encoding="utf-8"))
                opt_cnt = len(d) if isinstance(d, (list, dict)) else 0
        except Exception:
            pass
        return {
            "whatsapp_leads_ready": leads_ready,
            "inbound_captured": inbound_cnt,
            "proactive_sent_total": sent_cnt,
            "optouts_count": opt_cnt,
        }

    def _admin_wa_config_payload(self) -> dict[str, Any]:
        env = _read_env_kv(_wa_env_path())
        tok = env.get("WHATSAPP_ACCESS_TOKEN", "")
        sec = env.get("WHATSAPP_APP_SECRET", "")
        vtok = env.get("WHATSAPP_VERIFY_TOKEN", "")
        try:
            cap = max(1, min(200, int(env.get("WHATSAPP_DAILY_CAP") or "20")))
        except ValueError:
            cap = 20
        last_outreach: dict[str, Any] = {}
        try:
            st_file = Path(os.environ.get("GAIA_TAX_OUTREACH_STATUS_FILE", "/var/lib/gaia-tax/outreach_status.json"))
            if st_file.is_file():
                raw_st = json.loads(st_file.read_text(encoding="utf-8"))
                if isinstance(raw_st, dict):
                    last_outreach = {"at": raw_st.get("at"), "whatsapp": raw_st.get("whatsapp") or {}}
        except Exception:
            last_outreach = {}
        return {
            "access_token_set": bool(tok),
            "access_token_masked": _mask_secret(tok),
            "phone_number_id": env.get("WHATSAPP_PHONE_NUMBER_ID", ""),
            "waba_id": env.get("WHATSAPP_WABA_ID", ""),
            "verify_token_set": bool(vtok),
            "verify_token_masked": _mask_secret(vtok),
            "app_secret_set": bool(sec),
            "template_name": env.get("WHATSAPP_TEMPLATE_NAME", ""),
            "template_lang": env.get("WHATSAPP_TEMPLATE_LANG", "pt_BR") or "pt_BR",
            "auto_prospecting": str(env.get("WHATSAPP_AUTO_PROSPECTING", "")).lower() in ("1", "true", "yes", "on"),
            "daily_cap": cap,
            "webhook_url": "https://gaia.lamayoai.com/api/tax/v1/webhooks/whatsapp",
            "bridge_health": self._wa_bridge_health(),
            "stats": self._wa_stats(),
            "last_outreach": last_outreach,
        }

    def _require_active_tax_entitlement(self, org_id: str, auth: dict[str, Any]) -> None:
        if auth.get("is_admin"):
            return
        with org_tx(org_id, read_only=True) as conn:
            ent = conn.execute(
                """
                SELECT 1 FROM gaia_tax.entitlements
                WHERE org_id = %s AND status = 'active' AND valid_until > now()
                LIMIT 1
                """,
                (org_id,),
            ).fetchone()
        if not ent:
            raise ActivePlanRequiredError(
                "Ative uma assinatura GAIA TAX em /tax/planos para utilizar o motor Simples Nacional e o gerador DANFSe."
            )

    def _client_chat_fallback(self, agent: str, message: str, is_en: bool) -> str:
        low = message.lower()
        label = CLIENT_CHAT_AGENTS[agent][0]
        if is_en:
            return (
                f"{label} — We can help map your scope and recommend the right plan right here. "
                "Paid execution and file/PDF deliveries unlock automatically after checkout at "
                "https://gaia.lamayoai.com/contratar or https://gaia.lamayoai.com/tax/planos. "
                "Could you share a bit more about your goal or workload?"
            )
        if agent == "TAX" and re.search(r"mei\b|imposto\s+de\s+renda|irpf", low):
            return (
                "No GAIA TAX atuamos com a Reforma Tributária (Regime Regular CBS/IBS/IS, Simples Nacional e DANFSe) "
                "e auditoria em lote de XML NF-e modelo 55 — não cobrimos IRPF, MEI nem folha. "
                "Qual é o regime tributário ou volume mensal de notas da sua empresa?"
            )
        if re.search(r"site|loja|sistema|landing|automa|bot|app|design", low):
            return (
                f"{label}: ótimo ponto! Atendemos tanto projetos sob medida quanto assinatura contínua "
                "(Free R$ 0, Starter R$ 39,90, Pro R$ 79,90 e Studio R$ 149,90/mês com acesso amplo ao Developer Core e Antigravity). "
                "Esse projeto precisa de integrações externas ou painel administrativo?"
            )
        return (
            f"{label}: estou aqui para ajudar! Posso explicar os fluxos da GAIA NEMISIS, os motores do GAIA TAX "
            "(CBS/IBS/IS, Simples Nacional, XML NF-e 55 e DANFSe) ou o acesso ao Pandora One (chat, projetos e código). "
            "Qual dessas frentes você quer explorar agora?"
        )

    def _client_chat_unavailable_reply(self, agent: str, message: str, is_en: bool) -> str:
        notice = (
            "The AI response is temporarily unavailable. This is automated fallback guidance, not a model response. "
            if is_en else
            "A resposta da IA está temporariamente indisponível. Esta é uma orientação automática de contingência, não uma resposta do modelo. "
        )
        return notice + self._client_chat_fallback(agent, message, is_en)

    def _handle_client_ai_chat(self, auth: dict[str, Any], data: dict[str, Any]) -> tuple[int, dict[str, str], bytes]:
        subj = str(auth.get("subject") or "")
        now = time.monotonic()
        with _CHAT_LOCK:
            hist_ts = [t for t in _CHAT_BUCKETS.get(subj, []) if now - t < CLIENT_CHAT_WINDOW_SEC]
            if len(hist_ts) >= CLIENT_CHAT_MAX_REQ:
                _CHAT_BUCKETS[subj] = hist_ts
                return self._json(429, {"error": "RATE_LIMITED", "retry_after_sec": int(CLIENT_CHAT_WINDOW_SEC)})
            hist_ts.append(now)
            _CHAT_BUCKETS[subj] = hist_ts

        agent = str(data.get("agent") or "SUPPORT").strip().upper()
        if agent not in CLIENT_CHAT_AGENTS:
            return self._json(400, {"error": "INVALID_AGENT", "allowed_agents": sorted(CLIENT_CHAT_AGENTS.keys())})
        msg = str(data.get("message") or "").strip()
        if len(msg) < 3 or len(msg) > 2000:
            return self._json(400, {"error": "INVALID_MESSAGE_LENGTH"})

        t0 = time.monotonic()
        agent_label, agent_role = CLIENT_CHAT_AGENTS[agent]
        is_en = bool(re.search(r"\b(hello|hi|pricing|plans?|website|english|help|how much)\b", msg, re.I)) and not bool(
            re.search(r"\b(ol[aá]|oi|pre[cç]o|plano|site|tribut|cnpj|pagamento|quero|como|gra[cç]a|enviar|renda)\b", msg, re.I)
        )

        # Pre-LLM GUARDIAN deterministic guards (0ms)
        if re.search(r"\b(cpf|senha|password|cvv|cart[aã]o\s+de\s+cr[eé]dito|chave\s+pix|token\s+de\s+acesso)\b", msg, re.I):
            rep = (
                "For your security, never share CPF, passwords, card numbers, or PIX keys in chat. Use only official checkout after selecting a plan."
                if is_en
                else "Por segurança (GUARDIAN), nunca informe CPF, senhas, dados de cartão ou chaves PIX pelo chat. Para contratar, utilize apenas o checkout oficial em https://gaia.lamayoai.com/contratar ou https://gaia.lamayoai.com/tax/planos."
            )
            return self._json(200, {
                "ok": True, "agent": agent, "agent_label": agent_label, "model": "guardian-policy",
                "guardian_status": "GUARDIAN_PII_BLOCKED", "delivery_requires_payment": True,
                "reply": rep, "elapsed_ms": int((time.monotonic() - t0) * 1000),
            })

        if re.search(
            r"(de\s+gra[cç]a|gr[aá]tis|gratuit[oa]?|sem\s+pagar|free\s+work|do\s+it\s+for\s+free|"
            r"posso\s+(te\s+)?enviar\s+aqui|mando\s+aqui|enviar\s+(aqui|os\s+dados|os\s+arquivos|o\s+xml|documentos)|"
            r"faz(er)?\s+(pra|para)\s+mim|executa(r)?\s+aqui|gera(r)?\s+(o\s+)?(site|pdf|zip|c[oó]digo|relat[oó]rio)\s+aqui)",
            msg,
            re.I,
        ):
            rep = (
                "Live AI chat is unlocked for planning, technical guidance, and pricing. "
                "Do not share personal financial files here — paid execution and deliveries unlock after checkout at "
                "https://gaia.lamayoai.com/contratar or https://gaia.lamayoai.com/tax/planos."
                if is_en
                else "O chat é liberado para tirar dúvidas, comparar planos e planejar escopo — não recebemos arquivos financeiros aqui nem executamos entregas comerciais avulsas sem contratação. "
                "A entrega de projetos, auditoria XML NF-e 55 e geração de PDFs desbloqueiam automaticamente após confirmação do pagamento em "
                "https://gaia.lamayoai.com/contratar ou https://gaia.lamayoai.com/tax/planos."
            )
            return self._json(200, {
                "ok": True, "agent": agent, "agent_label": agent_label, "model": "guardian-policy",
                "guardian_status": "GUARDIAN_PAYMENT_GATE", "delivery_requires_payment": True,
                "reply": rep, "elapsed_ms": int((time.monotonic() - t0) * 1000),
            })

        if re.search(
            r"\b(imposto\s+de\s+renda|irpf|irpj|csll|declara[cç][aã]o\s+(anual|do\s+ir)|malha\s+fina|restitui[cç][aã]o|"
            r"mei\b|inss|fgts|esocial)\b",
            msg,
            re.I,
        ):
            rep = (
                "Clarification (GAIA TAX): we do NOT handle Income Tax (IRPF), MEI, or payroll (INSS/FGTS/eSocial). "
                "GAIA TAX covers Tax Reform Regular Regime (CBS/IBS/IS), Simples Nacional (CBS/IBS), NF-e 55 XML batch audits, and DANFSe PDF (open-source RFB MIT engines, not RFB-endorsed). "
                "Plans from R$ 49.90 to R$ 599.90/mo at https://gaia.lamayoai.com/tax/planos."
                if is_en
                else "Esclarecimento GAIA TAX: não fazemos Declaração de Imposto de Renda (IRPF), MEI nem folha (INSS/FGTS/eSocial).\n\n"
                "Atendemos a Reforma Tributária do Consumo com Regime Regular (CBS/IBS/IS), Simples Nacional (CBS/IBS), auditoria em lote de XML NF-e modelo 55, "
                "geração de DANFSe PDF e dossiês com SHA-256 (motores MIT da RFB, não homologados pela RFB). "
                "Planos mensais sem fidelidade de R$ 49,90 a R$ 599,90/mês em https://gaia.lamayoai.com/tax/planos."
            )
            return self._json(200, {
                "ok": True, "agent": agent, "agent_label": agent_label, "model": "guardian-policy",
                "guardian_status": "GUARDIAN_SCOPE_BOUNDARY", "delivery_requires_payment": True,
                "reply": rep, "elapsed_ms": int((time.monotonic() - t0) * 1000),
            })

        raw_hist = data.get("history")
        has_hist = isinstance(raw_hist, list) and len(raw_hist) > 0
        faq_reply = self._match_tax_faq(agent, msg, is_en, has_hist)
        if faq_reply:
            faq_model = "gaia-faq-cache"
            _trb = _tax_sec_bridge()
            if _trb:
                try:
                    faq_reply = _trb.sanitize_markdown_output(faq_reply)
                    _trb.audit_event("gaia-tax", subj, "tax", f"ai_chat_{agent}", {"model": "gaia-faq-cache"}, log_path=TAX_AUDIT_LOG_PATH)
                except Exception:
                    pass
            if not isinstance(faq_reply, str) or not faq_reply.strip():
                faq_reply = self._client_chat_unavailable_reply(agent, msg, is_en)
                faq_model = "gaia-deterministic-fallback"
                logging.warning("client_chat_faq_sanitizer_empty agent=%s", agent)
            return self._json(200, {
                "ok": True,
                "agent": agent,
                "agent_label": agent_label,
                "model": faq_model,
                "guardian_status": "APPROVED_CHAT_ONLY",
                "delivery_requires_payment": True,
                "reply": faq_reply,
                "elapsed_ms": int((time.monotonic() - t0) * 1000),
                "ttft_ms": int((time.monotonic() - t0) * 1000),
            })

        try:
            clean_reply, meta = self._stream_client_ai_chat(
                subj=subj,
                agent=agent,
                agent_label=agent_label,
                agent_role=agent_role,
                msg=msg,
                raw_hist=raw_hist,
                is_en=is_en,
                t0=t0,
            )
        except RuntimeError as exc:
            return self._json(503, {"ok": False, "error": str(exc)[:120], "agent": agent, "agent_label": agent_label})

        return self._json(200, {
            "ok": True,
            "agent": agent,
            "agent_label": agent_label,
            "model": meta.get("model", OLLAMA_CHAT_MODEL),
            "guardian_status": "APPROVED_CHAT_ONLY",
            "delivery_requires_payment": True,
            "reply": clean_reply,
            "elapsed_ms": int((time.monotonic() - t0) * 1000),
            "ttft_ms": meta.get("ttft_ms"),
        })

    def _match_tax_faq(self, agent: str, msg: str, is_en: bool, has_hist: bool) -> str | None:
        if is_en or len(msg) > 130:
            return None
        low = " ".join(msg.casefold().split())
        if has_hist and not any(k in low for k in ("preço", "preco", "valor", "plano", "planos", "quanto custa")):
            return None
        if re.search(r"\b(c[oó]digo|python|javascript|sql|bug|erro|api)\b", low):
            return None
        idx = sum(ord(ch) for ch in low) % 2
        if re.search(r"\b(planos?|pre[cç]os?|valores?|quanto\s+custa)\b", low):
            if agent in ("TAX", "SUPPORT", "SALES") and re.search(r"\b(tax|tribut|fiscal|xml|danfse|cnpj|simples|cbs|ibs)\b", low):
                opts = [
                    "Os planos oficiais do GAIA TAX (/tax/planos) são sem fidelidade: Individual R$ 49,90/mês (1 CNPJ, 100 XMLs), Contador R$ 99,90/mês (10 CNPJs), Advocacia R$ 149,90/mês (15 CNPJs), Escritório R$ 299,90/mês (50 CNPJs) e Empresarial R$ 599,90/mês (150 CNPJs). Todos incluem Regime Regular CBS/IBS/IS, Simples Nacional, DANFSe PDF e 300 chamadas/dia robustas no Pandora One.",
                    "No GAIA TAX você escolhe pelo volume mensal: Individual R$ 49,90 (1 CNPJ), Contador R$ 99,90 (10 CNPJs), Advocacia R$ 149,90 (15 CNPJs), Escritório R$ 299,90 (50 CNPJs) ou Empresarial R$ 599,90/mês (150 CNPJs) — todos com auditoria NF-e 55, motores RFB MIT (não homologados pela RFB) e 300 execuções diárias no Developer Core & Antigravity.",
                ]
                return opts[idx]
            if agent != "TAX":
                opts = [
                    "Na GAIA NEMISIS oferecemos Free (R$ 0), Starter (R$ 39,90/mês), Pro (R$ 79,90/mês) e Studio (R$ 149,90/mês com 300 chamadas/dia no Developer Core & Antigravity), além do GAIA TAX (R$ 49,90 a R$ 599,90/mês) e 15 serviços avulsos sob medida em /contratar.",
                    "Você pode iniciar no Free (R$ 0, 10 chamadas Dev/AG), evoluir para Starter (R$ 39,90), Pro (R$ 79,90) ou Studio (R$ 149,90/mês com 300 chamadas/dia e contexto ampliado), ou contratar os planos fiscais do GAIA TAX a partir de R$ 49,90/mês.",
                ]
                return opts[idx]
        return None

    def _stream_client_ai_chat(
        self,
        *,
        subj: str,
        agent: str,
        agent_label: str,
        agent_role: str,
        msg: str,
        raw_hist: Any,
        is_en: bool,
        t0: float,
        on_chunk: Any = None,
        cancel_ev: threading.Event | None = None,
        register_resp: Any = None,
    ) -> tuple[str, dict[str, Any]]:
        sys_prompt = (
            f"Você é {agent_label} da plataforma GAIA (GAIA NEMISIS, GAIA TAX e Pandora One). Papel: {agent_role} "
            f"Responda em {'English' if is_en else 'português do Brasil natural, direto e humano'} em 2 a 4 frases, sem repetir o histórico nem despejar catálogos longos. "
            "Fatos reais: GAIA NEMISIS Free R$ 0, Starter R$ 39,90, Pro R$ 79,90, Studio R$ 149,90/mês (/planos); "
            "GAIA TAX Individual R$ 49,90 a Empresarial R$ 599,90/mês (CBS/IBS/IS Regular 1.7.3, Simples 1.0.2, NF-e 55, DANFSe MIT RFB, não homologado pela RFB); "
            "Studio e GAIA TAX liberam 300 chamadas/dia no Pandora One Dev/Antigravity. Nunca peça CPF, senhas ou PIX."
        )
        msgs: list[dict[str, str]] = [{"role": "system", "content": sys_prompt}]
        if isinstance(raw_hist, list):
            for item in raw_hist[-6:]:
                if not isinstance(item, dict):
                    continue
                role = str(item.get("role") or "").strip().lower()
                content = str(item.get("content") or "").strip()
                if role in ("user", "assistant") and content and not re.search(r"imposto\s+de\s+renda|renda\s+bruta", content, re.I):
                    msgs.append({"role": role, "content": content[:500]})
        msgs.append({"role": "user", "content": msg})

        deadline = time.monotonic() + CLIENT_CHAT_TOTAL_BUDGET_SEC
        if not TAX_CHAT_SLOT.acquire(timeout=CLIENT_CHAT_QUEUE_WAIT_SEC):
            raise RuntimeError("TAX_CHAT_BUSY")
        ttft_ms = None
        used_model = OLLAMA_CHAT_MODEL
        prev_visible = ""
        last_err: Exception | None = None
        try:
            targets = [
                (OLLAMA_CHAT_URL, OLLAMA_CHAT_MODEL),
                (OLLAMA_CHAT_FALLBACK_URL, "pandora-one:1.5b"),
            ]
            if os.environ.get("GAIA_ENABLE_SPOT_OLLAMA", "0") == "1" and _spot_ollama_reachable():
                targets.insert(0, (SPOT_OLLAMA_URL, SPOT_OLLAMA_MODEL))
            for idx, (target_url, target_model) in enumerate(targets):
                remaining = deadline - time.monotonic()
                if remaining <= 0:
                    last_err = TimeoutError("CLIENT_CHAT_TOTAL_TIMEOUT")
                    break
                if cancel_ev and cancel_ev.is_set():
                    return "", {"model": used_model, "ttft_ms": ttft_ms}
                target_timeout = min(10.0 if target_url == SPOT_OLLAMA_URL else CLIENT_CHAT_REQUEST_TIMEOUT_SEC, remaining)
                raw_acc = ""
                prev_visible = ""
                used_model = target_model
                payload = json.dumps({
                    "model": target_model,
                    "messages": msgs,
                    "stream": True,
                    "think": False,
                    "keep_alive": -1,
                    "options": {"temperature": 0.45, "repeat_penalty": 1.15, "num_predict": CLIENT_CHAT_MAX_PREDICT, "num_ctx": 4096, "num_thread": 24 if target_url == SPOT_OLLAMA_URL else 4},
                }, ensure_ascii=False).encode("utf-8")
                req = urllib.request.Request(target_url, data=payload, headers={"Content-Type": "application/json"}, method="POST")
                try:
                    resp = _LOCAL_OPENER.open(req, timeout=target_timeout)
                    if register_resp:
                        register_resp(resp)
                    try:
                        for raw_line in resp:
                            if cancel_ev and cancel_ev.is_set():
                                break
                            if time.monotonic() >= deadline:
                                raise TimeoutError("CLIENT_CHAT_TOTAL_TIMEOUT")
                            s_line = raw_line.strip()
                            if not s_line:
                                continue
                            chunk = json.loads(s_line.decode("utf-8", errors="ignore"))
                            tok = (chunk.get("message") or {}).get("content") or ""
                            if tok:
                                raw_acc += tok
                                vis = re.sub(r"(?is)<think>.*?</think>", "", raw_acc)
                                if "<think>" in vis.lower() and "</think>" not in vis.lower():
                                    vis = re.sub(r"(?is)<think>.*$", "", vis)
                                vis = vis.lstrip()
                                if len(vis) > len(prev_visible):
                                    delta = vis[len(prev_visible):]
                                    prev_visible = vis
                                    if ttft_ms is None:
                                        ttft_ms = int((time.monotonic() - t0) * 1000)
                                    if on_chunk:
                                        on_chunk(delta, vis, ttft_ms, used_model)
                            if chunk.get("done"):
                                break
                    finally:
                        try:
                            resp.close()
                        except Exception:
                            pass
                    if cancel_ev and cancel_ev.is_set():
                        return "", {"model": used_model, "ttft_ms": ttft_ms}
                    if prev_visible.strip():
                        break
                except Exception as exc:
                    last_err = exc
                    logging.warning(
                        "client_ai_chat_attempt_failed agent=%s model=%s target=%s error=%s",
                        agent, target_model,
                        "spot" if target_url == SPOT_OLLAMA_URL else "local",
                        type(exc).__name__,
                    )
                    if cancel_ev and cancel_ev.is_set():
                        return "", {"model": used_model, "ttft_ms": ttft_ms}
                    if idx + 1 < len(targets) and time.monotonic() < deadline:
                        continue
                    break
        finally:
            TAX_CHAT_SLOT.release()

        if cancel_ev and cancel_ev.is_set():
            return "", {"model": used_model, "ttft_ms": ttft_ms}

        reply_txt = prev_visible.strip()
        low_msg = msg.lower()
        low_rep = reply_txt.lower()
        forbidden_out = bool(
            re.search(
                r"imposto\s+de\s+renda|\birpf\b|\birpj\b|renda\s+bruta|despesas\s+dedut|bens\s+e\s+direitos|"
                r"pode\s+enviar\s+aqui|envie\s+(seus\s+dados|os\s+arquivos|seu\s+xml|aqui)|"
                r"fa[cç]o\s+de\s+gra[cç]a|fa[cç]o\s+gratuit",
                low_rep,
            )
        )
        asks_unsupported = bool(re.search(r"\bmei\b|irpf|imposto\s+de\s+renda", low_msg))
        negated = any(tok in low_rep for tok in ("não", "nao", "roadmap", "not active", "ainda", "futuro"))
        if forbidden_out or (agent == "TAX" and asks_unsupported and not negated):
            reply_txt = self._client_chat_fallback(agent, msg, is_en)
            used_model = "guardian-policy"
        elif not reply_txt:
            reason = "timeout" if time.monotonic() >= deadline or isinstance(last_err, TimeoutError) else (
                "unavailable" if last_err is not None else "empty"
            )
            logging.warning("client_chat_using_deterministic_fallback agent=%s reason=%s", agent, reason)
            reply_txt = self._client_chat_unavailable_reply(agent, msg, is_en)
            used_model = "gaia-deterministic-fallback"

        clean_reply = re.sub(r"[\x00-\x08\x0b\x0c\x0e-\x1f]", "", reply_txt).strip()[:2400]
        _trb = _tax_sec_bridge()
        if _trb:
            try:
                clean_reply = _trb.sanitize_markdown_output(clean_reply)
                _trb.audit_event("gaia-tax", subj, "tax", f"ai_chat_{agent}", {"model": used_model}, log_path=TAX_AUDIT_LOG_PATH)
            except Exception:
                pass
        if not isinstance(clean_reply, str) or not clean_reply.strip():
            logging.warning("client_chat_sanitizer_empty agent=%s", agent)
            clean_reply = self._client_chat_unavailable_reply(agent, msg, is_en)
            used_model = "gaia-deterministic-fallback"
        return clean_reply, {"model": used_model, "ttft_ms": ttft_ms}

    def _start_client_ai_chat_job(self, auth: dict[str, Any], data: dict[str, Any]) -> tuple[int, dict[str, str], bytes]:
        subj = str(auth.get("subject") or "")
        agent = str(data.get("agent") or "SUPPORT").strip().upper()
        if agent not in CLIENT_CHAT_AGENTS:
            return self._json(400, {"error": "INVALID_AGENT"})
        msg = str(data.get("message") or "").strip()
        if len(msg) < 3 or len(msg) > 2000:
            return self._json(400, {"error": "INVALID_MESSAGE_LENGTH"})
        agent_label, agent_role = CLIENT_CHAT_AGENTS[agent]
        is_en = bool(re.search(r"\b(hello|hi|pricing|plans?|website|english|help|how much)\b", msg, re.I)) and not bool(
            re.search(r"\b(ol[aá]|oi|pre[cç]o|plano|site|tribut|cnpj|pagamento|quero|como|gra[cç]a|enviar|renda)\b", msg, re.I)
        )
        # Immediate policy / FAQ fast path
        if (
            re.search(r"\b(cpf|senha|password|cvv|cart[aã]o\s+de\s+cr[eé]dito|chave\s+pix|token\s+de\s+acesso)\b", msg, re.I)
            or re.search(r"(de\s+gra[cç]a|gr[aá]tis|gratuit[oa]?|sem\s+pagar|posso\s+(te\s+)?enviar\s+aqui|mando\s+aqui)", msg, re.I)
            or re.search(r"\b(imposto\s+de\s+renda|irpf|irpj|csll|mei\b|inss|fgts|esocial)\b", msg, re.I)
            or self._match_tax_faq(agent, msg, is_en, bool(isinstance(data.get("history"), list) and data.get("history")))
        ):
            st, hdrs, raw = self._handle_client_ai_chat(auth, data)
            if st != 200:
                return st, hdrs, raw
            d = json.loads(raw.decode("utf-8"))
            d["status"] = "completed"
            d["cursor"] = len(d.get("reply") or "")
            d["delta"] = d.get("reply") or ""
            return self._json(200, d)

        job_id = uuid.uuid4().hex
        cond = threading.Condition()
        cancel_ev = threading.Event()
        t0 = time.monotonic()
        with _TAX_JOBS_LOCK:
            now_s = time.time()
            for old_k in [k for k, v in _TAX_JOBS.items() if now_s - v.get("created_at", 0) > 3600]:
                del _TAX_JOBS[old_k]
            _TAX_JOBS[job_id] = {
                "job_id": job_id,
                "owner": subj,
                "agent": agent,
                "agent_label": agent_label,
                "status": "queued",
                "reply": "",
                "model": OLLAMA_CHAT_MODEL,
                "ttft_ms": None,
                "elapsed_ms": 0,
                "error": None,
                "created_at": now_s,
                "cond": cond,
                "cancel_ev": cancel_ev,
                "active_resp": None,
            }

        def _worker():
            with _TAX_JOBS_LOCK:
                j = _TAX_JOBS.get(job_id)
                if not j or j.get("status") == "cancelled":
                    return
                j["status"] = "running"
                with j["cond"]:
                    j["cond"].notify_all()
            try:
                def on_chunk(delta, full, ttft, mdl):
                    with _TAX_JOBS_LOCK:
                        jb = _TAX_JOBS.get(job_id)
                        if not jb or cancel_ev.is_set() or jb.get("status") == "cancelled":
                            return
                        jb["reply"] = full
                        jb["model"] = mdl
                        if ttft is not None and jb.get("ttft_ms") is None:
                            jb["ttft_ms"] = ttft
                        jb["elapsed_ms"] = int((time.monotonic() - t0) * 1000)
                        with jb["cond"]:
                            jb["cond"].notify_all()

                def reg_resp(r_obj):
                    with _TAX_JOBS_LOCK:
                        jb = _TAX_JOBS.get(job_id)
                        if jb:
                            jb["active_resp"] = r_obj
                            if cancel_ev.is_set():
                                try:
                                    r_obj.close()
                                except Exception:
                                    pass

                rep, meta = self._stream_client_ai_chat(
                    subj=subj, agent=agent, agent_label=agent_label, agent_role=agent_role,
                    msg=msg, raw_hist=data.get("history"), is_en=is_en, t0=t0,
                    on_chunk=on_chunk, cancel_ev=cancel_ev, register_resp=reg_resp,
                )
                upd = {
                    "status": "cancelled" if cancel_ev.is_set() else "completed",
                    "reply": "" if cancel_ev.is_set() else rep,
                    "model": meta.get("model"),
                    "ttft_ms": meta.get("ttft_ms"),
                    "elapsed_ms": int((time.monotonic() - t0) * 1000),
                    "active_resp": None,
                }
            except Exception as exc:
                upd = {
                    "status": "cancelled" if cancel_ev.is_set() else "failed",
                    "error": str(exc)[:180],
                    "elapsed_ms": int((time.monotonic() - t0) * 1000),
                    "active_resp": None,
                }
            with _TAX_JOBS_LOCK:
                jb = _TAX_JOBS.get(job_id)
                if jb:
                    if jb.get("status") == "cancelled":
                        upd["status"] = "cancelled"
                    jb.update(upd)
                    with jb["cond"]:
                        jb["cond"].notify_all()

        threading.Thread(target=_worker, daemon=True).start()
        return self._json(202, {"ok": True, "job_id": job_id, "status": "queued", "agent": agent, "agent_label": agent_label})

    def _status_client_ai_chat_job(self, auth: dict[str, Any], data: dict[str, Any]) -> tuple[int, dict[str, str], bytes]:
        subj = str(auth.get("subject") or "")
        job_id = str(data.get("job_id") or "")
        action = str(data.get("action") or "").lower()
        cursor = max(0, int(data.get("cursor") or 0))
        wait_s = min(max(int(data.get("wait_ms") or 0), 0), 550) / 1000.0
        resp_close = None
        cond = None
        with _TAX_JOBS_LOCK:
            j = _TAX_JOBS.get(job_id)
            if not j or j.get("owner") != subj:
                return self._json(404, {"ok": False, "error": "CHAT_JOB_NOT_FOUND"})
            if action == "cancel":
                j["cancel_ev"].set()
                if j.get("status") in ("queued", "running"):
                    j["status"] = "cancelled"
                resp_close = j.get("active_resp")
                j["active_resp"] = None
                cond = j["cond"]
            needs_wait = (
                action != "cancel"
                and wait_s > 0
                and j.get("status") in ("queued", "running")
                and len(j.get("reply") or "") <= cursor
            )
            cond = j["cond"]
        if resp_close is not None:
            try:
                resp_close.close()
            except Exception:
                pass
        if action == "cancel" and cond is not None:
            with cond:
                cond.notify_all()
        if needs_wait:
            dl = time.monotonic() + wait_s
            with cond:
                while True:
                    with _TAX_JOBS_LOCK:
                        j2 = _TAX_JOBS.get(job_id)
                        if not j2 or j2.get("status") not in ("queued", "running") or len(j2.get("reply") or "") > cursor:
                            break
                    rem = dl - time.monotonic()
                    if rem <= 0:
                        break
                    cond.wait(timeout=rem)
        with _TAX_JOBS_LOCK:
            jf = _TAX_JOBS.get(job_id)
            if not jf or jf.get("owner") != subj:
                return self._json(404, {"ok": False, "error": "CHAT_JOB_NOT_FOUND"})
            rep = jf.get("reply") or ""
            cur = min(cursor, len(rep))
            return self._json(200, {
                "ok": jf.get("status") != "failed",
                "job_id": job_id,
                "status": jf.get("status"),
                "agent": jf.get("agent"),
                "agent_label": jf.get("agent_label"),
                "model": jf.get("model"),
                "reply": rep,
                "delta": rep[cur:],
                "cursor": len(rep),
                "ttft_ms": jf.get("ttft_ms"),
                "elapsed_ms": jf.get("elapsed_ms"),
                "error": jf.get("error"),
            })

    def handle(
        self,
        *,
        method: str,
        raw_path: str,
        headers: dict[str, str],
        body: bytes = b"",
    ) -> tuple[int, dict[str, str], bytes]:
        parsed = urllib.parse.urlparse(raw_path)
        path = parsed.path.rstrip("/") or "/"
        qs = urllib.parse.parse_qs(parsed.query)
        fl = self.flags()

        try:
            # --- ESPELHOS LOOPBACK DA VERSAO OFICIAL RFB (apenas 127.0.0.1:18082, bloqueados externamente) ---
            if method == "GET" and path in ("/_internal/rfb-version", "/_internal/rfb-simples-version"):
                lower_hdrs = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
                host_hdr = lower_hdrs.get("host", "").strip().lower()
                if host_hdr != "127.0.0.1:18082" or lower_hdrs.get("x-forwarded-for") or lower_hdrs.get("x-forwarded-host"):
                    return self._json(403, {"error": "LOOPBACK_ONLY"})
                rfb_path = Path(
                    "/var/lib/gaia-tax/rfb_simples_version.json"
                    if path == "/_internal/rfb-simples-version"
                    else "/var/lib/gaia-tax/rfb_remote_version.json"
                )
                if not rfb_path.is_file():
                    return self._json(503, {"error": "RFB_VERSION_NOT_SYNCED"})
                return self._json(200, json.loads(rfb_path.read_text(encoding="utf-8")))

            # --- HEALTH PUBLICO ---
            if method == "GET" and path in ("/health", "/api/tax/v1/health"):
                rtc_st = self.rtc.health_version()
                simples_st = self.simples.health_version() if fl.is_enabled("TAX_SIMPLES") else {"ok": False, "disabled": True}
                danfse_st = self.danfse.health() if fl.is_enabled("TAX_DANFSE") else {"ok": False, "disabled": True}
                return self._json(200, {
                    "ok": True,
                    "service": "gaia-tax-api",
                    "rtc_ok": bool(rtc_st.get("ok")),
                    "rtc_version_status": rtc_st.get("data"),
                    "simples_ok": bool(simples_st.get("ok")),
                    "simples_version_status": simples_st.get("data"),
                    "danfse_ok": bool(danfse_st.get("ok")),
                    "flags": fl.as_dict(),
                    "agents_metadata": {"preserves_13_agents": True, "new_agent_created": False},
                })

            # --- CATALOGO PUBLICO SEGURO (fail-closed quando TAX_PUBLIC/TAX_SALES=false) ---
            if method == "GET" and path == "/api/tax/v1/plans":
                sales_on = fl.is_enabled("TAX_SALES")
                plans = self.prices.list_public_plans(sales_flag_enabled=sales_on)
                return self._json(200, {
                    "tax_public": fl.is_enabled("TAX_PUBLIC"),
                    "tax_sales": sales_on,
                    "buyable_count": sum(1 for p in plans if p["sale_enabled"]),
                    "plans": plans,
                })

            # --- ASSETS ESTATICOS (CSP script-src 'self', zero script inline nas views) ---
            if method == "GET" and path == "/tax/styles.css":
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE") or fl.is_enabled("TAX_ADMIN")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                css_bytes = Path(__file__).with_name("styles.css").read_bytes()
                return 200, {"Content-Type": "text/css; charset=utf-8", "Cache-Control": "no-store"}, css_bytes

            if method == "GET" and path == "/tax/app.js":
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE") or fl.is_enabled("TAX_ADMIN")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                js_bytes = Path(__file__).with_name("app.js").read_bytes()
                return 200, {"Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store"}, js_bytes

            if method == "GET" and path in ("/tax/gaia-experience.css", "/tax/gaia-experience.js", "/tax/gaia-experience-worker.js"):
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE") or fl.is_enabled("TAX_ADMIN")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                fn = path.rsplit("/", 1)[-1]
                ct = "text/css; charset=utf-8" if fn.endswith(".css") else "application/javascript; charset=utf-8"
                return 200, {"Content-Type": ct, "Cache-Control": "no-store"}, Path(__file__).with_name(fn).read_bytes()

            if method == "GET" and path == "/tax/theme.js":
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE") or fl.is_enabled("TAX_ADMIN")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                th_bytes = Path(__file__).with_name("theme.js").read_bytes()
                return 200, {"Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store"}, th_bytes

            if method == "GET" and path == "/tax/mockup.js":
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE") or fl.is_enabled("TAX_ADMIN")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                mk_bytes = Path(__file__).with_name("mockup.js").read_bytes()
                return 200, {"Content-Type": "application/javascript; charset=utf-8", "Cache-Control": "no-store"}, mk_bytes

            if method == "GET" and path in ("/tax/termos", "/tax/privacidade"):
                if not (fl.is_enabled("TAX_PUBLIC") or fl.is_enabled("TAX_WORKSPACE")):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                kind = "privacidade" if path.endswith("/privacidade") else "termos"
                return self._html(200, views.render_legal_doc(kind))

            if method in ("GET", "HEAD") and (path == "/tax/experiencia" or path.startswith("/tax/experiencia/")):
                if not fl.is_enabled("TAX_PUBLIC"):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                exp_root = Path(__file__).with_name("experiencia").resolve()
                rel = path[len("/tax/experiencia"):].lstrip("/")
                if not rel:
                    rel = "index.html"
                if ".." in rel or chr(92) in rel or chr(0) in rel:
                    return self._json(404, {"error": "NOT_FOUND"})
                target = (exp_root / rel).resolve()
                try:
                    target.relative_to(exp_root)
                except ValueError:
                    return self._json(404, {"error": "NOT_FOUND"})
                if not target.is_file():
                    return self._json(404, {"error": "NOT_FOUND"})
                ext = target.suffix.lower()
                mime = {
                    ".html": "text/html; charset=utf-8",
                    ".js": "application/javascript; charset=utf-8",
                    ".css": "text/css; charset=utf-8",
                    ".svg": "image/svg+xml",
                    ".png": "image/png",
                    ".json": "application/json; charset=utf-8",
                    ".wasm": "application/wasm",
                    ".glb": "model/gltf-binary",
                }.get(ext, "application/octet-stream")
                hdrs = {
                    "Content-Type": mime,
                    "Cache-Control": "no-store" if ext == ".html" else "public, max-age=3600",
                }
                if ext == ".html":
                    hdrs["Content-Security-Policy"] = (
                        "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; "
                        "style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; "
                        "worker-src 'self' blob:; connect-src 'self'; font-src 'self' data:; "
                        "frame-ancestors 'none'; base-uri 'self'"
                    )
                return 200, hdrs, target.read_bytes()

            if method == "GET" and path in ("/tax", "/tax/planos", "/tax/fontes-e-limites", "/tax/fontes", "/tax/retorno"):
                if not fl.is_enabled("TAX_PUBLIC"):
                    return self._json(404, {"error": "TAX_PUBLIC_DISABLED"})
                if path in ("/tax", "/tax/planos"):
                    plans = self.prices.list_public_plans(sales_flag_enabled=fl.is_enabled("TAX_SALES"))
                    return self._html(200, views.render_public_home(plans, fl.is_enabled("TAX_SALES"), active_tab=("planos" if path == "/tax/planos" else "tax")))
                if path in ("/tax/fontes-e-limites", "/tax/fontes"):
                    return self._html(200, views.render_fontes_limites(self._manifest(), flags=fl.as_dict()))
                if path == "/tax/retorno":
                    st = (qs.get("status") or ["aguardando"])[0]
                    ref = (qs.get("external_reference") or [""])[0]
                    return self._html(200, views.render_retorno_page(st, ref))

            if method == "GET" and path == "/tax/app":
                if not fl.is_enabled("TAX_WORKSPACE"):
                    return self._json(404, {"error": "TAX_WORKSPACE_DISABLED"})
                return self._html(200, views.render_workspace_shell())

            if method == "GET" and path == "/admin/tax/whatsapp":
                if not fl.is_enabled("TAX_ADMIN"):
                    return self._json(404, {"error": "TAX_ADMIN_DISABLED"})
                return self._html(200, views.render_admin_whatsapp())

            if method == "GET" and path in ("/admin/tax/precos", "/admin/tax/operacao"):
                if not fl.is_enabled("TAX_ADMIN"):
                    return self._json(404, {"error": "TAX_ADMIN_DISABLED"})
                auth = self._verify_auth(headers, method)
                if not auth["is_admin"]:
                    raise PermissionError("ADMIN_PRINCIPAL_REQUIRED")
                if path == "/admin/tax/precos":
                    return self._html(200, views.render_admin_precos(self.prices.list_admin_catalog()))
                return self._html(200, views.render_admin_operacao(fl.as_dict(), self.rtc.health_version(), 27))

            # --- WEBHOOK WHATSAPP META CLOUD API (GET challenge + POST inbound) ---
            if method in ("GET", "POST") and path == "/api/tax/v1/webhooks/whatsapp":
                return self._proxy_whatsapp_webhook(
                    method=method,
                    raw_query=parsed.query,
                    headers=headers,
                    body=body,
                )

            # --- WEBHOOK MERCADO PAGO ---
            if method == "POST" and path == "/api/tax/v1/webhooks/mercadopago":
                if len(body) > MAX_JSON_BODY_BYTES:
                    return self._json(413, {"error": "PAYLOAD_TOO_LARGE"})
                payload = json.loads(body.decode("utf-8") or "{}")
                hdr = {k.lower(): v for k, v in headers.items()}
                data_id = str(
                    payload.get("data_id")
                    or (payload.get("data") or {}).get("id")
                    or payload.get("resource_id")
                    or (qs.get("data.id") or qs.get("id") or [""])[0]
                    or ""
                )
                default_env = "live" if (fl.is_enabled("TAX_SALES") and payload.get("live_mode") is not False) else "test"
                env = str(payload.get("environment") or default_env)
                ev_id = str(payload.get("event_id") or payload.get("id") or hdr.get("x-request-id") or uuid.uuid4())
                topic = str(payload.get("topic") or payload.get("type") or (qs.get("topic") or qs.get("type") or ["payment"])[0])
                res = self.reconciler.ingest_webhook(
                    environment=env,
                    event_id=ev_id,
                    topic=topic,
                    resource_id=data_id,
                    x_signature=hdr.get("x-signature"),
                    x_request_id=hdr.get("x-request-id"),
                    adapter=self.mp,
                    provider_snapshot=payload.get("snapshot"),
                    sales_enabled=fl.is_enabled("TAX_SALES"),
                    is_test=bool(payload.get("is_test_isolation")),
                )
                return self._json(200, res)

            # --- ENDPOINTS AUTENTICADOS WORKSPACE / ADMIN / PROSPECTION ---
            auth = self._verify_auth(headers, method)

            if method == "GET" and path == "/api/tax/v1/agents":
                return self._json(200, get_tax_agent_registry_metadata())

            if method == "POST" and path == "/api/tax/v1/client/ai-chat":
                return self._handle_client_ai_chat(auth, self._parse_json(body))

            if method == "POST" and path == "/api/tax/v1/client/ai-chat/start":
                return self._start_client_ai_chat_job(auth, self._parse_json(body))

            if method == "POST" and path == "/api/tax/v1/client/ai-chat/status":
                return self._status_client_ai_chat_job(auth, self._parse_json(body))

            if method == "GET" and path == "/api/tax/v1/orgs":
                if not fl.is_enabled("TAX_WORKSPACE"):
                    return self._json(403, {"error": "TAX_WORKSPACE_DISABLED"})
                with system_tx(read_only=True) as conn:
                    rows = conn.execute("SELECT * FROM gaia_tax.list_user_orgs(%s)", (auth["subject"],)).fetchall()
                return self._json(200, {"orgs": rows})

            if method == "POST" and path == "/api/tax/v1/orgs":
                if not fl.is_enabled("TAX_WORKSPACE"):
                    return self._json(403, {"error": "TAX_WORKSPACE_DISABLED"})
                data = self._parse_json(body)
                org_id = str(uuid.uuid4())
                is_test = bool(data.get("is_test_isolation"))
                with org_tx(org_id) as conn:
                    org = conn.execute(
                        """
                        INSERT INTO gaia_tax.organizations(id, name, kind, uf, pilot_enabled, status, is_test_isolation)
                        VALUES (%s, %s, %s, %s, %s, 'active', %s)
                        RETURNING *
                        """,
                        (org_id, str(data["name"]).strip(), str(data.get("kind") or "escritorio_contabil"),
                         (str(data["uf"]).upper() if data.get("uf") else None), False, is_test),
                    ).fetchone()
                    conn.execute(
                        """
                        INSERT INTO gaia_tax.memberships(org_id, subject_ref, role, status, is_test_isolation)
                        VALUES (%s, %s, 'owner', 'active', %s)
                        """,
                        (org_id, auth["subject"], is_test),
                    )
                return self._json(201, {"org": dict(org)})

            # --- ADMIN APIs ---
            if path.startswith("/api/tax/v1/admin/"):
                if not fl.is_enabled("TAX_ADMIN"):
                    return self._json(403, {"error": "TAX_ADMIN_DISABLED"})
                if not auth["is_admin"]:
                    raise PermissionError("ADMIN_PRINCIPAL_REQUIRED")

                if method == "GET" and path == "/api/tax/v1/admin/prices":
                    return self._json(200, self.prices.list_admin_catalog())
                if method == "POST" and path == "/api/tax/v1/admin/prices/drafts":
                    data = self._parse_json(body)
                    eff = datetime.fromisoformat(data["effective_at"].replace("Z", "+00:00")) if data.get("effective_at") else None
                    d = self.prices.create_draft(
                        sku=str(data["sku"]),
                        cents=int(data["cents"]),
                        limits_json=dict(data["limits_json"]),
                        reason=str(data["reason"]),
                        created_by=auth["subject"],
                        effective_at=eff,
                    )
                    return self._json(201, {"draft": d})
                m_pub = re.fullmatch(r"/api/tax/v1/admin/prices/drafts/([a-f0-9-]+)/publish", path)
                if method == "POST" and m_pub:
                    data = self._parse_json(body)
                    eff = datetime.fromisoformat(data["effective_at"].replace("Z", "+00:00")) if data.get("effective_at") else None
                    ver = self.prices.publish_draft(
                        draft_id=m_pub.group(1),
                        actor_ref=auth["subject"],
                        reason=data.get("reason"),
                        effective_at=eff,
                        enable_sale=data.get("enable_sale"),
                    )
                    return self._json(200, {"price_version": ver})
                if method == "GET" and path == "/api/tax/v1/admin/operations":
                    return self._json(200, {"flags": fl.as_dict(), "rtc": self.rtc.health_version(), "ufs": 27})

                # Prospeccao Nacional
                if method == "GET" and path == "/api/tax/v1/admin/prospecting/matrix":
                    if not fl.is_enabled("TAX_PROSPECTING"):
                        return self._json(403, {"error": "TAX_PROSPECTING_DISABLED"})
                    return self._json(200, national_matrix_summary())
                if method == "GET" and path == "/api/tax/v1/admin/prospecting/summary":
                    if not fl.is_enabled("TAX_PROSPECTING"):
                        return self._json(403, {"error": "TAX_PROSPECTING_DISABLED"})
                    with system_tx(read_only=True) as conn:
                        totals = conn.execute(
                            """
                            SELECT count(*)::int AS total_leads,
                                   count(DISTINCT uf)::int AS ufs_active,
                                   count(*) FILTER (WHERE contact_email_hash IS NOT NULL AND opt_out IS FALSE)::int AS with_b2b_email,
                                   count(*) FILTER (WHERE contact_whatsapp_url IS NOT NULL)::int AS with_whatsapp,
                                   count(*) FILTER (WHERE opt_out IS TRUE)::int AS opted_out
                            FROM gaia_tax.prospecting_leads
                            WHERE is_test_isolation IS FALSE
                            """
                        ).fetchone()
                        by_uf = conn.execute(
                            """
                            SELECT uf, count(*)::int AS leads
                            FROM gaia_tax.prospecting_leads
                            WHERE is_test_isolation IS FALSE
                            GROUP BY uf ORDER BY leads DESC, uf ASC
                            """
                        ).fetchall()
                        by_source = conn.execute(
                            """
                            SELECT COALESCE(source_kind, source_channel) AS source, count(*)::int AS leads
                            FROM gaia_tax.prospecting_leads
                            WHERE is_test_isolation IS FALSE
                            GROUP BY 1 ORDER BY leads DESC
                            """
                        ).fetchall()
                        by_seg = conn.execute(
                            """
                            SELECT segment, recommended_sku, count(*)::int AS leads
                            FROM gaia_tax.prospecting_leads
                            WHERE is_test_isolation IS FALSE
                            GROUP BY 1, 2 ORDER BY leads DESC
                            """
                        ).fetchall()
                        outreach = conn.execute(
                            """
                            SELECT count(*)::int AS total_drafts,
                                   count(*) FILTER (WHERE guardian_passed IS TRUE AND authorizer_state = 'approved_for_authorized_channel')::int AS approved_drafts,
                                   count(*) FILTER (WHERE dispatch_status = 'pending' AND authorizer_state = 'approved_for_authorized_channel')::int AS queued_send,
                                   COALESCE(sum(external_sends), 0)::int AS sent_total,
                                   count(*) FILTER (WHERE external_sends = 1 AND dispatched_at >= date_trunc('day', now() AT TIME ZONE 'UTC'))::int AS sent_today
                            FROM gaia_tax.outreach_drafts
                            WHERE is_test_isolation IS FALSE
                            """
                        ).fetchone()
                        recent = conn.execute(
                            """
                            SELECT id, uf, region, city, cnae, entity_name, entity_kind, segment,
                                   recommended_sku, fit_score, source_channel, source_kind, stage,
                                   contact_email_masked, opt_out, created_at
                            FROM gaia_tax.prospecting_leads
                            WHERE is_test_isolation IS FALSE
                            ORDER BY created_at DESC LIMIT 25
                            """
                        ).fetchall()
                    return self._json(200, {
                        "totals": totals,
                        "outreach": outreach,
                        "by_uf": by_uf,
                        "by_source": by_source,
                        "by_segment": by_seg,
                        "recent_leads": recent,
                    })
                if method == "POST" and path == "/api/tax/v1/admin/prospecting/leads":
                    if not fl.is_enabled("TAX_PROSPECTING"):
                        return self._json(403, {"error": "TAX_PROSPECTING_DISABLED"})
                    data = self._parse_json(body)
                    lead = qualify_and_store_lead(
                        source_channel=str(data["source_channel"]),
                        source_ref=str(data["source_ref"]),
                        uf=str(data["uf"]),
                        entity_name=str(data["entity_name"]),
                        entity_kind=str(data["entity_kind"]),
                        segment=str(data["segment"]),
                        estimated_cnpjs=int(data.get("estimated_cnpjs", 1)),
                        opt_out=bool(data.get("opt_out", False)),
                        contact_hint=str(data.get("contact_hint") or ""),
                        is_test=bool(data.get("is_test_isolation")),
                    )
                    return self._json(201, {"lead": lead})
                if method == "POST" and path == "/api/tax/v1/admin/prospecting/outreach-drafts":
                    if not fl.is_enabled("TAX_PROSPECTING"):
                        return self._json(403, {"error": "TAX_PROSPECTING_DISABLED"})
                    data = self._parse_json(body)
                    draft = build_outreach_draft(
                        lead_id=str(data["lead_id"]),
                        tax_prospecting_enabled=fl.is_enabled("TAX_PROSPECTING"),
                        tax_outreach_enabled=fl.is_enabled("TAX_OUTREACH"),
                        tax_sales_enabled=fl.is_enabled("TAX_SALES"),
                        custom_body_override=data.get("custom_body_override"),
                        is_test=bool(data.get("is_test_isolation")),
                    )
                    return self._json(201, {"draft": draft})

                if method == "GET" and path == "/api/tax/v1/admin/whatsapp/config":
                    return self._json(200, self._admin_wa_config_payload())

                if method == "POST" and path == "/api/tax/v1/admin/whatsapp/config":
                    data = self._parse_json(body)
                    env_file = _wa_env_path()
                    cur = {} if data.get("clear_secrets") else _read_env_kv(env_file)

                    def _clean_val(raw: Any, max_len: int = 512) -> str:
                        s = str(raw or "").strip()
                        if any(c in s for c in ("\r", "\n", "\x00")):
                            raise ValueError("INVALID_CONTROL_CHARS")
                        if len(s) > max_len:
                            raise ValueError("VALUE_TOO_LONG")
                        return s

                    if _clean_val(data.get("access_token"), 1024):
                        cur["WHATSAPP_ACCESS_TOKEN"] = _clean_val(data.get("access_token"), 1024)
                    if _clean_val(data.get("app_secret"), 256):
                        cur["WHATSAPP_APP_SECRET"] = _clean_val(data.get("app_secret"), 256)
                    if _clean_val(data.get("verify_token"), 256):
                        cur["WHATSAPP_VERIFY_TOKEN"] = _clean_val(data.get("verify_token"), 256)

                    if "phone_number_id" in data:
                        pid = _clean_val(data.get("phone_number_id"), 40)
                        if pid and not re.fullmatch(r"[0-9]{5,32}", pid):
                            raise ValueError("INVALID_PHONE_NUMBER_ID")
                        if pid:
                            cur["WHATSAPP_PHONE_NUMBER_ID"] = pid
                        else:
                            cur.pop("WHATSAPP_PHONE_NUMBER_ID", None)

                    if "waba_id" in data:
                        waba = _clean_val(data.get("waba_id"), 40)
                        if waba and not re.fullmatch(r"[0-9]{5,32}", waba):
                            raise ValueError("INVALID_WABA_ID")
                        if waba:
                            cur["WHATSAPP_WABA_ID"] = waba
                        else:
                            cur.pop("WHATSAPP_WABA_ID", None)

                    if "template_name" in data:
                        tname = _clean_val(data.get("template_name"), 128)
                        if tname and not re.fullmatch(r"[A-Za-z0-9_.-]{1,128}", tname):
                            raise ValueError("INVALID_TEMPLATE_NAME")
                        if tname:
                            cur["WHATSAPP_TEMPLATE_NAME"] = tname
                        else:
                            cur.pop("WHATSAPP_TEMPLATE_NAME", None)

                    if "template_lang" in data:
                        tlang = _clean_val(data.get("template_lang"), 24) or "pt_BR"
                        if not re.fullmatch(r"[A-Za-z]{2,3}(?:_[A-Za-z]{2,4})?", tlang):
                            raise ValueError("INVALID_TEMPLATE_LANG")
                        cur["WHATSAPP_TEMPLATE_LANG"] = tlang

                    if "auto_prospecting" in data:
                        cur["WHATSAPP_AUTO_PROSPECTING"] = "true" if bool(data.get("auto_prospecting")) else "false"

                    if "daily_cap" in data:
                        try:
                            cap = int(data.get("daily_cap"))
                        except (TypeError, ValueError) as exc:
                            raise ValueError("INVALID_DAILY_CAP") from exc
                        if not (1 <= cap <= 200):
                            raise ValueError("DAILY_CAP_OUT_OF_RANGE_1_200")
                        cur["WHATSAPP_DAILY_CAP"] = str(cap)

                    _write_env_kv_atomic(env_file, cur)
                    with system_tx() as conn:
                        conn.execute(
                            """
                            INSERT INTO gaia_tax.audit_log(actor_subject, action, target_type, target_id, details_json)
                            VALUES (%s, 'tax.admin.whatsapp_config_updated', 'whatsapp_meta', 'config', %s::jsonb)
                            """,
                            (
                                auth["subject"],
                                json.dumps({
                                    "has_access_token": bool(cur.get("WHATSAPP_ACCESS_TOKEN")),
                                    "has_verify_token": bool(cur.get("WHATSAPP_VERIFY_TOKEN")),
                                    "has_app_secret": bool(cur.get("WHATSAPP_APP_SECRET")),
                                    "phone_number_id": cur.get("WHATSAPP_PHONE_NUMBER_ID", ""),
                                    "auto_prospecting": cur.get("WHATSAPP_AUTO_PROSPECTING", "false"),
                                }),
                            ),
                        )
                    return self._json(200, self._admin_wa_config_payload())

                if method == "POST" and path == "/api/tax/v1/admin/whatsapp/test":
                    env = _read_env_kv(_wa_env_path())
                    tok = env.get("WHATSAPP_ACCESS_TOKEN", "").strip()
                    pid = env.get("WHATSAPP_PHONE_NUMBER_ID", "").strip()
                    waba_id = env.get("WHATSAPP_WABA_ID", "").strip()
                    tmpl = env.get("WHATSAPP_TEMPLATE_NAME", "").strip()
                    if not tok or not pid:
                        return self._json(400, {"error": "MISSING_WHATSAPP_CREDENTIALS"})
                    req = urllib.request.Request(
                        f"https://graph.facebook.com/v21.0/{urllib.parse.quote(pid, safe='')}?fields=display_phone_number,verified_name,quality_rating,status,code_verification_status,account_mode",
                        headers={"Authorization": f"Bearer {tok}", "Accept": "application/json"},
                        method="GET",
                    )
                    try:
                        with urllib.request.urlopen(req, timeout=10.0) as resp:
                            meta_info = json.load(resp)
                        tpl_info: dict[str, Any] = {"name": tmpl, "status": "NOT_CONFIGURED"}
                        if waba_id and tmpl:
                            tst, trej, tid = _check_meta_template_status(tok, waba_id, tmpl)
                            tpl_info = {"name": tmpl, "id": tid, "status": tst, "rejected_reason": trej}
                        return self._json(200, {"ok": True, "meta": meta_info, "template": tpl_info, "bridge_health": self._wa_bridge_health()})
                    except urllib.error.HTTPError as he:
                        err_body = he.read(1024).decode("utf-8", errors="replace").replace(tok, "[REDACTED]")
                        return self._json(502, {"ok": False, "error": f"META_HTTP_{he.code}:{sanitize_log_text(err_body)[:200]}"})
                    except Exception as exc:
                        err_txt = str(exc).replace(tok, "[REDACTED]")
                        return self._json(502, {"ok": False, "error": sanitize_log_text(err_txt)[:200]})

                if method == "POST" and path == "/api/tax/v1/admin/whatsapp/dispatch":
                    data = self._parse_json(body)
                    mode = str(data.get("mode") or "batch").strip().lower()
                    if mode == "single_test":
                        res = send_whatsapp_template_single(str(data.get("test_phone") or ""))
                    elif mode == "batch":
                        try:
                            limit = int(data.get("limit") or 5)
                        except (TypeError, ValueError) as exc:
                            raise ValueError("DISPATCH_LIMIT_OUT_OF_RANGE_1_20") from exc
                        if not (1 <= limit <= 20):
                            raise ValueError("DISPATCH_LIMIT_OUT_OF_RANGE_1_20")
                        res = run_whatsapp_automation(max_batch=limit, ignore_auto_flag=True, max_elapsed_sec=16.0)
                    else:
                        raise ValueError("INVALID_DISPATCH_MODE")
                    is_test_row = bool(data.get("is_test_isolation"))
                    with system_tx() as conn:
                        conn.execute(
                            """
                            INSERT INTO gaia_tax.audit_log(actor_subject, action, target_type, target_id, details_json, is_test_isolation)
                            VALUES (%s, 'tax.admin.whatsapp_manual_dispatch', 'whatsapp_meta', %s, %s::jsonb, %s)
                            """,
                            (
                                auth["subject"],
                                mode,
                                json.dumps({
                                    "mode": mode,
                                    "ok": res.get("ok"),
                                    "sent": res.get("sent"),
                                    "failed": res.get("failed"),
                                    "template_status": res.get("template_status"),
                                }),
                                is_test_row,
                            ),
                        )
                    top_ok = bool(res["ok"]) if "ok" in res else bool(res.get("sent", 0) > 0 or res.get("waiting_approval") is True or res.get("failed", 0) == 0)
                    return self._json(200, {
                        "ok": top_ok,
                        "mode": mode,
                        "dispatch": res,
                        "config": self._admin_wa_config_payload(),
                    })

            # --- ORG-SCOPED WORKSPACE & BILLING ROUTES ---
            m_org = re.match(r"^/api/tax/v1/orgs/([a-f0-9-]{36})(/.*)?$", path)
            if not m_org:
                return self._json(404, {"error": "NOT_FOUND"})
            org_id = m_org.group(1).lower()
            subpath = m_org.group(2) or ""

            # First verify membership with read access so pilot flag can also be checked cleanly
            ctx = self._require_org_role(org_id, auth["subject"], "leitor")
            org_pilot = bool(ctx["org"]["pilot_enabled"])
            if not fl.is_enabled("TAX_WORKSPACE", org_id=org_id, org_pilot=org_pilot):
                return self._json(403, {"error": "TAX_WORKSPACE_DISABLED"})

            if method == "GET" and subpath == "/usage":
                return self._json(200, self.quota.usage_summary(org_id=org_id))

            if method == "GET" and subpath == "/orders":
                with org_tx(org_id, read_only=True) as conn:
                    orders = conn.execute(
                        """
                        SELECT id, sku, version_no, amount_cents, currency, environment,
                               external_reference, provider_id, checkout_url, status,
                               subscription_status, current_cycle_key, paid_until, cancel_protocol, created_at
                        FROM gaia_tax.order_map
                        ORDER BY created_at DESC LIMIT 50
                        """
                    ).fetchall()
                    ents = conn.execute(
                        """
                        SELECT id, order_id, sku, cycle_key, limits_json, status, valid_from, valid_until
                        FROM gaia_tax.entitlements
                        ORDER BY valid_until DESC LIMIT 20
                        """
                    ).fetchall()
                return self._json(200, {"orders": orders, "entitlements": ents})

            if method == "GET" and subpath == "/runs":
                with org_tx(org_id, read_only=True) as conn:
                    rows = conn.execute(
                        """
                        SELECT id, company_id, document_id, revision_no, parent_run_id, mode, state,
                               totals_json, is_simulated, is_partial, coverage_ok, coverage_total,
                               error_summary, created_at
                        FROM gaia_tax.runs
                        ORDER BY created_at DESC LIMIT 50
                        """
                    ).fetchall()
                return self._json(200, {"runs": rows})

            if method == "GET" and subpath == "/companies":
                with org_tx(org_id, read_only=True) as conn:
                    rows = conn.execute("SELECT * FROM gaia_tax.companies ORDER BY created_at DESC").fetchall()
                return self._json(200, {"companies": rows})

            if method == "POST" and subpath == "/companies":
                self._require_org_role(org_id, auth["subject"], "gestor")
                data = self._parse_json(body)
                self.quota.check_company_quota(org_id=org_id)
                cnpj_hash, cnpj_masked, _ = validate_cnpj(str(data["cnpj"]))
                is_test = bool(data.get("is_test_isolation"))
                comp_id = str(uuid.uuid4())
                with org_tx(org_id) as conn:
                    comp = conn.execute(
                        """
                        INSERT INTO gaia_tax.companies
                            (id, org_id, cnpj_hash, cnpj_masked, legal_name, default_regime, uf, municipio_ibge, responsible_subject, is_test_isolation)
                        VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                        RETURNING *
                        """,
                        (
                            comp_id, org_id, cnpj_hash, cnpj_masked, str(data["legal_name"]).strip(),
                            str(data.get("default_regime") or "regime_regular"), str(data["uf"]).upper(),
                            str(data["municipio_ibge"]), auth["subject"], is_test,
                        ),
                    ).fetchone()
                return self._json(201, {"company": dict(comp)})

            if method == "GET" and subpath == "/memberships":
                with org_tx(org_id, read_only=True) as conn:
                    rows = conn.execute(
                        """
                        SELECT id, org_id, subject_ref, role, status, version, created_at, updated_at
                        FROM gaia_tax.memberships
                        ORDER BY created_at ASC
                        """
                    ).fetchall()
                return self._json(200, {"memberships": rows})

            if method == "POST" and subpath == "/memberships":
                self._require_org_role(org_id, auth["subject"], "owner")
                data = self._parse_json(body)
                subj = str(data["subject_ref"]).lower()
                if not is_uuid(subj):
                    raise ValueError("INVALID_SUBJECT_UUID")
                role = str(data["role"])
                status = str(data.get("status") or "active")
                is_test = bool(data.get("is_test_isolation"))
                with org_tx(org_id) as conn:
                    if status == "active":
                        existing_mem = conn.execute(
                            "SELECT status FROM gaia_tax.memberships WHERE org_id = %s AND subject_ref = %s",
                            (org_id, subj),
                        ).fetchone()
                        if not existing_mem or existing_mem["status"] != "active":
                            ent = conn.execute(
                                """
                                SELECT limits_json FROM gaia_tax.entitlements
                                WHERE org_id = %s AND status = 'active' AND valid_until > now()
                                ORDER BY valid_until DESC LIMIT 1
                                """,
                                (org_id,),
                            ).fetchone()
                            if ent:
                                max_users = int((ent["limits_json"] or {}).get("usuarios", 1))
                                active_cnt = int(
                                    conn.execute(
                                        "SELECT count(*) AS cnt FROM gaia_tax.memberships WHERE org_id = %s AND status = 'active'",
                                        (org_id,),
                                    ).fetchone()["cnt"]
                                )
                                if active_cnt >= max_users:
                                    raise QuotaExceededError(f"USER_SEATS_QUOTA_EXCEEDED:{active_cnt}>={max_users}")
                    row = conn.execute(
                        """
                        INSERT INTO gaia_tax.memberships(org_id, subject_ref, role, status, is_test_isolation)
                        VALUES (%s, %s, %s, %s, %s)
                        ON CONFLICT (org_id, subject_ref) DO UPDATE
                           SET role = EXCLUDED.role,
                               status = EXCLUDED.status,
                               version = gaia_tax.memberships.version + 1,
                               updated_at = now()
                        RETURNING *
                        """,
                        (org_id, subj, role, status, is_test),
                    ).fetchone()
                return self._json(200, {"membership": dict(row)})

            if method == "POST" and subpath == "/offers":
                if not fl.is_enabled("TAX_SALES"):
                    return self._json(403, {"error": "TAX_SALES_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "financeiro")
                data = self._parse_json(body)
                hdr = {k.lower(): v for k, v in headers.items()}
                idem = str(data.get("idem_key") or hdr.get("idempotency-key") or "")
                if not idem:
                    raise ValueError("IDEMPOTENCY_KEY_REQUIRED")
                offer = self.prices.create_offer(
                    org_id=org_id,
                    sku=str(data["sku"]),
                    idem_key=idem,
                    terms_hash=str(data["terms_hash"]),
                    is_test=bool(data.get("is_test_isolation")),
                )
                return self._json(201, {"offer": offer})

            if method == "POST" and subpath == "/orders":
                if not fl.is_enabled("TAX_SALES"):
                    return self._json(403, {"error": "TAX_SALES_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "financeiro")
                data = self._parse_json(body)
                hdr = {k.lower(): v for k, v in headers.items()}
                idem = str(data.get("idem_key") or hdr.get("idempotency-key") or "")
                if not idem:
                    raise ValueError("IDEMPOTENCY_KEY_REQUIRED")
                payer_email = str(data.get("payer_email") or auth.get("email") or "").strip().lower()
                if payer_email and not re.fullmatch(r"[^@\s]{1,64}@[^@\s]{3,190}\.[^@\s]{2,24}", payer_email):
                    raise ValueError("INVALID_PAYER_EMAIL")
                order = self.prices.create_order_from_offer(
                    org_id=org_id,
                    offer_id=str(data["offer_id"]),
                    terms_version=str(data["terms_version"]),
                    terms_hash=str(data["terms_hash"]),
                    terms_accepted=bool(data.get("terms_accepted")),
                    idem_key=idem,
                    adapter=self.mp,
                    environment=str(data.get("environment") or ("live" if fl.is_enabled("TAX_SALES") else "test")),
                    payer_email=payer_email,
                    is_test=bool(data.get("is_test_isolation")),
                )
                return self._json(201, {"order": order})

            m_sync = re.fullmatch(r"/orders/([a-f0-9-]{36})/sync", subpath)
            if method == "POST" and m_sync:
                order_id = m_sync.group(1)
                with org_tx(org_id, read_only=True) as conn:
                    ord_row = conn.execute("SELECT * FROM gaia_tax.order_map WHERE id = %s AND org_id = %s", (order_id, org_id)).fetchone()
                if not ord_row:
                    raise ValueError("ORDER_NOT_FOUND")
                if ord_row["status"] == "active":
                    return self._json(200, {"synced": True, "already_active": True, "order": dict(ord_row), "usage": self.quota.usage_summary(org_id=org_id)})
                env_name = str(ord_row["environment"])
                snap = self.mp.fetch_resource_snapshot(
                    environment=env_name,
                    topic="subscription_preapproval",
                    resource_id=str(ord_row.get("provider_id") or ""),
                    external_reference=str(ord_row["external_reference"]),
                )
                if not snap:
                    return self._json(200, {"synced": False, "status": ord_row["status"], "message": "Pagamento ainda aguardando confirmação no Mercado Pago."})
                cycle_key = datetime.now(timezone.utc).strftime("%Y-%m")
                ev_id = f"manual-sync:{order_id}:{cycle_key}:{snap.get('event_type', 'update')}"
                with system_tx() as conn:
                    ex = conn.execute(
                        "SELECT id, state FROM gaia_tax.inbox WHERE environment=%s AND provider='mercadopago' AND event_id=%s",
                        (env_name, ev_id),
                    ).fetchone()
                    if not ex:
                        ex = conn.execute(
                            """
                            INSERT INTO gaia_tax.inbox
                                (environment, provider, event_id, topic, resource_id, signature_valid, state, is_test_isolation)
                            VALUES
                                (%s, 'mercadopago', %s, 'manual_sync', %s, true, 'pending', %s)
                            RETURNING id, state
                            """,
                            (env_name, ev_id, str(ord_row.get("provider_id") or ord_row["external_reference"]), bool(ord_row.get("is_test_isolation"))),
                        ).fetchone()
                if ex["state"] != "done":
                    self.reconciler.reconcile_snapshot(
                        inbox_id=str(ex["id"]),
                        environment=env_name,
                        snapshot=snap,
                        expected_collector=self.mp.expected_collector_id(),
                        expected_app_id=self.mp.expected_application_id(),
                        is_test=bool(ord_row.get("is_test_isolation")),
                    )
                with org_tx(org_id, read_only=True) as conn:
                    fresh_ord = conn.execute("SELECT * FROM gaia_tax.order_map WHERE id = %s", (order_id,)).fetchone()
                return self._json(200, {"synced": True, "order": dict(fresh_ord), "usage": self.quota.usage_summary(org_id=org_id)})

            m_canc = re.fullmatch(r"/orders/([a-f0-9-]{36})/cancel", subpath)
            if method == "POST" and m_canc:
                self._require_org_role(org_id, auth["subject"], "financeiro")
                data = self._parse_json(body)
                res = self.reconciler.cancel_subscription(
                    org_id=org_id,
                    order_id=m_canc.group(1),
                    actor_subject=auth["subject"],
                    adapter=self.mp,
                    is_test=bool(data.get("is_test_isolation")),
                )
                return self._json(200, {"order": res})

            if method == "GET" and subpath == "/catalog/legal-basis":
                dt = str((qs.get("date") or ["2026-10-20"])[0])
                q_txt = str((qs.get("q") or [""])[0])
                cst = str((qs.get("cst") or [""])[0])
                cc = str((qs.get("cclasstrib") or [""])[0])
                items = self.rtc.fetch_legal_foundations(date_str=dt, query=q_txt, cst=cst, cclasstrib=cc)
                return self._json(200, {"date": dt, "count": len(items), "items": items})

            if method == "GET" and subpath == "/catalog/classifications":
                dt = str((qs.get("date") or ["2026-10-20"])[0])
                q_txt = str((qs.get("q") or [""])[0])
                items = self.rtc.fetch_classifications(date_str=dt, query=q_txt)
                return self._json(200, {"date": dt, "count": len(items), "items": items})

            if method == "GET" and subpath == "/catalog/ncm":
                dt = str((qs.get("date") or ["2026-10-20"])[0])
                ncm = str((qs.get("ncm") or [""])[0])
                res = self.rtc.fetch_ncm(ncm, date_str=dt)
                return self._json(200, res)

            if method == "POST" and subpath == "/simulate":
                if not fl.is_enabled("TAX_REGULAR", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_REGULAR_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                data = self._parse_json(body)
                hdr = {k.lower(): v for k, v in headers.items()}
                idem = str(data.get("usage_idem_key") or hdr.get("idempotency-key") or uuid.uuid4())
                run = execute_manual_run(
                    org_id=org_id,
                    company_id=str(data["company_id"]),
                    actor_subject=auth["subject"],
                    operation=dict(data["operation"]),
                    mode=str(data.get("mode") or "observabilidade"),
                    usage_idem_key=idem,
                    adapter=self.rtc,
                    quota_mgr=self.quota,
                    is_test=bool(data.get("is_test_isolation")),
                )
                return self._json(200, {"run": run})

            if method == "GET" and subpath == "/simples/atividades":
                if not fl.is_enabled("TAX_SIMPLES", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_SIMPLES_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                codigo = str((qs.get("codigo") or [""])[0]).strip()
                dt = str((qs.get("data") or [""])[0]).strip() or None
                if codigo:
                    res = self.simples.get_atividade(codigo, data=dt)
                else:
                    res = self.simples.list_atividades(
                        data=dt,
                        anexo=str((qs.get("anexo") or [""])[0]).strip() or None,
                        tp_doc=str((qs.get("tpDoc") or [""])[0]).strip() or None,
                        c_class_trib=str((qs.get("cClassTrib") or [""])[0]).strip() or None,
                    )
                return self._json(int(res.get("http_status") or 200), res.get("data") or {})

            if method == "GET" and subpath == "/simples/erros":
                if not fl.is_enabled("TAX_SIMPLES", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_SIMPLES_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                codigo = str((qs.get("codigo") or [""])[0]).strip()
                if not codigo:
                    return self._json(400, {"error": "CODIGO_REQUIRED"})
                res = self.simples.get_erro(codigo)
                return self._json(int(res.get("http_status") or 200), res.get("data") or {})

            if method == "POST" and subpath in ("/simples/simulate", "/simples/simulate-nao-assistido"):
                if not fl.is_enabled("TAX_SIMPLES", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_SIMPLES_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                self._require_active_tax_entitlement(org_id, auth)
                data = self._parse_json(body)
                op = dict(data["operation"]) if isinstance(data.get("operation"), dict) else data
                nao_ass = (subpath == "/simples/simulate-nao-assistido") or bool(data.get("nao_assistido"))
                res = self.simples.calculate(op, nao_assistido=nao_ass)
                return self._json(int(res.get("http_status") or 200), {
                    "engine": "rtc-simples-nacional",
                    "nao_assistido": nao_ass,
                    "result": res.get("data"),
                })

            if method == "POST" and subpath == "/danfse/pdf":
                if not fl.is_enabled("TAX_DANFSE", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_DANFSE_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                self._require_active_tax_entitlement(org_id, auth)
                hdr = {str(k).lower(): str(v) for k, v in (headers or {}).items()}
                ct = hdr.get("content-type", "").lower()
                stc_val = None
                canhoto_val = str((qs.get("canhoto") or ["true"])[0]).strip().lower() != "false"
                if (qs.get("stc") or [""])[0].strip():
                    stc_val = int((qs.get("stc") or ["0"])[0].strip())
                if "application/json" in ct:
                    data = self._parse_json(body)
                    raw_xml = base64.b64decode(str(data.get("xml_b64") or ""), validate=True)
                    if data.get("stc") is not None:
                        stc_val = int(data["stc"])
                    if data.get("canhoto") is not None:
                        canhoto_val = bool(data["canhoto"])
                else:
                    raw_xml = body
                res = self.danfse.generate_pdf(raw_xml, stc=stc_val, canhoto=canhoto_val)
                if not res.get("ok"):
                    return self._json(int(res.get("http_status") or 400), {"error": "DANFSE_GENERATION_FAILED", "detail": res.get("error")})
                _trb = _tax_sec_bridge()
                if _trb:
                    try:
                        _trb.audit_event("gaia-tax", str(auth.get("subject") or ""), str(org_id), "danfse_pdf", {"sha256": str(res["sha256"])}, log_path=TAX_AUDIT_LOG_PATH)
                    except Exception:
                        pass
                return 200, {
                    "Content-Type": "application/pdf",
                    "Content-Disposition": 'inline; filename="danfse.pdf"',
                    "Cache-Control": "no-store",
                    "X-GAIA-DANFSE-SHA256": str(res["sha256"]),
                }, bytes(res["pdf_bytes"])

            if method == "POST" and subpath == "/xml-batches":
                if not fl.is_enabled("TAX_XML", org_id=org_id, org_pilot=org_pilot):
                    return self._json(403, {"error": "TAX_XML_DISABLED"})
                self._require_org_role(org_id, auth["subject"], "analista")
                if len(body) > MAX_XML_BATCH_BODY_BYTES:
                    return self._json(413, {"error": "BATCH_PAYLOAD_TOO_LARGE"})
                data = json.loads(body.decode("utf-8"))
                files = data.get("files") or []
                if not isinstance(files, list) or not files or len(files) > MAX_BATCH_FILES:
                    return self._json(400, {"error": f"INVALID_FILES_COUNT_MAX_{MAX_BATCH_FILES}"})
                company_id = str(data["company_id"])
                mode = str(data.get("mode") or "observabilidade")
                is_test = bool(data.get("is_test_isolation"))

                # Validacao segura + deduplicacao por SHA-256 antes de reservar cota
                batch_id = str(uuid.uuid4())
                accepted: list[dict[str, Any]] = []
                rejected: list[dict[str, Any]] = []
                for f in files:
                    fname = str(f.get("filename") or "nota.xml")
                    raw_b = base64.b64decode(f.get("content_b64") or "", validate=True)
                    if len(raw_b) > MAX_XML_BYTES:
                        rejected.append({"filename": fname, "reason": "XML_EXCEEDS_5MIB"})
                        continue
                    try:
                        parsed_xml = validate_and_parse_nfe55(raw_b, filename=fname)
                    except XmlSecurityRejection as xerr:
                        rejected.append({"filename": fname, "reason": str(xerr)})
                        continue
                    accepted.append({"filename": fname, "raw": raw_b, "parsed": parsed_xml})

                created_runs: list[str] = []
                with org_tx(org_id) as conn:
                    conn.execute(
                        """
                        INSERT INTO gaia_tax.batches(id, org_id, company_id, status, total_files, unique_files, rejected_files, created_by, is_test_isolation)
                        VALUES (%s, %s, %s, 'queued', %s, %s, %s, %s, %s)
                        """,
                        (batch_id, org_id, company_id, len(files), len(accepted), len(rejected), auth["subject"], is_test),
                    )
                    for item in accepted:
                        p = item["parsed"]
                        existing_doc = conn.execute(
                            """
                            SELECT id FROM gaia_tax.documents
                            WHERE org_id = %s AND company_id = %s AND file_sha256 = %s AND norm_version = %s
                            """,
                            (org_id, company_id, p["file_sha256"], p["norm_version"]),
                        ).fetchone()
                        if existing_doc:
                            continue
                        rel = store_private_xml(org_id, item["raw"], storage_root=self.storage_root)
                        doc_id = str(uuid.uuid4())
                        conn.execute(
                            """
                            INSERT INTO gaia_tax.documents
                                (id, org_id, company_id, batch_id, doc_key_masked, file_sha256, norm_version,
                                 storage_relpath, byte_size, doc_type, state, expires_at, is_test_isolation)
                            VALUES (%s, %s, %s, %s, %s, %s, %s, %s, %s, 'nfe55', 'validated', %s, %s)
                            """,
                            (
                                doc_id, org_id, company_id, batch_id, p["doc_key_masked"], p["file_sha256"],
                                p["norm_version"], rel, p["byte_size"], quarantine_expiry(30), is_test,
                            ),
                        )
                        idem_key = f"xml:{p['file_sha256']}:{p['norm_version']}"
                        created_runs.append(json.dumps({"doc_id": doc_id, "sha": p["file_sha256"], "idem": idem_key}))

                run_ids: list[str] = []
                for meta_s in created_runs:
                    meta = json.loads(meta_s)
                    rsv = self.quota.reserve(
                        org_id=org_id, usage_kind="xml", units=1, usage_idem_key=meta["idem"], is_test=is_test
                    )
                    eng_commit, db_sha = _load_manifest_meta()
                    rid = str(uuid.uuid4())
                    with org_tx(org_id) as conn:
                        conn.execute(
                            """
                            INSERT INTO gaia_tax.runs
                                (id, org_id, company_id, batch_id, document_id, revision_no, mode, state,
                                 input_sha256, norm_version, engine_commit, engine_db_sha256,
                                 created_by, entitlement_id, usage_idem_key, is_test_isolation)
                            VALUES (%s, %s, %s, %s, %s, 1, %s, 'queued', %s, %s, %s, %s, %s, %s, %s, %s)
                            """,
                            (
                                rid, org_id, company_id, batch_id, meta["doc_id"], mode, meta["sha"],
                                NORM_VERSION, eng_commit, db_sha, auth["subject"], rsv["entitlement_id"], meta["idem"], is_test,
                            ),
                        )
                    run_ids.append(rid)

                if data.get("process_sync"):
                    for rid in run_ids:
                        process_queued_xml_run(
                            org_id=org_id, run_id=rid, adapter=self.rtc, quota_mgr=self.quota, storage_root=self.storage_root
                        )
                return self._json(202 if not data.get("process_sync") else 200, {
                    "batch_id": batch_id, "run_ids": run_ids, "rejected": rejected, "accepted_count": len(accepted),
                })

            m_run = re.fullmatch(r"/runs/([a-f0-9-]{36})(?:/(reviews|reports|recalculate))?", subpath)
            if m_run:
                run_id = m_run.group(1)
                action = m_run.group(2)
                if method == "GET" and action is None:
                    with org_tx(org_id, read_only=True) as conn:
                        run = conn.execute("SELECT * FROM gaia_tax.runs WHERE id = %s", (run_id,)).fetchone()
                        if not run:
                            return self._json(404, {"error": "RUN_NOT_FOUND"})
                        items = conn.execute("SELECT * FROM gaia_tax.run_items WHERE run_id = %s ORDER BY n_obj", (run_id,)).fetchall()
                        findings = conn.execute("SELECT * FROM gaia_tax.findings WHERE run_id = %s ORDER BY n_obj, tax_field", (run_id,)).fetchall()
                        reviews = conn.execute("SELECT * FROM gaia_tax.reviews WHERE run_id = %s ORDER BY created_at DESC", (run_id,)).fetchall()
                    return self._json(200, {"run": run, "items": items, "findings": findings, "reviews": reviews})
                if method == "POST" and action == "recalculate":
                    if not fl.is_enabled("TAX_REGULAR", org_id=org_id, org_pilot=org_pilot):
                        return self._json(403, {"error": "TAX_REGULAR_DISABLED"})
                    self._require_org_role(org_id, auth["subject"], "analista")
                    data = self._parse_json(body)
                    hdr = {k.lower(): v for k, v in headers.items()}
                    idem = str(data.get("usage_idem_key") or hdr.get("idempotency-key") or f"recalc:{run_id}:{uuid.uuid4().hex[:8]}")
                    new_run = recalculate_run(
                        org_id=org_id,
                        parent_run_id=run_id,
                        actor_subject=auth["subject"],
                        usage_idem_key=idem,
                        operation_override=data.get("operation"),
                        mode_override=data.get("mode"),
                        adapter=self.rtc,
                        quota_mgr=self.quota,
                        storage_root=self.storage_root,
                        is_test=bool(data.get("is_test_isolation")),
                    )
                    return self._json(201, {"run": new_run})
                if method == "POST" and action == "reviews":
                    self._require_org_role(org_id, auth["subject"], "revisor")
                    data = self._parse_json(body)
                    with org_tx(org_id) as conn:
                        run = conn.execute("SELECT output_sha256 FROM gaia_tax.runs WHERE id = %s", (run_id,)).fetchone()
                        if not run or not run["output_sha256"]:
                            raise ValueError("RUN_OUTPUT_NOT_READY")
                        rev = conn.execute(
                            """
                            INSERT INTO gaia_tax.reviews
                                (org_id, run_id, run_output_sha256, reviewer_subject, decision, justification, is_test_isolation)
                            VALUES (%s, %s, %s, %s, %s, %s, %s)
                            RETURNING *
                            """,
                            (org_id, run_id, run["output_sha256"], auth["subject"], str(data["decision"]),
                             str(data["justification"]), bool(data.get("is_test_isolation"))),
                        ).fetchone()
                    return self._json(201, {"review": dict(rev)})
                if method == "POST" and action == "reports":
                    if not fl.is_enabled("TAX_EXPLAIN", org_id=org_id, org_pilot=org_pilot):
                        return self._json(403, {"error": "TAX_EXPLAIN_DISABLED"})
                    self._require_org_role(org_id, auth["subject"], "analista")
                    data = self._parse_json(body)
                    rep = generate_run_pdf_report(
                        org_id=org_id,
                        run_id=run_id,
                        author_subject=auth["subject"],
                        scope=str(data.get("scope") or "conferencia_completa"),
                        storage_root=self.storage_root,
                        is_test=bool(data.get("is_test_isolation")),
                    )
                    return self._json(201, {"report": rep})

            m_dl = re.fullmatch(r"/reports/([a-f0-9-]{36})/download", subpath)
            if method == "GET" and m_dl:
                rep, pdf_bytes = read_report_for_download(
                    org_id=org_id,
                    report_id=m_dl.group(1),
                    subject_ref=auth["subject"],
                    storage_root=self.storage_root,
                )
                return 200, {
                    "Content-Type": "application/pdf",
                    "Content-Disposition": f'attachment; filename="gaia-tax-{rep["id"]}.pdf"',
                    "X-Report-Sha256": rep["pdf_sha256"],
                    "Cache-Control": "no-store",
                }, pdf_bytes

            return self._json(404, {"error": "NOT_FOUND"})

        except AuthError as exc:
            return self._json(401, {"error": str(exc)})
        except WebhookAuthError as exc:
            return self._json(401, {"error": str(exc)})
        except ActivePlanRequiredError as exc:
            return self._json(402, {"error": "ACTIVE_SUBSCRIPTION_REQUIRED", "message": str(exc), "upgrade_url": "/tax/planos"})
        except PermissionError as exc:
            return self._json(403, {"error": str(exc)})
        except (IdempotencyConflictError, OfferExpiredError, PriceNotPublishedError, CollectorMismatchError) as exc:
            return self._json(409, {"error": str(exc)})
        except QuotaExceededError as exc:
            return self._json(429, {"error": str(exc)})
        except (ContractValidationError, XmlSecurityRejection, ProspectingPolicyViolation, ValueError) as exc:
            return self._json(400, {"error": str(exc)})
        except EngineUnavailableError as exc:
            return self._json(503, {"error": str(exc)})
        except Exception as exc:
            return self._json(500, {"error": "INTERNAL_ERROR", "detail": sanitize_log_text(exc)[:200]})

    def _parse_json(self, body: bytes) -> dict[str, Any]:
        if len(body) > MAX_JSON_BODY_BYTES:
            raise ValueError("JSON_TOO_LARGE")
        return json.loads(body.decode("utf-8") or "{}")

    def _json(self, status: int, obj: Any) -> tuple[int, dict[str, str], bytes]:
        payload = json.dumps(obj, default=str, ensure_ascii=False).encode("utf-8")
        return status, {"Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store"}, payload

    def _html(self, status: int, doc: str) -> tuple[int, dict[str, str], bytes]:
        return status, {
            "Content-Type": "text/html; charset=utf-8",
            "Cache-Control": "no-store",
            "Content-Security-Policy": (
                "default-src 'none'; style-src 'self' 'unsafe-inline'; script-src 'self'; "
                "connect-src 'self'; img-src 'self' data: blob:; media-src 'self' data: blob:; worker-src 'self' blob:; form-action 'self'; frame-ancestors 'none'; base-uri 'none'"
            ),
        }, doc.encode("utf-8")


def make_handler(app: TaxApplication):
    class TaxRequestHandler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"

        def _dispatch(self, method: str) -> None:
            clen = int(self.headers.get("Content-Length") or "0")
            if clen < 0 or clen > MAX_XML_BATCH_BODY_BYTES:
                self.send_response(413)
                self.end_headers()
                return
            body = self.rfile.read(clen) if clen > 0 else b""
            hdr_dict = {k: v for k, v in self.headers.items()}
            parsed_req = urllib.parse.urlparse(self.path)
            if method == "POST" and parsed_req.path.rstrip("/") == "/api/tax/v1/client/ai-chat/sse":
                try:
                    auth = app._verify_auth(hdr_dict, method)
                    data = app._parse_json(body)
                except Exception as exc:
                    st_code = 401 if isinstance(exc, AuthError) else 400
                    pkt = json.dumps({"error": str(exc)[:120]}).encode("utf-8")
                    self.send_response(st_code)
                    self.send_header("Content-Type", "application/json")
                    self.send_header("Content-Length", str(len(pkt)))
                    self.end_headers()
                    self.wfile.write(pkt)
                    return
                agent = str(data.get("agent") or "SUPPORT").strip().upper()
                if agent not in CLIENT_CHAT_AGENTS:
                    agent = "SUPPORT"
                agent_label, agent_role = CLIENT_CHAT_AGENTS[agent]
                msg = str(data.get("message") or "").strip()
                t0_sse = time.monotonic()
                is_en = bool(re.search(r"\b(hello|hi|pricing|plans?|website|english)\b", msg, re.I))
                self.send_response(200)
                self.send_header("Content-Type", "text/event-stream; charset=utf-8")
                self.send_header("Cache-Control", "no-store, no-cache")
                self.send_header("X-Accel-Buffering", "no")
                self.end_headers()
                def _tax_sse(ev_name, payload_obj):
                    self.wfile.write(f"event: {ev_name}\ndata: {json.dumps(payload_obj, ensure_ascii=False)}\n\n".encode("utf-8"))
                    self.wfile.flush()
                try:
                    rep, meta = app._stream_client_ai_chat(
                        subj=str(auth.get("subject") or ""),
                        agent=agent, agent_label=agent_label, agent_role=agent_role,
                        msg=msg, raw_hist=data.get("history"), is_en=is_en, t0=t0_sse,
                        on_chunk=lambda d, full, ttft, mdl: _tax_sse("delta", {"delta": d, "ttft_ms": ttft, "model": mdl}),
                    )
                    _tax_sse("done", {"ok": True, "reply": rep, "agent_label": agent_label, "model": meta.get("model"), "ttft_ms": meta.get("ttft_ms")})
                except Exception as exc:
                    try:
                        _tax_sse("error", {"error": str(exc)[:160]})
                    except Exception:
                        pass
                return
            status, out_hdrs, data = app.handle(method=method, raw_path=self.path, headers=hdr_dict, body=body)

            self.send_response(status)
            origin = self.headers.get("Origin")
            if origin in ALLOWED_ORIGINS:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Vary", "Origin")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.send_header("X-Frame-Options", "DENY")
            self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
            for k, v in out_hdrs.items():
                self.send_header(k, v)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            if method != "HEAD":
                self.wfile.write(data)

        def do_GET(self) -> None:
            self._dispatch("GET")

        def do_POST(self) -> None:
            self._dispatch("POST")

        def do_OPTIONS(self) -> None:
            origin = self.headers.get("Origin")
            self.send_response(204)
            if origin in ALLOWED_ORIGINS:
                self.send_header("Access-Control-Allow-Origin", origin)
                self.send_header("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
                self.send_header("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key, X-GAIA-CSRF, X-Requested-With")
            self.send_header("Content-Length", "0")
            self.end_headers()

        def log_message(self, format: str, *args: Any) -> None:
            msg = sanitize_log_text(format % args)
            print(f"[gaia-tax-api] {self.address_string()} {msg}", flush=True)

    return TaxRequestHandler


def main() -> None:
    bind = os.environ.get("GAIA_TAX_BIND", "127.0.0.1")
    port = int(os.environ.get("GAIA_TAX_PORT", "18082"))
    app = TaxApplication()
    class FastTaxServer(ThreadingHTTPServer):
        daemon_threads = True
        allow_reuse_address = True

    srv = FastTaxServer((bind, port), make_handler(app))

    def _stop(_sig: int, _frame: Any) -> None:
        threading.Thread(target=srv.shutdown, daemon=True).start()

    signal.signal(signal.SIGTERM, _stop)
    signal.signal(signal.SIGINT, _stop)
    print(f"[gaia-tax-api] listening on http://{bind}:{port}", flush=True)
    srv.serve_forever()


if __name__ == "__main__":
    main()
