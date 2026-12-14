"""Contrato RtcAdapter para o motor RTC Regime Regular 1.7.3 em 127.0.0.1:18081."""
import json
import os
import re
import time
import urllib.error
import urllib.request
from datetime import datetime
from decimal import Decimal
from typing import Any

from tax.domain.types import dec_str, normalize_code_str, parse_decimal_opt, sanitize_log_text

DEFAULT_RTC_BASE_URL = os.environ.get("GAIA_TAX_RTC_URL", "http://127.0.0.1:18081/api")
_LOCAL_OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}))
_CATALOG_CACHE: dict[str, tuple[float, Any]] = {}
_CATALOG_TTL_S = 600.0
DH_OFFSET_RE = re.compile(r"^[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(?:[+-][0-9]{2}:[0-9]{2}|Z)$")
KNOWN_ITEM_STATES = {
    "CALCULADO": "conferido",
    "CALCULO_SIMULADO": "simulado",
    "INCONSISTENCIA_ENTRADA": "entrada_invalida",
    "NAO_IMPLEMENTADO": "sem_suporte",
    "FALHA_TECNICA": "falha_tecnica",
}


class EngineUnavailableError(RuntimeError):
    """Indica indisponibilidade transitoria do processo Java local."""


class ContractValidationError(ValueError):
    """Entrada ou contrato invalido (nao repetir automaticamente)."""


def _json_default(obj: Any) -> Any:
    if isinstance(obj, Decimal):
        if obj == obj.to_integral_value() and abs(obj) < Decimal("1000000000000"):
            return int(obj)
        return float(obj)
    raise TypeError(f"Unsupported type: {type(obj)}")


class RtcAdapter:
    """Adaptador tipado para comunicacao offline com a Calculadora RTC Regime Regular."""

    def __init__(self, base_url: str = DEFAULT_RTC_BASE_URL):
        self.base_url = base_url.rstrip("/")

    def health_version(self, timeout_s: float = 3.0) -> dict[str, Any]:
        req = urllib.request.Request(f"{self.base_url}/versao/status", headers={"Accept": "application/json"})
        try:
            with urllib.request.urlopen(req, timeout=timeout_s) as resp:
                return {"ok": resp.status == 200, "data": json.load(resp)}
        except Exception as exc:
            return {"ok": False, "error": sanitize_log_text(exc)}

    def validate_operation_payload(self, operation: dict[str, Any]) -> dict[str, Any]:
        """Valida invariantes da revisao 1.7.3: dhFatoGerador com fuso, codigos string e aliquotasNominais."""
        if not isinstance(operation, dict):
            raise ContractValidationError("OPERATION_MUST_BE_DICT")
        dh = str(operation.get("dhFatoGerador") or "").strip()
        if not DH_OFFSET_RE.fullmatch(dh):
            raise ContractValidationError("DH_FATO_GERADOR_TIMEZONE_REQUIRED")
        dt_parsed = datetime.fromisoformat(dh.replace("Z", "+00:00"))
        year = dt_parsed.year

        itens = operation.get("itens")
        if not isinstance(itens, list) or not itens:
            raise ContractValidationError("ITENS_REQUIRED")
        if len(itens) > 500:
            raise ContractValidationError("MAX_500_ITENS_EXCEEDED")

        clean_itens: list[dict[str, Any]] = []
        seen_nums: set[int] = set()
        for raw_item in itens:
            if not isinstance(raw_item, dict):
                raise ContractValidationError("ITEM_MUST_BE_DICT")
            num = raw_item.get("numero")
            if type(num) is not int or num <= 0 or num in seen_nums:
                raise ContractValidationError("ITEM_NUMERO_UNIQUE_INT_REQUIRED")
            seen_nums.add(num)

            item: dict[str, Any] = {"numero": num}
            if raw_item.get("ncm") is not None:
                item["ncm"] = normalize_code_str(raw_item["ncm"], length=8, name="ncm")
            if raw_item.get("nbs") is not None:
                item["nbs"] = normalize_code_str(raw_item["nbs"], length=9, name="nbs")
            item["cst"] = normalize_code_str(raw_item.get("cst"), length=3, name="cst")
            item["cClassTrib"] = normalize_code_str(raw_item.get("cClassTrib"), length=6, name="cClassTrib")

            bc = parse_decimal_opt(raw_item.get("baseCalculo"))
            if bc is not None:
                if bc < 0:
                    raise ContractValidationError("NEGATIVE_BASE_CALCULO")
                item["baseCalculo"] = float(bc) if False else bc  # preserved below via raw JSON decimal
            for opt_num in ("quantidade",):
                v = parse_decimal_opt(raw_item.get(opt_num))
                if v is not None:
                    item[opt_num] = v
            if raw_item.get("unidade") is not None:
                item["unidade"] = str(raw_item["unidade"]).strip()
            if isinstance(raw_item.get("impostoSeletivo"), dict):
                item["impostoSeletivo"] = raw_item["impostoSeletivo"]

            has_nom = raw_item.get("aliquotasNominais") is not None
            if year < 2027 and has_nom:
                raise ContractValidationError("ALIQUOTAS_NOMINAIS_FORBIDDEN_BEFORE_2027")
            if year >= 2027 and not has_nom:
                raise ContractValidationError("ALIQUOTAS_NOMINAIS_REQUIRED_FROM_2027")
            if has_nom:
                nom_raw = raw_item["aliquotasNominais"]
                nom_clean: dict[str, Any] = {}
                for nk in ("cbs", "ibsEstadual", "ibsMunicipal"):
                    nv = parse_decimal_opt(nom_raw.get(nk)) if isinstance(nom_raw, dict) else None
                    if nv is None:
                        raise ContractValidationError(f"ALIQUOTA_NOMINAL_MISSING:{nk}")
                    nom_clean[nk] = nv
                if isinstance(nom_raw, dict) and nom_raw.get("impostoSeletivo") is not None:
                    nom_clean["impostoSeletivo"] = nom_raw["impostoSeletivo"]
                item["aliquotasNominais"] = nom_clean

            clean_itens.append(item)

        payload: dict[str, Any] = {
            "id": str(operation.get("id") or "").strip(),
            "versao": str(operation.get("versao") or "1.0.0"),
            "dhFatoGerador": dh,
            "municipio": int(operation["municipio"]),
            "uf": str(operation["uf"]).strip().upper(),
            "itens": clean_itens,
        }
        if operation.get("tpDoc") is not None:
            payload["tpDoc"] = int(operation["tpDoc"])
        return payload

    def _post_json(self, route: str, body: dict[str, Any], deadline_s: float) -> tuple[int, dict[str, str], dict[str, Any]]:
        encoded = json.dumps(body, default=_json_default, ensure_ascii=False).encode("utf-8")
        last_exc: Exception | None = None
        for attempt in range(2):
            try:
                req = urllib.request.Request(
                    f"{self.base_url}{route}",
                    data=encoded,
                    headers={"Content-Type": "application/json", "Accept": "application/json"},
                )
                with urllib.request.urlopen(req, timeout=max(1.0, deadline_s)) as resp:
                    hdrs = {k.lower(): v for k, v in resp.headers.items()}
                    return resp.status, hdrs, json.load(resp)
            except urllib.error.HTTPError as he:
                hdrs = {k.lower(): v for k, v in he.headers.items()}
                raw_err = he.read(65536).decode("utf-8", errors="replace")
                try:
                    parsed_err = json.loads(raw_err)
                except Exception:
                    parsed_err = {"raw": raw_err[:400]}
                if he.code >= 500 and attempt == 0:
                    last_exc = he
                    time.sleep(0.25)
                    continue
                return he.code, hdrs, parsed_err
            except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
                last_exc = exc
                if attempt == 0:
                    time.sleep(0.25)
                    continue
                raise EngineUnavailableError(f"RTC_UNREACHABLE: {sanitize_log_text(exc)}") from exc
        raise EngineUnavailableError(f"RTC_RETRY_EXHAUSTED: {sanitize_log_text(last_exc)}")

    def calculate(self, operation: dict[str, Any], mode: str = "observabilidade", deadline: float = 10.0) -> dict[str, Any]:
        """Executa calculo no perfil observabilidade (por item) ou integral (/regime-geral)."""
        if mode not in ("observabilidade", "integral"):
            raise ContractValidationError(f"INVALID_MODE:{mode}")
        validated = self.validate_operation_payload(operation)
        route = "/calculadora/observabilidade/regime-geral" if mode == "observabilidade" else "/calculadora/regime-geral"
        status, headers, raw = self._post_json(route, validated, deadline_s=deadline)
        if status >= 500:
            raise EngineUnavailableError(f"RTC_HTTP_{status}")
        expected_items = [int(i["numero"]) for i in validated["itens"]]
        return self.normalize({"http_status": status, "headers": headers, "body": raw}, expected_items)

    def normalize(self, result: dict[str, Any], expected_items: list[int]) -> dict[str, Any]:
        """Normaliza objetos retornados garantindo emparelhamento 1-para-1 e separando simulacao."""
        status = int(result.get("http_status") or 0)
        headers = {str(k).lower(): str(v) for k, v in (result.get("headers") or {}).items()}
        body = result.get("body") or {}
        warning_sim = headers.get("x-warning-dados-simulados")

        if status != 200:
            return {
                "http_status": status,
                "contract_ok": False,
                "is_simulated": bool(warning_sim),
                "is_partial": True,
                "warning_dados_simulados": warning_sim,
                "items": [],
                "missing_items": list(expected_items),
                "duplicate_items": [],
                "unknown_items": [],
                "totals_efetivos": {},
                "totals_simulados": {},
                "error_body": body,
            }

        objetos = body.get("objetos")
        if not isinstance(objetos, list):
            return {
                "http_status": 200,
                "contract_ok": False,
                "is_simulated": bool(warning_sim),
                "is_partial": True,
                "warning_dados_simulados": warning_sim,
                "items": [],
                "missing_items": list(expected_items),
                "duplicate_items": [],
                "unknown_items": ["missing_objetos_list"],
                "totals_efetivos": {},
                "totals_simulados": {},
            }

        expected_set = set(expected_items)
        seen: set[int] = set()
        duplicate_items: list[int] = []
        unknown_items: list[Any] = []
        norm_items: list[dict[str, Any]] = []
        any_simulated = bool(warning_sim)
        any_non_calc = False

        sum_eff = {"vBCIBSCBS": Decimal("0"), "vIS": Decimal("0"), "vIBS": Decimal("0"), "vIBSUF": Decimal("0"), "vIBSMun": Decimal("0"), "vCBS": Decimal("0")}
        sum_sim = {"vBCIBSCBS": Decimal("0"), "vIS": Decimal("0"), "vIBS": Decimal("0"), "vIBSUF": Decimal("0"), "vIBSMun": Decimal("0"), "vCBS": Decimal("0")}

        for obj in objetos:
            n_obj = obj.get("nObj")
            if type(n_obj) is not int or n_obj not in expected_set:
                unknown_items.append(n_obj)
                continue
            if n_obj in seen:
                duplicate_items.append(n_obj)
                continue
            seen.add(n_obj)

            estado = str(obj.get("estadoItem") or "DESCONHECIDO")
            if estado not in KNOWN_ITEM_STATES:
                estado_norm = "ausente_ou_desconhecido"
                any_non_calc = True
            else:
                estado_norm = KNOWN_ITEM_STATES[estado]
                if estado == "CALCULO_SIMULADO":
                    any_simulated = True
                elif estado != "CALCULADO":
                    any_non_calc = True

            trib = obj.get("tribCalc") or {}
            ibscbs = (trib.get("IBSCBS") or {})
            g_ibscbs = ibscbs.get("gIBSCBS") or {}
            g_uf = g_ibscbs.get("gIBSUF") or {}
            g_mun = g_ibscbs.get("gIBSMun") or {}
            g_cbs = g_ibscbs.get("gCBS") or {}
            is_grp = trib.get("IS") or {}

            v_bc = parse_decimal_opt(g_ibscbs.get("vBC"))
            v_uf = parse_decimal_opt(g_uf.get("vIBSUF"))
            v_mun = parse_decimal_opt(g_mun.get("vIBSMun"))
            # Nao somar vIBS novamente se ja houver vIBS total; confere consistencia
            v_ibs = parse_decimal_opt(g_ibscbs.get("vIBS"))
            v_cbs = parse_decimal_opt(g_cbs.get("vCBS"))
            v_is = parse_decimal_opt(is_grp.get("vIS"))

            target_acc = sum_sim if estado == "CALCULO_SIMULADO" else (sum_eff if estado == "CALCULADO" else None)
            if target_acc is not None:
                if v_bc is not None:
                    target_acc["vBCIBSCBS"] += v_bc
                if v_is is not None:
                    target_acc["vIS"] += v_is
                if v_ibs is not None:
                    target_acc["vIBS"] += v_ibs
                elif v_uf is not None or v_mun is not None:
                    target_acc["vIBS"] += (v_uf or Decimal("0")) + (v_mun or Decimal("0"))
                if v_uf is not None:
                    target_acc["vIBSUF"] += v_uf
                if v_mun is not None:
                    target_acc["vIBSMun"] += v_mun
                if v_cbs is not None:
                    target_acc["vCBS"] += v_cbs

            legal_basis = []
            for path_cand in (
                ibscbs.get("memoriaCalculo"),
                g_cbs.get("memoriaCalculo"),
                g_uf.get("memoriaCalculo"),
                g_mun.get("memoriaCalculo"),
                is_grp.get("memoriaCalculo"),
            ):
                if isinstance(path_cand, str) and path_cand.strip():
                    legal_basis.append(path_cand.strip()[:400])

            norm_items.append({
                "n_obj": n_obj,
                "estado_item": estado,
                "finding_status": estado_norm,
                "cst": ibscbs.get("CST"),
                "cClassTrib": ibscbs.get("cClassTrib"),
                "calculated": {
                    "vBC": dec_str(v_bc),
                    "vIS": dec_str(v_is),
                    "vIBSUF": dec_str(v_uf),
                    "vIBSMun": dec_str(v_mun),
                    "vIBS": dec_str(v_ibs),
                    "vCBS": dec_str(v_cbs),
                },
                "errors": obj.get("erros") or [],
                "avisos": obj.get("avisos") or [],
                "legal_basis": legal_basis,
            })

        missing_items = [n for n in expected_items if n not in seen]
        contract_ok = not missing_items and not duplicate_items and not unknown_items
        is_partial = (not contract_ok) or any_non_calc

        engine_total = ((body.get("total") or {}).get("tribCalc")) or {}
        return {
            "http_status": 200,
            "contract_ok": contract_ok,
            "is_simulated": any_simulated,
            "is_partial": is_partial,
            "warning_dados_simulados": warning_sim,
            "coverage_ok": sum(1 for it in norm_items if it["estado_item"] in ("CALCULADO", "CALCULO_SIMULADO")),
            "coverage_total": len(expected_items),
            "items": sorted(norm_items, key=lambda x: x["n_obj"]),
            "missing_items": missing_items,
            "duplicate_items": duplicate_items,
            "unknown_items": unknown_items,
            "totals_engine": engine_total,
            "totals_efetivos": {k: dec_str(v) for k, v in sum_eff.items()},
            "totals_simulados": {k: dec_str(v) for k, v in sum_sim.items()},
        }

    def base_calculo_unificada(self, payload: dict[str, Any], deadline: float = 8.0) -> dict[str, Any]:
        status, headers, body = self._post_json("/calculadora/base-calculo/base-calculo-unificada", payload, deadline)
        return {"http_status": status, "headers": headers, "body": body}

    def legal_foundations(self, data: str = "2027-01-01", timeout_s: float = 8.0) -> dict[str, Any]:
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", str(data or "")):
            raise ContractValidationError("INVALID_DATE_YYYY_MM_DD")
        req = urllib.request.Request(
            f"{self.base_url}/calculadora/dados-abertos/fundamentacoes-legais?data={data}",
            headers={"Accept": "application/json"},
        )
        with urllib.request.urlopen(req, timeout=timeout_s) as resp:
            return {"http_status": resp.status, "data": json.load(resp)}

    def validate_xml_with_engine(self, xml_bytes: bytes, tipo: str = "nfe", subtipo: str = "nota", timeout_s: float = 10.0) -> dict[str, Any]:
        if tipo not in ("nfe", "nfce", "nfse") or subtipo not in ("nota", "grupo"):
            raise ContractValidationError("INVALID_XML_VALIDATE_PARAMS")
        req = urllib.request.Request(
            f"{self.base_url}/calculadora/xml/validate?tipo={tipo}&subtipo={subtipo}",
            data=xml_bytes,
            headers={"Content-Type": "application/xml", "Accept": "application/json"},
        )
        try:
            with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
                return {"http_status": resp.status, "body": resp.read(65536).decode("utf-8", errors="replace")}
        except urllib.error.HTTPError as he:
            return {"http_status": he.code, "body": he.read(65536).decode("utf-8", errors="replace")}

    def _cached_get_json(self, path_and_q: str, timeout_s: float = 8.0) -> Any:
        now = time.monotonic()
        cached = _CATALOG_CACHE.get(path_and_q)
        if cached and (now - cached[0]) < _CATALOG_TTL_S:
            return cached[1]
        req = urllib.request.Request(f"{self.base_url}{path_and_q}", headers={"Accept": "application/json"})
        with _LOCAL_OPENER.open(req, timeout=timeout_s) as resp:
            data = json.load(resp)
        _CATALOG_CACHE[path_and_q] = (now, data)
        return data

    def fetch_legal_foundations(
        self,
        *,
        date_str: str = "2026-10-20",
        query: str = "",
        cst: str = "",
        cclasstrib: str = "",
        limit: int = 40,
    ) -> list[dict[str, Any]]:
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", str(date_str or "")):
            raise ContractValidationError("INVALID_DATE_YYYY_MM_DD")
        raw = self._cached_get_json(f"/calculadora/dados-abertos/fundamentacoes-legais?data={date_str}")
        if not isinstance(raw, list):
            return []
        ql = (query or "").strip().lower()
        cst_f = (cst or "").strip()
        cc_f = (cclasstrib or "").strip()
        out: list[dict[str, Any]] = []
        for row in raw:
            if not isinstance(row, dict):
                continue
            if cst_f and str(row.get("codigoSituacaoTributaria") or "") != cst_f:
                continue
            if cc_f and str(row.get("codigoClassificacaoTributaria") or "") != cc_f:
                continue
            if ql:
                blob = json.dumps(row, ensure_ascii=False).lower()
                if ql not in blob:
                    continue
            out.append(row)
            if len(out) >= limit:
                break
        return out

    def fetch_classifications(
        self,
        *,
        date_str: str = "2026-10-20",
        query: str = "",
        limit: int = 40,
    ) -> list[dict[str, Any]]:
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", str(date_str or "")):
            raise ContractValidationError("INVALID_DATE_YYYY_MM_DD")
        raw = self._cached_get_json(f"/calculadora/dados-abertos/classificacoes-tributarias/cbs-ibs?data={date_str}")
        if not isinstance(raw, list):
            return []
        ql = (query or "").strip().lower()
        out: list[dict[str, Any]] = []
        for row in raw:
            if not isinstance(row, dict):
                continue
            if ql:
                blob = json.dumps(row, ensure_ascii=False).lower()
                if ql not in blob:
                    continue
            out.append(row)
            if len(out) >= limit:
                break
        return out

    def fetch_ncm(self, ncm: str, *, date_str: str = "2026-10-20") -> dict[str, Any]:
        if not re.fullmatch(r"[0-9]{4}-[0-9]{2}-[0-9]{2}", str(date_str or "")):
            raise ContractValidationError("INVALID_DATE_YYYY_MM_DD")
        ncm_clean = normalize_code_str(ncm, length=8, name="ncm")
        req = urllib.request.Request(
            f"{self.base_url}/calculadora/dados-abertos/ncm?ncm={ncm_clean}&data={date_str}",
            headers={"Accept": "application/json"},
        )
        try:
            with _LOCAL_OPENER.open(req, timeout=6.0) as resp:
                data = json.load(resp)
            return {"ncm": ncm_clean, "data": date_str, "result": data}
        except urllib.error.HTTPError as he:
            raw_err = he.read(4096).decode("utf-8", errors="replace")
            raise ContractValidationError(f"NCM_LOOKUP_HTTP_{he.code}:{sanitize_log_text(raw_err[:160])}") from he
