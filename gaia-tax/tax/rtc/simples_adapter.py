"""Contrato SimplesAdapter para o motor RTC Simples Nacional 1.0.2 em 127.0.0.1:18083."""
import json
import os
import urllib.error
import urllib.parse
import urllib.request
from typing import Any

from tax.domain.types import sanitize_log_text
from tax.rtc.adapter import ContractValidationError, EngineUnavailableError

DEFAULT_SIMPLES_BASE_URL = os.environ.get("GAIA_TAX_SIMPLES_URL", "http://127.0.0.1:18083/api")
_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))


class SimplesAdapter:
    """Adaptador tipado para comunicacao offline com a Calculadora RTC Simples Nacional."""

    def __init__(self, base_url: str = DEFAULT_SIMPLES_BASE_URL):
        self.base_url = base_url.rstrip("/")

    def health_version(self, timeout_s: float = 3.0) -> dict[str, Any]:
        req = urllib.request.Request(f"{self.base_url}/versao/status", headers={"Accept": "application/json"})
        try:
            with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
                return {"ok": resp.status == 200, "data": json.loads(resp.read(16384).decode("utf-8"))}
        except Exception as exc:
            return {"ok": False, "error": sanitize_log_text(exc)}

    def _request_json(
        self,
        method: str,
        route: str,
        *,
        body: dict[str, Any] | None = None,
        timeout_s: float = 10.0,
    ) -> dict[str, Any]:
        encoded = json.dumps(body, ensure_ascii=False).encode("utf-8") if body is not None else None
        headers = {"Accept": "application/json"}
        if encoded is not None:
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(f"{self.base_url}{route}", data=encoded, headers=headers, method=method)
        try:
            with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
                raw = resp.read(2_097_152).decode("utf-8")
                return {
                    "http_status": resp.status,
                    "headers": {k.lower(): v for k, v in resp.headers.items()},
                    "data": json.loads(raw) if raw else {},
                }
        except urllib.error.HTTPError as exc:
            raw_err = exc.read(65536).decode("utf-8", errors="replace")
            try:
                parsed_err: Any = json.loads(raw_err)
            except Exception:
                parsed_err = {"raw": raw_err}
            if 400 <= exc.code < 500:
                return {"http_status": exc.code, "headers": {}, "data": parsed_err}
            raise EngineUnavailableError(f"SIMPLES_ENGINE_HTTP_{exc.code}") from exc
        except Exception as exc:
            raise EngineUnavailableError(f"SIMPLES_ENGINE_UNAVAILABLE: {sanitize_log_text(exc)}") from exc

    def calculate(self, operation: dict[str, Any], *, nao_assistido: bool = False, timeout_s: float = 10.0) -> dict[str, Any]:
        if not isinstance(operation, dict) or not operation.get("itens"):
            raise ContractValidationError("SIMPLES_OPERATION_ITENS_REQUIRED")
        route = "/calculadora/observabilidade/simples-nacional/nao-assistido" if nao_assistido else "/calculadora/observabilidade/simples-nacional"
        return self._request_json("POST", route, body=operation, timeout_s=timeout_s)

    def list_atividades(
        self,
        *,
        data: str | None = None,
        anexo: str | None = None,
        tp_doc: str | None = None,
        c_class_trib: str | None = None,
        timeout_s: float = 5.0,
    ) -> dict[str, Any]:
        params = {}
        if data:
            params["data"] = data
        if anexo:
            params["anexo"] = anexo
        if tp_doc:
            params["tpDoc"] = tp_doc
        if c_class_trib:
            params["cClassTrib"] = c_class_trib
        qs = f"?{urllib.parse.urlencode(params)}" if params else ""
        return self._request_json("GET", f"/calculadora/simples-nacional/atividades{qs}", timeout_s=timeout_s)

    def get_atividade(self, codigo: str, *, data: str | None = None, timeout_s: float = 5.0) -> dict[str, Any]:
        clean = urllib.parse.quote(str(codigo).strip(), safe="")
        qs = f"?{urllib.parse.urlencode({'data': data})}" if data else ""
        return self._request_json("GET", f"/calculadora/simples-nacional/atividades/{clean}{qs}", timeout_s=timeout_s)

    def get_erro(self, codigo: str, *, timeout_s: float = 5.0) -> dict[str, Any]:
        qs = urllib.parse.urlencode({"codigo": str(codigo).strip()})
        return self._request_json("GET", f"/calculadora/observabilidade/simples-nacional/erros?{qs}", timeout_s=timeout_s)
