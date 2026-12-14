"""Catalogo fechado, versoes imutaveis de preco (UTC + America/Sao_Paulo) e snapshots de oferta/pedido."""
import hashlib
import json
import uuid
from datetime import datetime, timedelta, timezone
from typing import Any
from zoneinfo import ZoneInfo

from tax.domain.db import org_tx, system_tx
from tax.domain.types import sanitize_log_text

SAO_PAULO_TZ = ZoneInfo("America/Sao_Paulo")


class PriceNotPublishedError(ValueError):
    """SKU nao possui versao publicada ativa ou venda esta desabilitada."""


class OfferExpiredError(ValueError):
    """Oferta expirou ou termos divergem do snapshot."""


class IdempotencyConflictError(ValueError):
    """Mesma chave de idempotencia usada com payload divergente."""


def fmt_dual_tz(dt: datetime | None) -> dict[str, str] | None:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=timezone.utc)
    return {
        "utc": dt.astimezone(timezone.utc).isoformat(),
        "america_sao_paulo": dt.astimezone(SAO_PAULO_TZ).isoformat(),
    }


def compute_body_hash(payload: dict[str, Any]) -> str:
    canonical = json.dumps(payload, sort_keys=True, separators=(",", ":"), ensure_ascii=True)
    return hashlib.sha256(canonical.encode("utf-8")).hexdigest()


class PriceService:
    """Resolve e publica precos versionados do GAIA TAX mantendo historico imutavel."""

    def list_public_plans(self, sales_flag_enabled: bool = False) -> list[dict[str, Any]]:
        with system_tx(read_only=True) as conn:
            rows = conn.execute(
                """
                SELECT p.sku, p.display_name, p.benefit_summary, p.sale_enabled, p.current_published_version,
                       v.version_no, v.cents, v.currency, v.months, v.limits_json, v.effective_at
                FROM gaia_tax.price_product p
                LEFT JOIN LATERAL (
                    SELECT version_no, cents, currency, months, limits_json, effective_at
                    FROM gaia_tax.price_version pv
                    WHERE pv.sku = p.sku AND pv.effective_at <= now()
                    ORDER BY pv.effective_at DESC, pv.version_no DESC
                    LIMIT 1
                ) v ON true
                ORDER BY CASE p.sku
                    WHEN 'tax_individual' THEN 1
                    WHEN 'tax_contador' THEN 2
                    WHEN 'tax_advocacia' THEN 3
                    WHEN 'tax_escritorio' THEN 4
                    WHEN 'tax_empresarial' THEN 5
                    ELSE 99
                END, p.sku
                """
            ).fetchall()

        out: list[dict[str, Any]] = []
        for r in rows:
            published = r["version_no"] is not None
            buyable = bool(sales_flag_enabled and r["sale_enabled"] and published)
            out.append({
                "sku": r["sku"],
                "display_name": r["display_name"],
                "benefit_summary": r["benefit_summary"],
                "published": published,
                "sale_enabled": buyable,
                "availability_label": "Disponivel para contratacao" if buyable else "Em implantacao / Preco ainda nao publicado",
                "version_no": r["version_no"] if buyable else None,
                "cents": r["cents"] if buyable else None,
                "currency": r["currency"] if buyable else "BRL",
                "months": r["months"] if buyable else 1,
                "limits": r["limits_json"] if buyable else None,
                "effective_at": fmt_dual_tz(r["effective_at"]) if buyable else None,
            })
        return out

    def list_admin_catalog(self) -> dict[str, Any]:
        with system_tx(read_only=True) as conn:
            products = conn.execute("SELECT * FROM gaia_tax.price_product ORDER BY sku").fetchall()
            drafts = conn.execute("SELECT * FROM gaia_tax.price_draft ORDER BY created_at DESC LIMIT 100").fetchall()
            versions = conn.execute("SELECT * FROM gaia_tax.price_version ORDER BY sku, version_no DESC LIMIT 100").fetchall()
        for d in drafts:
            d["effective_at_tz"] = fmt_dual_tz(d["effective_at"])
        for v in versions:
            v["effective_at_tz"] = fmt_dual_tz(v["effective_at"])
        return {"products": products, "drafts": drafts, "versions": versions}

    def create_draft(
        self,
        *,
        sku: str,
        cents: int,
        limits_json: dict[str, Any],
        reason: str,
        created_by: str,
        effective_at: datetime | None = None,
        currency: str = "BRL",
        months: int = 1,
    ) -> dict[str, Any]:
        if type(cents) is not int or cents <= 0:
            raise ValueError("INVALID_CENTS")
        if currency != "BRL" or months != 1 or not isinstance(limits_json, dict):
            raise ValueError("INVALID_PRICE_PARAMS")
        if not reason or len(reason.strip()) < 5:
            raise ValueError("REASON_REQUIRED")
        draft_id = str(uuid.uuid4())
        with system_tx() as conn:
            prod = conn.execute("SELECT sku FROM gaia_tax.price_product WHERE sku = %s", (sku,)).fetchone()
            if not prod:
                raise ValueError(f"UNKNOWN_SKU:{sku}")
            row = conn.execute(
                """
                INSERT INTO gaia_tax.price_draft
                    (id, sku, cents, currency, months, limits_json, effective_at, apply_policy, reason, status, created_by)
                VALUES
                    (%s, %s, %s, %s, %s, %s::jsonb, %s, 'new_and_renewals_only', %s, 'draft', %s)
                RETURNING *
                """,
                (draft_id, sku, cents, currency, months, json.dumps(limits_json), effective_at, reason.strip(), created_by),
            ).fetchone()
            conn.execute(
                """
                INSERT INTO gaia_tax.audit_log(actor_subject, action, target_type, target_id, details_json)
                VALUES (%s, 'tax.price_draft.create', 'price_draft', %s, %s::jsonb)
                """,
                (created_by, draft_id, json.dumps({"sku": sku, "cents": cents})),
            )
        return dict(row)

    def publish_draft(
        self,
        *,
        draft_id: str,
        actor_ref: str,
        reason: str | None = None,
        effective_at: datetime | None = None,
        enable_sale: bool | None = None,
    ) -> dict[str, Any]:
        now_utc = datetime.now(timezone.utc)
        with system_tx() as conn:
            draft = conn.execute(
                "SELECT * FROM gaia_tax.price_draft WHERE id = %s FOR UPDATE",
                (draft_id,),
            ).fetchone()
            if not draft:
                raise ValueError("DRAFT_NOT_FOUND")
            if draft["status"] != "draft":
                raise ValueError(f"DRAFT_ALREADY_{draft['status'].upper()}")

            sku = draft["sku"]
            prod = conn.execute(
                "SELECT * FROM gaia_tax.price_product WHERE sku = %s FOR UPDATE",
                (sku,),
            ).fetchone()
            if not prod:
                raise ValueError("PRODUCT_NOT_FOUND")

            eff = effective_at or draft["effective_at"] or now_utc
            if eff.tzinfo is None:
                eff = eff.replace(tzinfo=timezone.utc)

            latest = conn.execute(
                "SELECT version_no, effective_at FROM gaia_tax.price_version WHERE sku = %s ORDER BY version_no DESC LIMIT 1",
                (sku,),
            ).fetchone()
            if latest and eff <= latest["effective_at"]:
                eff = max(now_utc, latest["effective_at"] + timedelta(seconds=1))

            next_ver = int(prod["current_published_version"]) + 1
            pub_reason = (reason or draft["reason"] or "Publicacao administrativa").strip()

            ver_row = conn.execute(
                """
                INSERT INTO gaia_tax.price_version
                    (sku, version_no, cents, currency, months, limits_json, effective_at, published_at, actor_ref, reason)
                VALUES
                    (%s, %s, %s, %s, %s, %s::jsonb, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    sku, next_ver, draft["cents"], draft["currency"], draft["months"],
                    json.dumps(draft["limits_json"]), eff, now_utc, actor_ref, pub_reason,
                ),
            ).fetchone()

            conn.execute(
                "UPDATE gaia_tax.price_draft SET status = 'published', published_at = %s WHERE id = %s",
                (now_utc, draft_id),
            )
            new_sale_enabled = bool(prod["sale_enabled"]) if enable_sale is None else bool(enable_sale)
            conn.execute(
                """
                UPDATE gaia_tax.price_product
                SET current_published_version = %s, sale_enabled = %s, updated_at = %s
                WHERE sku = %s
                """,
                (next_ver, new_sale_enabled, now_utc, sku),
            )
            conn.execute(
                """
                INSERT INTO gaia_tax.audit_log(actor_subject, action, target_type, target_id, details_json)
                VALUES (%s, 'tax.price_version.publish', 'price_version', %s, %s::jsonb)
                """,
                (actor_ref, f"{sku}:v{next_ver}", json.dumps({"cents": int(draft["cents"]), "effective_at": eff.isoformat()})),
            )
        out = dict(ver_row)
        out["effective_at_tz"] = fmt_dual_tz(ver_row["effective_at"])
        return out

    def resolve(self, sku: str, at_ts: datetime | None = None, require_sale_enabled: bool = True) -> dict[str, Any]:
        ts = at_ts or datetime.now(timezone.utc)
        with system_tx(read_only=True) as conn:
            row = conn.execute(
                """
                SELECT p.sku, p.display_name, p.sale_enabled, v.version_no, v.cents, v.currency,
                       v.months, v.limits_json, v.effective_at, v.published_at
                FROM gaia_tax.price_product p
                JOIN gaia_tax.price_version v ON v.sku = p.sku
                WHERE p.sku = %s AND v.effective_at <= %s
                ORDER BY v.effective_at DESC, v.version_no DESC
                LIMIT 1
                """,
                (sku, ts),
            ).fetchone()
        if not row:
            raise PriceNotPublishedError(f"NO_PUBLISHED_PRICE_FOR_{sku}")
        if require_sale_enabled and not row["sale_enabled"]:
            raise PriceNotPublishedError(f"SALE_DISABLED_FOR_{sku}")
        out = dict(row)
        out["effective_at_tz"] = fmt_dual_tz(row["effective_at"])
        return out

    def create_offer(
        self,
        *,
        org_id: str,
        sku: str,
        idem_key: str,
        terms_hash: str,
        ttl_minutes: int = 15,
        require_sale_enabled: bool = True,
        is_test: bool = False,
    ) -> dict[str, Any]:
        body_hash = compute_body_hash({"org_id": org_id.lower(), "sku": sku, "terms_hash": terms_hash})
        now_utc = datetime.now(timezone.utc)

        with org_tx(org_id) as conn:
            existing = conn.execute(
                "SELECT * FROM gaia_tax.offer WHERE org_id = %s AND idem_key = %s",
                (org_id, idem_key),
            ).fetchone()
            if existing:
                if existing["body_hash"] != body_hash:
                    raise IdempotencyConflictError("OFFER_IDEM_BODY_MISMATCH")
                return dict(existing)

        resolved = self.resolve(sku, at_ts=now_utc, require_sale_enabled=require_sale_enabled)
        offer_id = str(uuid.uuid4())
        expires = now_utc + timedelta(minutes=max(1, ttl_minutes))

        with org_tx(org_id) as conn:
            # Garante concorrencia limpa mesmo em dupla submissao simultanea
            existing = conn.execute(
                "SELECT * FROM gaia_tax.offer WHERE org_id = %s AND idem_key = %s",
                (org_id, idem_key),
            ).fetchone()
            if existing:
                if existing["body_hash"] != body_hash:
                    raise IdempotencyConflictError("OFFER_IDEM_BODY_MISMATCH")
                return dict(existing)

            row = conn.execute(
                """
                INSERT INTO gaia_tax.offer
                    (id, org_id, sku, version_no, amount_cents, currency, terms_hash, created_at, expires_at, idem_key, body_hash, is_test_isolation)
                VALUES
                    (%s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s, %s)
                RETURNING *
                """,
                (
                    offer_id, org_id, sku, resolved["version_no"], resolved["cents"], resolved["currency"],
                    terms_hash, now_utc, expires, idem_key, body_hash, is_test,
                ),
            ).fetchone()
        return dict(row)

    def create_order_from_offer(
        self,
        *,
        org_id: str,
        offer_id: str,
        terms_version: str,
        terms_hash: str,
        terms_accepted: bool,
        idem_key: str,
        adapter: Any,
        environment: str = "test",
        payer_email: str = "",
        is_test: bool = False,
    ) -> dict[str, Any]:
        if not terms_accepted:
            raise OfferExpiredError("TERMS_ACCEPTANCE_REQUIRED")
        if environment not in ("test", "live"):
            raise ValueError("INVALID_ENVIRONMENT")

        body_hash = compute_body_hash({
            "org_id": org_id.lower(),
            "offer_id": offer_id.lower(),
            "terms_version": terms_version,
            "terms_hash": terms_hash,
            "environment": environment,
        })
        now_utc = datetime.now(timezone.utc)

        # Fase 1: registra estado 'creating' atomicamente antes da chamada externa
        with org_tx(org_id) as conn:
            existing = conn.execute(
                "SELECT * FROM gaia_tax.order_map WHERE org_id = %s AND idem_key = %s",
                (org_id, idem_key),
            ).fetchone()
            if existing:
                if existing["body_hash"] != body_hash:
                    raise IdempotencyConflictError("ORDER_IDEM_BODY_MISMATCH")
                return dict(existing)

            offer = conn.execute(
                "SELECT * FROM gaia_tax.offer WHERE id = %s FOR UPDATE",
                (offer_id,),
            ).fetchone()
            if not offer:
                raise OfferExpiredError("OFFER_NOT_FOUND")
            if offer["expires_at"] <= now_utc:
                raise OfferExpiredError("OFFER_EXPIRED")
            if offer["terms_hash"] != terms_hash:
                raise OfferExpiredError("TERMS_HASH_MISMATCH")

            order_id = str(uuid.uuid4())
            ext_ref = f"GTAX-{environment.upper()}-{org_id[:8]}-{uuid.uuid4().hex[:12]}"
            creating = conn.execute(
                """
                INSERT INTO gaia_tax.order_map
                    (id, org_id, offer_id, sku, version_no, amount_cents, currency, environment, provider,
                     collector_id, external_reference, terms_version, terms_hash, terms_accepted_at,
                     idem_key, body_hash, status, subscription_status, is_test_isolation)
                VALUES
                    (%s, %s, %s, %s, %s, %s, %s, %s, 'mercadopago',
                     %s, %s, %s, %s, %s,
                     %s, %s, 'creating', 'none', %s)
                RETURNING *
                """,
                (
                    order_id, org_id, offer_id, offer["sku"], offer["version_no"], offer["amount_cents"], offer["currency"],
                    environment, adapter.expected_collector_id(), ext_ref, terms_version, terms_hash, now_utc,
                    idem_key, body_hash, is_test,
                ),
            ).fetchone()

        # Fase 2: integra provedor fora da transacao de lock no PG
        try:
            prov_res = adapter.create_subscription(
                external_reference=creating["external_reference"],
                sku=creating["sku"],
                amount_cents=int(creating["amount_cents"]),
                currency=creating["currency"],
                idem_key=f"gtax-order-{order_id}",
                payer_email=payer_email,
                environment=environment,
            )
            new_status = "pending_payment"
            raw_sub = str(prov_res.get("subscription_status") or "").strip().lower()
            sub_status = raw_sub if raw_sub in ("none", "authorized", "paused", "cancelled") else "none"
            prov_id = prov_res.get("provider_id")
            plan_id = prov_res.get("provider_plan_id")
            checkout_url = prov_res.get("checkout_url")
            collector_id = str(prov_res.get("collector_id") or creating["collector_id"])
            err_msg = None
        except TimeoutError as exc:
            # Ambiguidade real de timeout: preserva como unknown para reconciliacao posterior
            new_status = "unknown"
            sub_status = "none"
            prov_id = None
            plan_id = None
            checkout_url = None
            collector_id = creating["collector_id"]
            err_msg = sanitize_log_text(exc)
        except Exception as exc:
            new_status = "unknown"
            sub_status = "none"
            prov_id = None
            plan_id = None
            checkout_url = None
            collector_id = creating["collector_id"]
            err_msg = sanitize_log_text(exc)

        with org_tx(org_id) as conn:
            updated = conn.execute(
                """
                UPDATE gaia_tax.order_map
                SET status = %s,
                    subscription_status = %s,
                    provider_id = %s,
                    provider_plan_id = %s,
                    checkout_url = %s,
                    collector_id = %s,
                    updated_at = now()
                WHERE id = %s
                RETURNING *
                """,
                (new_status, sub_status, prov_id, plan_id, checkout_url, collector_id, order_id),
            ).fetchone()
            if err_msg:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.audit_log(org_id, action, target_type, target_id, details_json, is_test_isolation)
                    VALUES (%s, 'tax.order.provider_ambiguous', 'order_map', %s, %s::jsonb, %s)
                    """,
                    (org_id, order_id, json.dumps({"error": err_msg[:240]}), is_test),
                )
        out = dict(updated)
        if err_msg:
            out["provider_error"] = err_msg[:240]
        return out
