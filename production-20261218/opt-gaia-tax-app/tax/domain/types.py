"""Tipos exatos (Decimal), validacao CNPJ/codigos, mascaramento de logs e neutralizacao CSV."""
import hashlib
import re
from decimal import Decimal, InvalidOperation
from typing import Any

UUID_RE = re.compile(r"^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$", re.I)
CNPJ_NUMERIC_RE = re.compile(r"^[0-9]{14}$")
# Preparacao para CNPJ alfanumerico (Instrucao Normativa RFB): 12 alfanumericos + 2 DV numericos
CNPJ_ALPHA_RE = re.compile(r"^[A-Z0-9]{12}[0-9]{2}$")
IBGE_MUN_RE = re.compile(r"^[0-9]{7}$")
CODE_STR_RE = re.compile(r"^[0-9]{1,12}$")
UF_SET = frozenset({
    "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG",
    "PA", "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
})
SECRET_LEAK_RE = re.compile(
    r"(AKIA[0-9A-Z]{16}|ASIA[0-9A-Z]{16}|BEGIN (?:RSA|EC|OPENSSH|PRIVATE) KEY|"
    r"Bearer\s+[A-Za-z0-9._-]{15,}|gaia_auth_session=[A-Za-z0-9._-]{15,}|"
    r"APP_USR-[A-Za-z0-9-]{15,}|TEST-[A-Za-z0-9-]{15,})",
    re.I,
)


def parse_decimal_opt(value: Any) -> Decimal | None:
    """Converte entrada para Decimal exato preservando escala; distingue None de Decimal('0')."""
    if value is None:
        return None
    if isinstance(value, bool):
        raise ValueError("INVALID_BOOLEAN_FOR_DECIMAL")
    if isinstance(value, Decimal):
        if not value.is_finite():
            raise ValueError("NON_FINITE_DECIMAL")
        return value
    if isinstance(value, int):
        return Decimal(value)
    if isinstance(value, float):
        # Evita binario impreciso convertendo via string canonica
        return Decimal(str(value))
    if isinstance(value, str):
        s = value.strip()
        if not s:
            return None
        try:
            d = Decimal(s)
        except InvalidOperation as exc:
            raise ValueError(f"INVALID_DECIMAL:{s}") from exc
        if not d.is_finite():
            raise ValueError("NON_FINITE_DECIMAL")
        return d
    raise ValueError(f"UNSUPPORTED_DECIMAL_TYPE:{type(value).__name__}")


def dec_str(d: Decimal | None) -> str | None:
    """Serializa Decimal sem notacao cientifica preservando zeros decimais."""
    if d is None:
        return None
    return format(d, "f")


def normalize_code_str(value: Any, length: int | None = None, name: str = "code") -> str:
    """Preserva zeros a esquerda em codigos fiscais (NCM, NBS, CST, cClassTrib)."""
    if not isinstance(value, str):
        raise ValueError(f"{name.upper()}_MUST_BE_STRING")
    s = value.strip()
    if not CODE_STR_RE.fullmatch(s):
        raise ValueError(f"{name.upper()}_INVALID_CHARS")
    if length is not None and len(s) != length:
        raise ValueError(f"{name.upper()}_INVALID_LENGTH:{len(s)}")
    return s


def validate_cnpj(raw: str) -> tuple[str, str, str]:
    """Valida CNPJ (numerico com DV + alfanumerico) e retorna (normalizado_hash, mascarado, uf_hint)."""
    cleaned = re.sub(r"[./\-\s]", "", str(raw or "").upper())
    if CNPJ_NUMERIC_RE.fullmatch(cleaned):
        if len(set(cleaned)) == 1:
            raise ValueError("CNPJ_INVALID_REPEATED")
        if not _check_cnpj_dv(cleaned):
            raise ValueError("CNPJ_INVALID_DV")
    elif CNPJ_ALPHA_RE.fullmatch(cleaned):
        if not _check_cnpj_dv(cleaned):
            raise ValueError("CNPJ_ALPHA_INVALID_DV")
    else:
        raise ValueError("CNPJ_INVALID_FORMAT")

    digest = hashlib.sha256(cleaned.encode("ascii")).hexdigest()
    masked = f"**.***.***/{cleaned[8:12]}-{cleaned[12:14]}"
    return digest, masked, cleaned[:2]


def _cnpj_char_val(ch: str) -> int:
    if "0" <= ch <= "9":
        return ord(ch) - 48
    return ord(ch) - 48  # Tabela ASCII - 48 conforme especificacao RFB para CNPJ alfanumerico


def _check_cnpj_dv(cnpj: str) -> bool:
    w1 = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    w2 = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    vals = [_cnpj_char_val(c) for c in cnpj[:12]]
    r1 = sum(v * w for v, w in zip(vals, w1)) % 11
    dv1 = 0 if r1 < 2 else 11 - r1
    r2 = sum(v * w for v, w in zip(vals + [dv1], w2)) % 11
    dv2 = 0 if r2 < 2 else 11 - r2
    return cnpj[12] == str(dv1) and cnpj[13] == str(dv2)


def sanitize_csv_cell(value: Any) -> str:
    """Neutraliza injecao de formula em CSV/XLSX (=, +, -, @, tab, cr)."""
    s = "" if value is None else str(value)
    s = s.replace("\r", " ").replace("\n", " ")
    if s and s[0] in ("=", "+", "-", "@", "\t"):
        return "'" + s
    return s


def sanitize_log_text(text: Any, max_len: int = 240) -> str:
    """Remove tokens/segredos, tags XML e trunca texto para logs seguros."""
    raw = str(text or "")
    raw = SECRET_LEAK_RE.sub("[REDACTED]", raw)
    raw = re.sub(r"<[^>]{1,200}>", "[XML_TAG]", raw)
    raw = re.sub(r"\b[0-9]{14}\b", "[CNPJ_MASKED]", raw)
    return raw[:max_len]


def is_uuid(val: Any) -> bool:
    return isinstance(val, str) and bool(UUID_RE.fullmatch(val.strip()))
