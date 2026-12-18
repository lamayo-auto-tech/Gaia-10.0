"""Carregador fail-closed de feature flags de ativacao gradual do GAIA TAX."""
import os
from dataclasses import dataclass
from pathlib import Path

DEFAULT_FLAGS_FILE = Path(os.environ.get("TAX_FLAGS_FILE", "/etc/gaia-tax/tax-flags.env"))

FLAG_NAMES = (
    "TAX_PUBLIC",
    "TAX_WORKSPACE",
    "TAX_REGULAR",
    "TAX_SALES",
    "TAX_XML",
    "TAX_EXPLAIN",
    "TAX_SIMPLES",
    "TAX_DANFSE",
    "TAX_ADMIN",
    "TAX_PROSPECTING",
    "TAX_OUTREACH",
)


def _parse_bool(raw: str | None) -> bool:
    """Somente 'true' (case-insensitive) habilita; ausente ou invalido retorna False."""
    if raw is None:
        return False
    return raw.strip().lower() == "true"


def _parse_env_file(path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    try:
        if not path.is_file():
            return values
        content = path.read_text(encoding="utf-8", errors="replace")
    except OSError:
        return values
    for line in content.splitlines():
        s = line.strip()
        if not s or s.startswith("#") or "=" not in s:
            continue
        k, v = s.split("=", 1)
        values[k.strip()] = v.strip().strip('"').strip("'")
    return values


@dataclass(frozen=True)
class TaxFlags:
    """Snapshot imutavel das flags de servidor do GAIA TAX."""

    values: dict[str, bool]
    pilot_orgs: frozenset[str]

    def is_enabled(self, name: str, org_id: str | None = None, org_pilot: bool = False) -> bool:
        """Verifica flag global; se org_id estiver em TAX_PILOT_ORGS ou marcado piloto, respeita controle."""
        if name not in FLAG_NAMES:
            return False
        base = self.values.get(name, False)
        if base:
            return True
        if org_id and name in ("TAX_WORKSPACE", "TAX_REGULAR", "TAX_XML"):
            if org_id.lower() in self.pilot_orgs or org_pilot:
                return True
        return False

    def as_dict(self) -> dict[str, object]:
        out: dict[str, object] = dict(self.values)
        out["TAX_PILOT_ORGS_COUNT"] = len(self.pilot_orgs)
        return out


def load_flags(flags_path: Path | None = None) -> TaxFlags:
    """Le arquivo e overrides de ambiente de modo fail-closed (padrao: tudo False)."""
    path = flags_path or Path(os.environ.get("TAX_FLAGS_FILE", str(DEFAULT_FLAGS_FILE)))
    file_vals = _parse_env_file(path)
    resolved: dict[str, bool] = {}
    for name in FLAG_NAMES:
        raw = os.environ.get(name) if name in os.environ else file_vals.get(name)
        resolved[name] = _parse_bool(raw)
    pilot_raw = os.environ.get("TAX_PILOT_ORGS") if "TAX_PILOT_ORGS" in os.environ else file_vals.get("TAX_PILOT_ORGS", "")
    pilot_orgs = frozenset(x.strip().lower() for x in (pilot_raw or "").split(",") if x.strip())
    return TaxFlags(values=resolved, pilot_orgs=pilot_orgs)
