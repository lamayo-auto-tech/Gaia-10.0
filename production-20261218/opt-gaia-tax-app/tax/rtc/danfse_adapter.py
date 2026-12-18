"""Contrato DanfseAdapter para o servico oficial Go DANFSe 1.0.0 em 127.0.0.1:18084."""
import hashlib
import json
import os
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from tax.domain.types import sanitize_log_text
from tax.rtc.adapter import ContractValidationError, EngineUnavailableError

DEFAULT_DANFSE_BASE_URL = os.environ.get("GAIA_TAX_DANFSE_URL", "http://127.0.0.1:18084")
MAX_DANFSE_XML_BYTES = 5 * 1024 * 1024
_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
_FORBIDDEN_XML_RE = re.compile(rb"<!\s*(?:DOCTYPE|ENTITY)\b", re.I)


class DanfseAdapter:
    """Adaptador tipado para comunicacao local com o Gerador DANFSe (NFS-e -> PDF)."""

    def __init__(self, base_url: str = DEFAULT_DANFSE_BASE_URL):
        self.base_url = base_url.rstrip("/")

    def health(self, timeout_s: float = 2.0) -> dict[str, Any]:
        req = urllib.request.Request(f"{self.base_url}/health/ready", headers={"Accept": "application/json"})
        try:
            with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
                data = json.loads(resp.read(4096).decode("utf-8"))
                return {"ok": resp.status == 200 and data.get("status") == "ok", "data": data}
        except Exception as exc:
            return {"ok": False, "error": sanitize_log_text(exc)}

    def generate_pdf(
        self,
        xml_bytes: bytes,
        *,
        stc: int | None = None,
        canhoto: bool = True,
        timeout_s: float = 15.0,
    ) -> dict[str, Any]:
        if not xml_bytes or not xml_bytes.strip():
            raise ContractValidationError("DANFSE_XML_EMPTY")
        if len(xml_bytes) > MAX_DANFSE_XML_BYTES:
            raise ContractValidationError("DANFSE_XML_EXCEEDS_5MIB")
        if _FORBIDDEN_XML_RE.search(xml_bytes):
            raise ContractValidationError("DANFSE_XML_DOCTYPE_ENTITY_FORBIDDEN")

        params: dict[str, str] = {"canhoto": "true" if canhoto else "false"}
        if stc is not None:
            if stc not in (0, 1, 2):
                raise ContractValidationError("DANFSE_INVALID_STC_EXPECTED_0_1_2")
            params["stc"] = str(stc)
        qs = urllib.parse.urlencode(params)
        req = urllib.request.Request(
            f"{self.base_url}/api/danfse?{qs}",
            data=xml_bytes,
            headers={"Content-Type": "application/xml", "Accept": "application/pdf"},
            method="POST",
        )
        try:
            with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
                pdf = resp.read(20 * 1024 * 1024)
                if not pdf.startswith(b"%PDF-"):
                    raise EngineUnavailableError("DANFSE_INVALID_PDF_RESPONSE")
                return {
                    "ok": True,
                    "http_status": resp.status,
                    "pdf_bytes": pdf,
                    "size_bytes": len(pdf),
                    "sha256": hashlib.sha256(pdf).hexdigest(),
                    "request_id": resp.headers.get("X-Request-ID") or "",
                }
        except urllib.error.HTTPError as exc:
            err_body = exc.read(16384).decode("utf-8", errors="replace")
            if 400 <= exc.code < 500:
                return {"ok": False, "http_status": exc.code, "error": err_body}
            raise EngineUnavailableError(f"DANFSE_ENGINE_HTTP_{exc.code}") from exc
        except ContractValidationError:
            raise
        except Exception as exc:
            raise EngineUnavailableError(f"DANFSE_ENGINE_UNAVAILABLE: {sanitize_log_text(exc)}") from exc
