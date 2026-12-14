"""Controle atomico de cotas (reserve -> confirm / release) via PostgreSQL."""
from datetime import datetime, timezone
from typing import Any

from tax.domain.db import org_tx


class QuotaExceededError(ValueError):
    """Cota do plano insuficiente ou entitlement ausente/suspenso."""


LIMIT_COLUMN_MAP = {
    "xml": "xml_ciclo",
    "manual": "manuais_ciclo",
}


class QuotaManager:
    """Gerencia entitlements e ledger de consumo por ciclo mensal da organizacao."""

    def get_active_entitlement(self, conn: Any, org_id: str) -> dict[str, Any]:
        row = conn.execute(
            """
            SELECT *
            FROM gaia_tax.entitlements
            WHERE org_id = %s
              AND status = 'active'
              AND valid_from <= now()
              AND valid_until > now()
            ORDER BY valid_until DESC
            LIMIT 1
            FOR UPDATE
            """,
            (org_id,),
        ).fetchone()
        if not row:
            raise QuotaExceededError("NO_ACTIVE_ENTITLEMENT")
        return dict(row)

    def reserve(
        self,
        *,
        org_id: str,
        usage_kind: str,
        units: int,
        usage_idem_key: str,
        run_id: str | None = None,
        is_test: bool = False,
    ) -> dict[str, Any]:
        if usage_kind not in LIMIT_COLUMN_MAP or units <= 0:
            raise ValueError("INVALID_USAGE_RESERVE_PARAMS")

        with org_tx(org_id) as conn:
            ent = self.get_active_entitlement(conn, org_id)
            existing = conn.execute(
                """
                SELECT * FROM gaia_tax.usage_ledger
                WHERE org_id = %s AND cycle_key = %s AND usage_kind = %s AND usage_idem_key = %s
                """,
                (org_id, ent["cycle_key"], usage_kind, usage_idem_key),
            ).fetchone()
            if existing and existing["status"] != "released":
                return dict(existing)

            limits = ent["limits_json"] or {}
            cap = int(limits.get(LIMIT_COLUMN_MAP[usage_kind], 0))
            used_row = conn.execute(
                """
                SELECT COALESCE(SUM(units), 0) AS used
                FROM gaia_tax.usage_ledger
                WHERE org_id = %s AND cycle_key = %s AND usage_kind = %s AND status IN ('reserved','confirmed')
                """,
                (org_id, ent["cycle_key"], usage_kind),
            ).fetchone()
            used = int(used_row["used"] if used_row else 0)
            if used + units > cap:
                raise QuotaExceededError(f"QUOTA_EXCEEDED:{usage_kind}:{used}+{units}>{cap}")

            if existing and existing["status"] == "released":
                row = conn.execute(
                    """
                    UPDATE gaia_tax.usage_ledger
                    SET status = 'reserved', units = %s, run_id = COALESCE(%s, run_id), updated_at = now()
                    WHERE id = %s
                    RETURNING *
                    """,
                    (units, run_id, existing["id"]),
                ).fetchone()
            else:
                row = conn.execute(
                    """
                    INSERT INTO gaia_tax.usage_ledger
                        (org_id, entitlement_id, cycle_key, usage_kind, units, usage_idem_key, status, run_id, is_test_isolation)
                    VALUES
                        (%s, %s, %s, %s, %s, %s, 'reserved', %s, %s)
                    RETURNING *
                    """,
                    (org_id, ent["id"], ent["cycle_key"], usage_kind, units, usage_idem_key, run_id, is_test),
                ).fetchone()
        return dict(row)

    def confirm(self, *, org_id: str, usage_idem_key: str, usage_kind: str, run_id: str | None = None) -> dict[str, Any] | None:
        with org_tx(org_id) as conn:
            row = conn.execute(
                """
                UPDATE gaia_tax.usage_ledger
                SET status = 'confirmed', run_id = COALESCE(%s, run_id), updated_at = now()
                WHERE org_id = %s AND usage_kind = %s AND usage_idem_key = %s AND status = 'reserved'
                RETURNING *
                """,
                (run_id, org_id, usage_kind, usage_idem_key),
            ).fetchone()
            if row:
                return dict(row)
            existing = conn.execute(
                "SELECT * FROM gaia_tax.usage_ledger WHERE org_id = %s AND usage_kind = %s AND usage_idem_key = %s",
                (org_id, usage_kind, usage_idem_key),
            ).fetchone()
            return dict(existing) if existing else None

    def release(self, *, org_id: str, usage_idem_key: str, usage_kind: str) -> dict[str, Any] | None:
        with org_tx(org_id) as conn:
            row = conn.execute(
                """
                UPDATE gaia_tax.usage_ledger
                SET status = 'released', updated_at = now()
                WHERE org_id = %s AND usage_kind = %s AND usage_idem_key = %s AND status = 'reserved'
                RETURNING *
                """,
                (org_id, usage_kind, usage_idem_key),
            ).fetchone()
            if row:
                return dict(row)
            existing = conn.execute(
                "SELECT * FROM gaia_tax.usage_ledger WHERE org_id = %s AND usage_kind = %s AND usage_idem_key = %s",
                (org_id, usage_kind, usage_idem_key),
            ).fetchone()
            return dict(existing) if existing else None

    def check_company_quota(self, *, org_id: str) -> dict[str, Any]:
        with org_tx(org_id, read_only=True) as conn:
            ent = conn.execute(
                """
                SELECT * FROM gaia_tax.entitlements
                WHERE org_id = %s AND status = 'active' AND valid_until > now()
                ORDER BY valid_until DESC LIMIT 1
                """,
                (org_id,),
            ).fetchone()
            if not ent:
                raise QuotaExceededError("NO_ACTIVE_ENTITLEMENT")
            cnt_row = conn.execute(
                "SELECT count(*) AS cnt FROM gaia_tax.companies WHERE org_id = %s AND status = 'active'",
                (org_id,),
            ).fetchone()
            cap = int((ent["limits_json"] or {}).get("cnpjs", 0))
            current = int(cnt_row["cnt"] if cnt_row else 0)
            if current >= cap:
                raise QuotaExceededError(f"CNPJ_QUOTA_EXCEEDED:{current}>={cap}")
            return {"used_cnpjs": current, "max_cnpjs": cap, "sku": ent["sku"], "cycle_key": ent["cycle_key"]}

    def usage_summary(self, *, org_id: str) -> dict[str, Any]:
        with org_tx(org_id, read_only=True) as conn:
            ent = conn.execute(
                """
                SELECT * FROM gaia_tax.entitlements
                WHERE org_id = %s AND status IN ('active','suspended_dispute')
                ORDER BY valid_until DESC LIMIT 1
                """,
                (org_id,),
            ).fetchone()
            if not ent:
                return {"has_active_plan": False, "limits": {}, "used": {"xml": 0, "manual": 0, "cnpjs": 0}}
            rows = conn.execute(
                """
                SELECT usage_kind, COALESCE(SUM(units), 0) AS total
                FROM gaia_tax.usage_ledger
                WHERE org_id = %s AND cycle_key = %s AND status IN ('reserved','confirmed')
                GROUP BY usage_kind
                """,
                (org_id, ent["cycle_key"]),
            ).fetchall()
            cnpjs = conn.execute(
                "SELECT count(*) AS cnt FROM gaia_tax.companies WHERE org_id = %s AND status = 'active'",
                (org_id,),
            ).fetchone()
            used = {"xml": 0, "manual": 0, "cnpjs": int(cnpjs["cnt"] if cnpjs else 0)}
            for r in rows:
                used[r["usage_kind"]] = int(r["total"])
            return {
                "has_active_plan": ent["status"] == "active",
                "entitlement_status": ent["status"],
                "sku": ent["sku"],
                "cycle_key": ent["cycle_key"],
                "valid_until": ent["valid_until"].astimezone(timezone.utc).isoformat(),
                "limits": ent["limits_json"],
                "used": used,
            }
