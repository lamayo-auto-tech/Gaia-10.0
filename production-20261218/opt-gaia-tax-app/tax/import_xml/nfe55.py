"""Receptor seguro de XML NF-e 55 com protecao XXE, quarentena privada e delta explicavel."""
import hashlib
import os
import re
import uuid
from datetime import datetime, timedelta, timezone
from decimal import Decimal
from pathlib import Path
from typing import Any
from defusedxml import ElementTree as SafeET
from defusedxml.common import DefusedXmlException

from tax.domain.types import dec_str, normalize_code_str, parse_decimal_opt

MAX_XML_BYTES = 5 * 1024 * 1024  # 5 MiB
MAX_BATCH_FILES = 25
MAX_XML_DEPTH = 32
MAX_ITEMS_PER_XML = 500
NORM_VERSION = "nfe55-v1.0"
NFE_NS = "http://www.portalfiscal.inf.br/nfe"
SUPPORTED_VERSIONS = frozenset({"4.00"})
FORBIDDEN_XML_PATTERNS = (
    b"<!DOCTYPE",
    b"<!ENTITY",
    b"xi:include",
    b"http://www.w3.org/2001/XInclude",
)
DEFAULT_STORAGE_ROOT = Path(os.environ.get("GAIA_TAX_STORAGE_ROOT", "/var/lib/gaia-tax/storage"))

UF_IBGE = {
    "RO": 1100205, "AC": 1200401, "AM": 1302603, "RR": 1400100, "PA": 1501402, "AP": 1600303, "TO": 1721000,
    "MA": 2111300, "PI": 2211001, "CE": 2304400, "RN": 2408102, "PB": 2507507, "PE": 2611606, "AL": 2704302,
    "SE": 2800308, "BA": 2927408, "MG": 3106200, "ES": 3205309, "RJ": 3304557, "SP": 3550308, "PR": 4106902,
    "SC": 4205407, "RS": 4314902, "MS": 5002704, "MT": 5103403, "GO": 5208707, "DF": 5300108,
}


class XmlSecurityRejection(ValueError):
    """Arquivo XML recusado antes do processamento completo."""


def _strip_ns(tag: str) -> str:
    return tag.split("}", 1)[1] if "}" in tag else tag


def _find_child(elem: Any, name: str) -> Any:
    if elem is None:
        return None
    for ch in elem:
        if _strip_ns(ch.tag) == name:
            return ch
    return None


def _find_all_children(elem: Any, name: str) -> list[Any]:
    if elem is None:
        return []
    return [ch for ch in elem if _strip_ns(ch.tag) == name]


def _child_text(elem: Any, name: str) -> str | None:
    c = _find_child(elem, name)
    if c is None or c.text is None:
        return None
    s = c.text.strip()
    return s if s else None


def _check_max_depth(root: Any, limit: int = MAX_XML_DEPTH) -> None:
    stack = [(root, 1)]
    while stack:
        node, depth = stack.pop()
        if depth > limit:
            raise XmlSecurityRejection(f"XML_DEPTH_EXCEEDED:{depth}")
        for child in node:
            stack.append((child, depth + 1))


def validate_and_parse_nfe55(raw_bytes: bytes, filename: str = "nota.xml") -> dict[str, Any]:
    """Valida stream XML NF-e 55 com defesa XXE e extrai campos com origem declarada."""
    if not isinstance(raw_bytes, (bytes, bytearray)) or not raw_bytes:
        raise XmlSecurityRejection("EMPTY_FILE")
    data = bytes(raw_bytes)
    if len(data) > MAX_XML_BYTES:
        raise XmlSecurityRejection("XML_EXCEEDS_5MIB")
    if data[:2] == b"PK" or filename.lower().endswith(".zip"):
        raise XmlSecurityRejection("ZIP_ARCHIVE_REJECTED")
    upper_head = data[:16384].upper()
    for pat in FORBIDDEN_XML_PATTERNS:
        if pat.upper() in upper_head or pat.upper() in data.upper():
            raise XmlSecurityRejection("FORBIDDEN_XML_CONSTRUCT_DTD_ENTITY_XINCLUDE")

    # Recusa resolucao de URLs externas nao autorizadas (permite somente namespace oficial RFB/SEFAZ no atributo xmlns)
    non_xmlns = re.sub(rb'xmlns(?::[a-zA-Z0-9_-]+)?\s*=\s*["\']http://www\.portalfiscal\.inf\.br/nfe["\']', b"", data)
    if re.search(rb"https?://|file://|ftp://", non_xmlns, re.I):
        raise XmlSecurityRejection("EXTERNAL_URL_IN_XML_REJECTED")

    try:
        root = SafeET.fromstring(data.decode("utf-8"))
    except UnicodeDecodeError as exc:
        raise XmlSecurityRejection("INVALID_UTF8_ENCODING") from exc
    except (DefusedXmlException, Exception) as exc:
        raise XmlSecurityRejection(f"MALFORMED_OR_UNSAFE_XML:{type(exc).__name__}") from exc

    _check_max_depth(root, MAX_XML_DEPTH)
    root_name = _strip_ns(root.tag)
    if "}" in root.tag:
        ns = root.tag[1:].split("}", 1)[0]
        if ns != NFE_NS:
            raise XmlSecurityRejection(f"UNSUPPORTED_NAMESPACE:{ns}")

    nfe_elem = root if root_name == "NFe" else _find_child(root, "NFe")
    if nfe_elem is None:
        raise XmlSecurityRejection("NOT_NFE_MODEL_55")
    inf = _find_child(nfe_elem, "infNFe")
    if inf is None:
        raise XmlSecurityRejection("MISSING_INF_NFE")

    versao = str(inf.attrib.get("versao") or "")
    if versao not in SUPPORTED_VERSIONS:
        raise XmlSecurityRejection(f"UNSUPPORTED_NFE_VERSION:{versao}")

    ide = _find_child(inf, "ide")
    mod = _child_text(ide, "mod")
    if mod != "55":
        raise XmlSecurityRejection(f"UNSUPPORTED_MOD_EXPECTED_55_GOT:{mod}")

    doc_key = str(inf.attrib.get("Id") or "").strip()
    if doc_key.startswith("NFe"):
        doc_key = doc_key[3:]
    if not re.fullmatch(r"[0-9]{44}", doc_key):
        raise XmlSecurityRejection("INVALID_NFE_CHAVE_44")

    dh_emi = _child_text(ide, "dhEmi")
    if not dh_emi:
        raise XmlSecurityRejection("MISSING_DH_EMI")

    emit = _find_child(inf, "emit")
    dest = _find_child(inf, "dest")
    ender_emit = _find_child(emit, "enderEmit")
    ender_dest = _find_child(dest, "enderDest")
    uf_emit = _child_text(ender_emit, "UF")
    uf_dest = _child_text(ender_dest, "UF")
    ind_pres = _child_text(ide, "indPres")
    # Regra de local de incidencia por cenario: presencial usa emitente; nao presencial usa destino quando presente
    if ind_pres in ("1", "5") and uf_emit:
        uf_incidencia = uf_emit
        c_mun = _child_text(ender_emit, "cMun") or _child_text(ide, "cMunFG")
        uf_source = "infNFe/emit/enderEmit/UF (operacao presencial indPres=" + str(ind_pres) + ")"
    else:
        uf_incidencia = uf_dest or uf_emit or "SP"
        c_mun = _child_text(ender_dest, "cMun") or _child_text(ide, "cMunFG")
        uf_source = "infNFe/dest/enderDest/UF" if uf_dest else "infNFe/emit/enderEmit/UF"

    municipio = int(c_mun) if (c_mun and re.fullmatch(r"[0-9]{7}", c_mun)) else UF_IBGE.get(uf_incidencia, 3550308)

    dets = _find_all_children(inf, "det")
    if not dets:
        raise XmlSecurityRejection("NO_DET_ITEMS")
    if len(dets) > MAX_ITEMS_PER_XML:
        raise XmlSecurityRejection(f"ITEMS_LIMIT_EXCEEDED:{len(dets)}")

    year = datetime.fromisoformat(dh_emi.replace("Z", "+00:00")).year
    items: list[dict[str, Any]] = []
    for det in dets:
        n_item_raw = det.attrib.get("nItem")
        if not n_item_raw or not str(n_item_raw).isdigit():
            raise XmlSecurityRejection("MISSING_DET_NITEM")
        n_item = int(n_item_raw)
        prod = _find_child(det, "prod")
        if prod is None:
            raise XmlSecurityRejection(f"MISSING_PROD_ITEM_{n_item}")

        ncm_raw = _child_text(prod, "NCM")
        if not ncm_raw:
            raise XmlSecurityRejection(f"MISSING_NCM_ITEM_{n_item}")
        ncm = normalize_code_str(ncm_raw, length=8, name="ncm")
        q_com = parse_decimal_opt(_child_text(prod, "qCom"))
        u_com = _child_text(prod, "uCom") or "UN"
        v_prod = parse_decimal_opt(_child_text(prod, "vProd"))
        v_frete = parse_decimal_opt(_child_text(prod, "vFrete")) or Decimal("0")
        v_seg = parse_decimal_opt(_child_text(prod, "vSeg")) or Decimal("0")
        v_outro = parse_decimal_opt(_child_text(prod, "vOutro")) or Decimal("0")
        v_desc = parse_decimal_opt(_child_text(prod, "vDesc")) or Decimal("0")

        imposto = _find_child(det, "imposto")
        ibscbs = _find_child(imposto, "IBSCBS")
        is_node = _find_child(imposto, "IS")

        cst = _child_text(ibscbs, "CST") if ibscbs is not None else None
        c_class_trib = _child_text(ibscbs, "cClassTrib") if ibscbs is not None else None
        g_ibscbs = _find_child(ibscbs, "gIBSCBS") if ibscbs is not None else None
        v_bc_decl = parse_decimal_opt(_child_text(g_ibscbs, "vBC")) if g_ibscbs is not None else None
        v_ibs_uf_decl = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gIBSUF"), "vIBSUF")) if g_ibscbs is not None else None
        v_ibs_mun_decl = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gIBSMun"), "vIBSMun")) if g_ibscbs is not None else None
        v_ibs_decl = parse_decimal_opt(_child_text(g_ibscbs, "vIBS")) if g_ibscbs is not None else None
        v_cbs_decl = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gCBS"), "vCBS")) if g_ibscbs is not None else None
        v_is_decl = parse_decimal_opt(_child_text(is_node, "vIS")) if is_node is not None else None

        # Nunca inventa CST ou cClassTrib se ausente
        pending_classification = not (cst and c_class_trib)

        if v_bc_decl is not None:
            base_calc = v_bc_decl
            base_src = f"det[@nItem={n_item}]/imposto/IBSCBS/gIBSCBS/vBC"
        elif v_prod is not None:
            base_calc = max(Decimal("0"), v_prod + v_frete + v_seg + v_outro - v_desc)
            base_src = f"reconstituida:det[@nItem={n_item}]/prod(vProd+vFrete+vSeg+vOutro-vDesc)"
        else:
            base_calc = None
            base_src = "ausente"

        item_payload: dict[str, Any] = {
            "numero": n_item,
            "ncm": ncm,
            "cst": normalize_code_str(cst, 3, "cst") if cst else None,
            "cClassTrib": normalize_code_str(c_class_trib, 6, "cClassTrib") if c_class_trib else None,
            "baseCalculo": dec_str(base_calc),
            "quantidade": dec_str(q_com),
            "unidade": u_com,
        }
        if year >= 2027 and ibscbs is not None:
            p_cbs = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gCBS"), "pCBS")) if g_ibscbs is not None else None
            p_uf = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gIBSUF"), "pIBSUF")) if g_ibscbs is not None else None
            p_mun = parse_decimal_opt(_child_text(_find_child(g_ibscbs, "gIBSMun"), "pIBSMun")) if g_ibscbs is not None else None
            if p_cbs is not None and p_uf is not None and p_mun is not None:
                item_payload["aliquotasNominais"] = {
                    "cbs": dec_str(p_cbs),
                    "ibsEstadual": dec_str(p_uf),
                    "ibsMunicipal": dec_str(p_mun),
                }

        items.append({
            "n_obj": n_item,
            "pending_classification": pending_classification,
            "engine_item": item_payload,
            "provenance": {
                "doc_key_masked": f"...{doc_key[-8:]}",
                "dhFatoGerador_xpath": "infNFe/ide/dhEmi",
                "uf_source": uf_source,
                "ncm_xpath": f"det[@nItem={n_item}]/prod/NCM",
                "base_source": base_src,
                "enquadramento_xpath": f"det[@nItem={n_item}]/imposto/IBSCBS/(CST,cClassTrib)" if not pending_classification else "ausente_ou_incompleto",
            },
            "declared": {
                "vBC": dec_str(v_bc_decl),
                "vIS": dec_str(v_is_decl),
                "vIBSUF": dec_str(v_ibs_uf_decl),
                "vIBSMun": dec_str(v_ibs_mun_decl),
                "vIBS": dec_str(v_ibs_decl),
                "vCBS": dec_str(v_cbs_decl),
            },
        })

    return {
        "file_sha256": hashlib.sha256(data).hexdigest(),
        "byte_size": len(data),
        "norm_version": NORM_VERSION,
        "doc_key_masked": f"{doc_key[:6]}...{doc_key[-6:]}",
        "operation_meta": {
            "id": hashlib.sha256(doc_key.encode("ascii")).hexdigest()[:32],
            "versao": "1.0.0",
            "dhFatoGerador": dh_emi,
            "municipio": municipio,
            "uf": uf_incidencia,
        },
        "items": items,
    }


def compute_field_deltas(declared: dict[str, Any], calculated: dict[str, Any], item_state: str, legal_sources: list[str]) -> list[dict[str, Any]]:
    """Calcula delta = calculado - declarado apenas entre parcelas comparaveis."""
    rows: list[dict[str, Any]] = []
    rule_src = legal_sources[0] if legal_sources else item_state
    for field in ("vIS", "vIBS", "vIBSUF", "vIBSMun", "vCBS"):
        decl = parse_decimal_opt(declared.get(field))
        calc = parse_decimal_opt(calculated.get(field))
        if item_state == "INCONSISTENCIA_ENTRADA":
            st, delta_s = "entrada_invalida", None
        elif item_state == "NAO_IMPLEMENTADO":
            st, delta_s = "sem_suporte", None
        elif item_state == "FALHA_TECNICA":
            st, delta_s = "falha_tecnica", None
        elif calc is None or decl is None:
            st, delta_s = "nao_comparavel", None
        else:
            diff = calc - decl
            delta_s = dec_str(diff)
            if item_state == "CALCULO_SIMULADO":
                st = "simulado" if diff == 0 else "com_diferenca"
            else:
                st = "conferido" if diff == 0 else "com_diferenca"
        rows.append({
            "tax_field": field,
            "declared_val": dec_str(decl),
            "calculated_val": dec_str(calc),
            "delta_val": delta_s,
            "status": st,
            "rule_source": rule_src,
        })
    return rows


def store_private_xml(org_id: str, raw_bytes: bytes, storage_root: Path | None = None) -> str:
    """Grava copia operacional privada em diretorio isolado sem nome do cliente."""
    root = storage_root or DEFAULT_STORAGE_ROOT
    org_dir = root / org_id.lower() / "xml"
    org_dir.mkdir(mode=0o700, parents=True, exist_ok=True)
    obj_name = f"{uuid.uuid4()}.xml"
    dest = org_dir / obj_name
    tmp = org_dir / f".{obj_name}.tmp"
    fd = os.open(tmp, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    try:
        os.write(fd, raw_bytes)
        os.fsync(fd)
    finally:
        os.close(fd)
    os.replace(tmp, dest)
    return f"{org_id.lower()}/xml/{obj_name}"


def quarantine_expiry(days: int = 30) -> datetime:
    return datetime.now(timezone.utc) + timedelta(days=days)
