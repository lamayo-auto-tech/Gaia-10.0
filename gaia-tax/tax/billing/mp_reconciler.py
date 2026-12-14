"""Adaptador isolado Mercado Pago para GAIA TAX (HMAC constante, inbox/outbox e ciclo de vida)."""
import hashlib
import hmac
import json
import os
import urllib.error
import urllib.parse
import urllib.request
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

from tax.domain.db import org_tx, system_tx
from tax.domain.types import sanitize_log_text


class WebhookAuthError(PermissionError):
    """Assinatura x-signature ausente ou invalida."""


class CollectorMismatchError(ValueError):
    """Collector ou application_id do provedor nao corresponde a conta configurada."""


class MercadoPagoTaxAdapter:
    """Encapsula comunicacao Mercado Pago preservando o legado GAIA-NEMISIS intocado."""

    def __init__(self, env_path: str | None = None):
        self.env_path = Path(env_path or os.environ.get("GAIA_MP_ENV_FILE", "/etc/gaia/secrets/mercadopago.env"))
        self._cfg: dict[str, str] | None = None

    def _load_cfg(self) -> dict[str, str]:
        if self._cfg is not None:
            return self._cfg
        cfg: dict[str, str] = {}
        if self.env_path.is_file():
            for line in self.env_path.read_text(encoding="utf-8", errors="replace").splitlines():
                s = line.strip()
                if not s or s.startswith("#") or "=" not in s:
                    continue
                k, v = s.split("=", 1)
                cfg[k.strip()] = v.strip().strip('"').strip("'")
        self._cfg = cfg
        return cfg

    def expected_collector_id(self) -> str:
        cfg = self._load_cfg()
        return str(os.environ.get("GAIA_TAX_MP_COLLECTOR_ID") or cfg.get("MERCADO_PAGO_USER_ID") or "studio_legacy_unset")

    def expected_application_id(self) -> str:
        cfg = self._load_cfg()
        return str(os.environ.get("GAIA_TAX_MP_APP_ID") or cfg.get("MERCADO_PAGO_APPLICATION_ID") or "")

    def webhook_secret(self, override_secret: str | None = None) -> str:
        if override_secret is not None:
            return override_secret
        cfg = self._load_cfg()
        return str(os.environ.get("GAIA_TAX_MP_WEBHOOK_SECRET") or cfg.get("MERCADO_PAGO_WEBHOOK_SECRET") or "")

    def webhook_secret_for_env(self, environment: str = "live", override_secret: str | None = None) -> str:
        if override_secret is not None:
            return override_secret
        if type(self).webhook_secret is not MercadoPagoTaxAdapter.webhook_secret:
            return self.webhook_secret(override_secret)
        cfg = self._load_cfg()
        if environment == "test":
            test_sec = os.environ.get("GAIA_TAX_MP_WEBHOOK_SECRET_TEST") or cfg.get("MERCADO_PAGO_WEBHOOK_SECRET_TEST") or ""
            if test_sec:
                return str(test_sec)
        return self.webhook_secret(None)

    def _access_token(self, environment: str = "live") -> str:
        cfg = self._load_cfg()
        tok_key = "MERCADO_PAGO_TEST_ACCESS_TOKEN" if environment == "test" else "MERCADO_PAGO_ACCESS_TOKEN"
        token = os.environ.get(tok_key) or cfg.get(tok_key) or ""
        if not token and environment == "test":
            # Em ambiente sandbox/homologacao, fallback controlado apenas se token dedicado de teste nao existir
            token = os.environ.get("MERCADO_PAGO_ACCESS_TOKEN") or cfg.get("MERCADO_PAGO_ACCESS_TOKEN") or ""
        return str(token).strip()

    def _mp_get(self, path_and_query: str, *, environment: str = "live") -> dict[str, Any]:
        token = self._access_token(environment)
        if not token:
            raise RuntimeError(f"MISSING_MP_TOKEN:{environment}")
        req = urllib.request.Request(
            f"https://api.mercadopago.com{path_and_query}",
            headers={"Authorization": f"Bearer {token}", "Accept": "application/json"},
            method="GET",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                return json.load(resp)
        except urllib.error.HTTPError as he:
            body = he.read(2048).decode("utf-8", errors="replace")
            raise RuntimeError(f"MP_GET_HTTP_{he.code}:{sanitize_log_text(body[:180])}") from he

    def _normalize_preapproval(self, data: dict[str, Any], *, environment: str) -> dict[str, Any] | None:
        raw_status = str(data.get("status") or "").strip().lower()
        if raw_status == "authorized":
            ev_type = "payment_approved"
        elif raw_status == "paused":
            ev_type = "renewal_failed"
        elif raw_status in ("cancelled", "canceled"):
            ev_type = "subscription_cancelled"
        else:
            return None
        ar = data.get("auto_recurring") or {}
        amt_raw = ar.get("transaction_amount")
        snap: dict[str, Any] = {
            "event_type": ev_type,
            "provider_id": str(data.get("id") or ""),
            "external_reference": str(data.get("external_reference") or ""),
            "collector_id": str(data.get("collector_id") or self.expected_collector_id()),
            "application_id": str(data.get("application_id") or self.expected_application_id()),
            "environment": environment,
            "currency": str(ar.get("currency_id") or "BRL"),
        }
        if amt_raw is not None:
            snap["amount_cents"] = int(round(float(amt_raw) * 100))
        if data.get("next_payment_date"):
            snap["valid_until"] = str(data["next_payment_date"])
        return snap

    def _normalize_payment(self, data: dict[str, Any], *, environment: str) -> dict[str, Any] | None:
        raw_status = str(data.get("status") or "").strip().lower()
        mapping = {
            "approved": "payment_approved",
            "refunded": "refunded",
            "charged_back": "chargeback",
            "in_mediation": "disputed",
        }
        ev_type = mapping.get(raw_status)
        if not ev_type:
            return None
        snap: dict[str, Any] = {
            "event_type": ev_type,
            "provider_id": str(data.get("preapproval_id") or data.get("id") or ""),
            "external_reference": str(data.get("external_reference") or ""),
            "collector_id": str(data.get("collector_id") or self.expected_collector_id()),
            "application_id": str(self.expected_application_id()),
            "environment": environment,
            "currency": str(data.get("currency_id") or "BRL"),
        }
        if data.get("transaction_amount") is not None:
            snap["amount_cents"] = int(round(float(data["transaction_amount"]) * 100))
        return snap

    def fetch_resource_snapshot(
        self,
        *,
        environment: str,
        topic: str,
        resource_id: str,
        external_reference: str = "",
    ) -> dict[str, Any] | None:
        rid = urllib.parse.quote(str(resource_id or "").strip(), safe="")
        tlow = (topic or "").lower()
        if rid:
            if "preapproval" in tlow or "subscription" in tlow:
                return self._normalize_preapproval(self._mp_get(f"/preapproval/{rid}", environment=environment), environment=environment)
            try:
                return self._normalize_payment(self._mp_get(f"/v1/payments/{rid}", environment=environment), environment=environment)
            except Exception:
                return self._normalize_preapproval(self._mp_get(f"/preapproval/{rid}", environment=environment), environment=environment)
        if external_reference:
            return self.search_preapproval_by_external_reference(environment=environment, external_reference=external_reference)
        return None

    def search_preapproval_by_external_reference(
        self,
        *,
        environment: str,
        external_reference: str,
    ) -> dict[str, Any] | None:
        ext_q = urllib.parse.quote(external_reference, safe="")
        res = self._mp_get(f"/preapproval/search?external_reference={ext_q}&limit=3", environment=environment)
        items = res.get("results") or []
        if not items:
            return None
        for item in items:
            snap = self._normalize_preapproval(item, environment=environment)
            if snap:
                return snap
        return None

    def verify_webhook_signature(
        self,
        *,
        x_signature: str | None,
        x_request_id: str | None,
        data_id: str,
        secret: str | None = None,
        environment: str = "live",
    ) -> bool:
        """Verifica HMAC-SHA256 em tempo constante usando id bruto ou lowercase (Mercado Pago)."""
        sec = self.webhook_secret_for_env(environment, secret)
        if not sec or not x_signature or not x_request_id:
            return False
        ts_val = ""
        v1_val = ""
        for part in str(x_signature).split(","):
            kv = part.strip().split("=", 1)
            if len(kv) != 2:
                continue
            if kv[0].strip() == "ts":
                ts_val = kv[1].strip()
            elif kv[0].strip() == "v1":
                v1_val = kv[1].strip().lower()
        if not ts_val or not v1_val:
            return False
        candidates = [f"id:{data_id};request-id:{x_request_id};ts:{ts_val};"]
        if data_id.lower() != data_id:
            candidates.append(f"id:{data_id.lower()};request-id:{x_request_id};ts:{ts_val};")
        return any(
            hmac.compare_digest(
                hmac.new(sec.encode("utf-8"), m.encode("utf-8"), hashlib.sha256).hexdigest().lower(),
                v1_val,
            )
            for m in candidates
        )

    def create_subscription(
        self,
        *,
        external_reference: str,
        sku: str,
        amount_cents: int,
        currency: str,
        idem_key: str,
        payer_email: str = "",
        environment: str = "test",
    ) -> dict[str, Any]:
        """Cria checkout/preapproval no Mercado Pago mantendo segregacao test/live e RETURN dedicado."""
        token = self._access_token(environment)
        if not token:
            raise RuntimeError(f"MISSING_MP_TOKEN:{environment}")
        collector = self.expected_collector_id()
        if collector == "studio_legacy_unset":
            raise RuntimeError("MISSING_MP_COLLECTOR_ID")

        clean_email = (payer_email or "").strip().lower() or "clientes@lamayoai.com"
        payload = {
            "reason": f"GAIA TAX {sku}",
            "external_reference": external_reference,
            "payer_email": clean_email,
            "back_url": "https://gaia.lamayoai.com/tax/retorno",
            "auto_recurring": {
                "frequency": 1,
                "frequency_type": "months",
                "transaction_amount": round(amount_cents / 100.0, 2),
                "currency_id": currency,
            },
            "status": "pending",
        }
        req = urllib.request.Request(
            "https://api.mercadopago.com/preapproval",
            data=json.dumps(payload).encode("utf-8"),
            headers={
                "Authorization": f"Bearer {token}",
                "Content-Type": "application/json",
                "X-Idempotency-Key": idem_key,
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.load(resp)
        except urllib.error.HTTPError as he:
            body = he.read(4096).decode("utf-8", errors="replace")
            raise RuntimeError(f"MP_HTTP_{he.code}:{sanitize_log_text(body[:240])}") from he

        resp_collector = str(data.get("collector_id") or collector)
        if resp_collector != collector:
            raise CollectorMismatchError(f"COLLECTOR_MISMATCH:{resp_collector}!={collector}")
        raw_mp_sub = str(data.get("status") or "").strip().lower()
        return {
            "provider_id": str(data.get("id") or ""),
            "provider_plan_id": str(data.get("preapproval_plan_id") or ""),
            "checkout_url": str((data.get("sandbox_init_point") or data.get("init_point") or "") if environment == "test" else (data.get("init_point") or "")),
            "collector_id": resp_collector,
            "subscription_status": raw_mp_sub if raw_mp_sub in ("none", "authorized", "paused", "cancelled") else "none",
        }

    def cancel_remote_subscription(self, *, provider_id: str, environment: str = "live") -> dict[str, Any]:
        """Cancela preapproval remoto no Mercado Pago (PUT /preapproval/{id} status=cancelled)."""
        token = self._access_token(environment)
        if not token or not provider_id:
            return {"remote_cancelled": False, "reason": "missing_token_or_provider_id"}
        pid = urllib.parse.quote(str(provider_id).strip(), safe="")
        req = urllib.request.Request(
            f"https://api.mercadopago.com/preapproval/{pid}",
            data=b'{"status":"cancelled"}',
            headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json"},
            method="PUT",
        )
        try:
            with urllib.request.urlopen(req, timeout=12) as resp:
                data = json.load(resp)
            return {"remote_cancelled": True, "provider_status": str(data.get("status") or "")}
        except urllib.error.HTTPError as he:
            err_b = he.read(1024).decode("utf-8", errors="replace").replace(token, "[REDACTED]")
            return {"remote_cancelled": False, "reason": f"MP_CANCEL_HTTP_{he.code}:{sanitize_log_text(err_b[:160])}"}
        except Exception as exc:
            return {"remote_cancelled": False, "reason": sanitize_log_text(str(exc).replace(token, "[REDACTED]"))[:160]}


def _compute_cycle_key(dt: datetime) -> str:
    return dt.astimezone(timezone.utc).strftime("%Y-%m")


class BillingReconciler:
    """Processa eventos webhook/reconciliacao de forma idempotente mantendo ordem temporal."""

    def ingest_webhook(
        self,
        *,
        environment: str,
        event_id: str,
        topic: str,
        resource_id: str,
        x_signature: str | None,
        x_request_id: str | None,
        adapter: MercadoPagoTaxAdapter,
        secret_override: str | None = None,
        provider_snapshot: dict[str, Any] | None = None,
        sales_enabled: bool = False,
        is_test: bool = False,
    ) -> dict[str, Any]:
        if environment not in ("test", "live"):
            raise ValueError("INVALID_ENVIRONMENT")

        sig_ok = adapter.verify_webhook_signature(
            x_signature=x_signature,
            x_request_id=x_request_id,
            data_id=str(resource_id),
            secret=secret_override,
            environment=environment,
        )
        if not sig_ok:
            # Registra tentativa rejeitada sem abrir pedido
            with system_tx() as conn:
                conn.execute(
                    """
                    INSERT INTO gaia_tax.audit_log(action, target_type, target_id, details_json, is_test_isolation)
                    VALUES ('tax.webhook.rejected_signature', 'inbox', %s, %s::jsonb, %s)
                    """,
                    (event_id, json.dumps({"environment": environment, "topic": topic}), is_test),
                )
            raise WebhookAuthError("INVALID_WEBHOOK_SIGNATURE")

        initial_state = "ignored_test_mode" if (environment == "live" and not sales_enabled) else "pending"
        # Insere evento bruto na inbox garantindo deduplicacao atomica
        with system_tx() as conn:
            existing = conn.execute(
                """
                SELECT * FROM gaia_tax.inbox
                WHERE environment = %s AND provider = 'mercadopago' AND event_id = %s
                """,
                (environment, event_id),
            ).fetchone()
            if existing and existing["state"] in ("done", "ignored_test_mode"):
                return {"deduplicated": True, "inbox_id": str(existing["id"]), "state": existing["state"]}

            if not existing:
                row = conn.execute(
                    """
                    INSERT INTO gaia_tax.inbox
                        (environment, provider, event_id, topic, resource_id, signature_valid, state, is_test_isolation)
                    VALUES
                        (%s, 'mercadopago', %s, %s, %s, true, %s, %s)
                    RETURNING *
                    """,
                    (environment, event_id, topic, str(resource_id), initial_state, is_test),
                ).fetchone()
            else:
                row = existing

        if initial_state == "ignored_test_mode":
            return {"deduplicated": False, "inbox_id": str(row["id"]), "state": "ignored_test_mode"}

        if provider_snapshot is None:
            if not is_test:
                try:
                    provider_snapshot = adapter.fetch_resource_snapshot(
                        environment=environment,
                        topic=topic,
                        resource_id=str(resource_id),
                    )
                except Exception as exc:
                    self._mark_inbox(str(row["id"]), "pending", f"FETCH_DEFERRED:{sanitize_log_text(exc)[:180]}")
                    return {"deduplicated": False, "inbox_id": str(row["id"]), "state": "pending"}
            if provider_snapshot is None:
                return {"deduplicated": False, "inbox_id": str(row["id"]), "state": "pending"}

        return self.reconcile_snapshot(
            inbox_id=str(row["id"]),
            environment=environment,
            snapshot=provider_snapshot,
            expected_collector=adapter.expected_collector_id(),
            expected_app_id=adapter.expected_application_id(),
            is_test=is_test,
        )

    def reconcile_snapshot(
        self,
        *,
        inbox_id: str,
        environment: str,
        snapshot: dict[str, Any],
        expected_collector: str,
        expected_app_id: str = "",
        is_test: bool = False,
    ) -> dict[str, Any]:
        ext_ref = str(snapshot.get("external_reference") or "")
        prov_id = str(snapshot.get("provider_id") or snapshot.get("id") or "")
        snap_collector = str(snapshot.get("collector_id") or "")
        snap_app = str(snapshot.get("application_id") or "")
        snap_env = str(snapshot.get("environment") or environment)

        if snap_collector and snap_collector != expected_collector:
            self._mark_inbox(inbox_id, "review_required", f"COLLECTOR_MISMATCH:{snap_collector}")
            raise CollectorMismatchError("COLLECTOR_MISMATCH")
        if expected_app_id and snap_app and snap_app != expected_app_id:
            self._mark_inbox(inbox_id, "review_required", f"APP_MISMATCH:{snap_app}")
            raise CollectorMismatchError("APPLICATION_MISMATCH")
        if snap_env != environment:
            self._mark_inbox(inbox_id, "review_required", f"ENV_MISMATCH:{snap_env}!={environment}")
            raise ValueError("ENVIRONMENT_ISOLATION_VIOLATION")

        with system_tx(read_only=True) as conn:
            resolved = conn.execute(
                "SELECT org_id, order_id FROM gaia_tax.resolve_order_org(%s, %s, %s)",
                (environment, prov_id or None, ext_ref or None),
            ).fetchone()
        if not resolved or not resolved["org_id"]:
            self._mark_inbox(inbox_id, "review_required", "ORDER_NOT_FOUND")
            raise ValueError("ORDER_NOT_FOUND")

        org_id = str(resolved["org_id"])
        order_id = str(resolved["order_id"])
        ev_type = str(snapshot.get("event_type") or "payment_updated").lower()
        now_utc = datetime.now(timezone.utc)

        with org_tx(org_id) as conn:
            order = conn.execute("SELECT * FROM gaia_tax.order_map WHERE id = %s FOR UPDATE", (order_id,)).fetchone()
            limits_row = conn.execute(
                "SELECT limits_json FROM gaia_tax.price_version WHERE sku = %s AND version_no = %s",
                (order["sku"], order["version_no"]),
            ).fetchone()
            limits_json = (limits_row["limits_json"] if limits_row else {}) or {}

            amount_cents = int(order["amount_cents"])
            snap_amount = int(snapshot.get("amount_cents", amount_cents))
            snap_curr = str(snapshot.get("currency", order["currency"]))
            if snap_amount != amount_cents or snap_curr != order["currency"]:
                raise ValueError(f"AMOUNT_OR_CURRENCY_MISMATCH:{snap_amount}/{snap_curr}")

            cycle_key = str(snapshot.get("cycle_key") or _compute_cycle_key(now_utc))
            valid_from = snapshot.get("valid_from") or now_utc
            valid_until = snapshot.get("valid_until") or (valid_from + timedelta(days=30))
            if isinstance(valid_from, str):
                valid_from = datetime.fromisoformat(valid_from.replace("Z", "+00:00"))
            if isinstance(valid_until, str):
                valid_until = datetime.fromisoformat(valid_until.replace("Z", "+00:00"))

            cur_status = order["status"]
            new_status = cur_status
            sub_status = order["subscription_status"]
            refunded_cents = int(order["refunded_cents"])
            net_cents = int(order["net_cents"])
            cancel_protocol = order["cancel_protocol"]

            if ev_type in ("payment_approved", "approved"):
                # Ignora regressao se ja cancelado explicitamente ou ja em ciclo posterior (out-of-order)
                if cur_status == "cancelled" and not snapshot.get("reactivate"):
                    new_status = "cancelled"
                else:
                    new_status = "active"
                    sub_status = "authorized"
                    net_cents = amount_cents
                    conn.execute(
                        """
                        INSERT INTO gaia_tax.entitlements
                            (org_id, order_id, contract_ref, sku, cycle_key, limits_json, status, valid_from, valid_until, is_test_isolation)
                        VALUES
                            (%s, %s, %s, %s, %s, %s::jsonb, 'active', %s, %s, %s)
                        ON CONFLICT (org_id, contract_ref, sku, cycle_key) DO UPDATE
                           SET status = CASE
                               WHEN gaia_tax.entitlements.status IN ('cancelled','expired') THEN gaia_tax.entitlements.status
                               ELSE 'active'
                           END,
                           valid_until = GREATEST(gaia_tax.entitlements.valid_until, EXCLUDED.valid_until),
                           updated_at = now()
                        """,
                        (org_id, order_id, order["external_reference"], order["sku"], cycle_key, json.dumps(limits_json), valid_from, valid_until, is_test),
                    )
                    conn.execute(
                        """
                        INSERT INTO gaia_tax.outbox(org_id, topic, idem_key, payload_json, is_test_isolation)
                        VALUES (%s, 'tax.subscription.activated', %s, %s::jsonb, %s)
                        ON CONFLICT (idem_key) DO NOTHING
                        """,
                        (org_id, f"act:{order_id}:{cycle_key}", json.dumps({"sku": order["sku"], "cycle_key": cycle_key}), is_test),
                    )
            elif ev_type == "renewal_succeeded":
                new_status = "active"
                sub_status = "authorized"
                net_cents += amount_cents
                conn.execute(
                    """
                    INSERT INTO gaia_tax.entitlements
                        (org_id, order_id, contract_ref, sku, cycle_key, limits_json, status, valid_from, valid_until, is_test_isolation)
                    VALUES
                        (%s, %s, %s, %s, %s, %s::jsonb, 'active', %s, %s, %s)
                    ON CONFLICT (org_id, contract_ref, sku, cycle_key) DO UPDATE
                       SET valid_until = GREATEST(gaia_tax.entitlements.valid_until, EXCLUDED.valid_until),
                           updated_at = now()
                    """,
                    (org_id, order_id, order["external_reference"], order["sku"], cycle_key, json.dumps(limits_json), valid_from, valid_until, is_test),
                )
            elif ev_type in ("partial_refund", "refunded_partial"):
                ref_delta = int(snapshot.get("refund_delta_cents") or 0)
                refunded_cents += max(0, ref_delta)
                net_cents = max(0, net_cents - max(0, ref_delta))
                new_status = "refunded" if refunded_cents >= amount_cents else "partial_refunded"
                if new_status == "refunded":
                    conn.execute(
                        "UPDATE gaia_tax.entitlements SET status = 'cancelled', updated_at = now() WHERE order_id = %s",
                        (order_id,),
                    )
            elif ev_type in ("refunded", "refunded_full"):
                refunded_cents = amount_cents
                net_cents = 0
                new_status = "refunded"
                sub_status = "cancelled"
                conn.execute(
                    "UPDATE gaia_tax.entitlements SET status = 'cancelled', updated_at = now() WHERE order_id = %s",
                    (order_id,),
                )
            elif ev_type in ("chargeback", "disputed"):
                new_status = "chargeback" if ev_type == "chargeback" else "disputed"
                conn.execute(
                    "UPDATE gaia_tax.entitlements SET status = 'suspended_dispute', updated_at = now() WHERE order_id = %s AND status = 'active'",
                    (order_id,),
                )
            elif ev_type == "chargeback_reversed":
                if cur_status in ("chargeback", "disputed"):
                    new_status = "active"
                    conn.execute(
                        "UPDATE gaia_tax.entitlements SET status = 'active', updated_at = now() WHERE order_id = %s AND status = 'suspended_dispute'",
                        (order_id,),
                    )
            elif ev_type == "subscription_cancelled":
                new_status = "cancelled"
                sub_status = "cancelled"
                cancel_protocol = cancel_protocol or f"CANC-{order_id[:8].upper()}-{uuid.uuid4().hex[:6].upper()}"
                # Mantem acesso ate fim do periodo ja pago (valid_until intacto)
            elif ev_type == "renewal_failed":
                sub_status = "paused"
                conn.execute(
                    "UPDATE gaia_tax.entitlements SET status = 'expired', updated_at = now() WHERE order_id = %s AND valid_until <= now()",
                    (order_id,),
                )

            conn.execute(
                """
                UPDATE gaia_tax.order_map
                SET status = %s,
                    subscription_status = %s,
                    current_cycle_key = COALESCE(%s, current_cycle_key),
                    paid_until = CASE WHEN %s = 'active' THEN GREATEST(COALESCE(paid_until, %s), %s) ELSE paid_until END,
                    cancel_protocol = COALESCE(%s, cancel_protocol),
                    net_cents = %s,
                    refunded_cents = %s,
                    updated_at = now()
                WHERE id = %s
                """,
                (
                    new_status, sub_status, cycle_key, new_status, valid_until, valid_until,
                    cancel_protocol, net_cents, refunded_cents, order_id,
                ),
            )
            conn.execute(
                """
                INSERT INTO gaia_tax.audit_log(org_id, action, target_type, target_id, details_json, is_test_isolation)
                VALUES (%s, %s, 'order_map', %s, %s::jsonb, %s)
                """,
                (org_id, f"tax.reconcile.{ev_type}", order_id, json.dumps({"new_status": new_status, "cycle_key": cycle_key}), is_test),
            )

        self._mark_inbox(inbox_id, "done", None)
        return {"deduplicated": False, "inbox_id": inbox_id, "state": "done", "order_id": order_id, "order_status": new_status}

    def _mark_inbox(self, inbox_id: str, state: str, err: str | None) -> None:
        with system_tx() as conn:
            conn.execute(
                """
                UPDATE gaia_tax.inbox
                SET state = %s, last_error = %s, attempts = attempts + 1, processed_at = now()
                WHERE id = %s
                """,
                (state, (err[:300] if err else None), inbox_id),
            )

    def cancel_subscription(
        self,
        *,
        org_id: str,
        order_id: str,
        actor_subject: str,
        adapter: MercadoPagoTaxAdapter | None = None,
        is_test: bool = False,
    ) -> dict[str, Any]:
        with org_tx(org_id) as conn:
            order = conn.execute("SELECT * FROM gaia_tax.order_map WHERE id = %s FOR UPDATE", (order_id,)).fetchone()
            if not order:
                raise ValueError("ORDER_NOT_FOUND")
            protocol = order["cancel_protocol"] or f"CANC-{order_id[:8].upper()}-{uuid.uuid4().hex[:6].upper()}"
            prov_id = str(order.get("provider_id") or "").strip()
            env_name = str(order.get("environment") or "live")

        remote_info: dict[str, Any] = {"remote_cancelled": False, "skipped": True}
        if not is_test and adapter is not None and prov_id:
            remote_info = adapter.cancel_remote_subscription(provider_id=prov_id, environment=env_name)

        with org_tx(org_id) as conn:
            updated = conn.execute(
                """
                UPDATE gaia_tax.order_map
                SET status = 'cancelled', subscription_status = 'cancelled', cancel_protocol = %s, updated_at = now()
                WHERE id = %s
                RETURNING *
                """,
                (protocol, order_id),
            ).fetchone()
            conn.execute(
                """
                INSERT INTO gaia_tax.outbox(org_id, topic, idem_key, payload_json, is_test_isolation)
                VALUES (%s, 'tax.subscription.cancelled', %s, %s::jsonb, %s)
                ON CONFLICT (idem_key) DO NOTHING
                """,
                (org_id, f"canc:{order_id}:{protocol}", json.dumps({"cancel_protocol": protocol, "remote": remote_info}), is_test),
            )
            conn.execute(
                """
                INSERT INTO gaia_tax.audit_log(org_id, actor_subject, action, target_type, target_id, details_json, is_test_isolation)
                VALUES (%s, %s, 'tax.subscription.cancel', 'order_map', %s, %s::jsonb, %s)
                """,
                (org_id, actor_subject, order_id, json.dumps({"cancel_protocol": protocol, "remote": remote_info}), is_test),
            )
        out = dict(updated)
        out["remote_cancel"] = remote_info
        return out
