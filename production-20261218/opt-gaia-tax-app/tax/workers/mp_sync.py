"""Reconciliador periodico autonomo Mercado Pago para inbox e pedidos live em aberto."""
import json
import sys
from datetime import datetime, timezone
from typing import Any

from tax.billing.mp_reconciler import BillingReconciler, MercadoPagoTaxAdapter
from tax.domain.db import system_tx
from tax.domain.flags import load_flags
from tax.domain.types import sanitize_log_text


def run_reconciliation_cycle() -> dict[str, Any]:
    fl = load_flags()
    if not fl.is_enabled("TAX_SALES"):
        return {"status": "skipped_tax_sales_disabled", "inbox_done": 0, "orders_reconciled": 0}

    adapter = MercadoPagoTaxAdapter()
    reconciler = BillingReconciler()
    collector_id = adapter.expected_collector_id()
    app_id = adapter.expected_application_id()

    inbox_done = 0
    inbox_errors = 0

    with system_tx(read_only=True) as conn:
        pending_inbox = conn.execute(
            """
            SELECT id, environment, topic, resource_id, is_test_isolation
            FROM gaia_tax.inbox
            WHERE state = 'pending' AND is_test_isolation IS FALSE AND attempts < 12
            ORDER BY received_at ASC
            LIMIT 25
            """
        ).fetchall()

    for row in pending_inbox:
        iid = str(row["id"])
        try:
            snap = adapter.fetch_resource_snapshot(
                environment=row["environment"],
                topic=row["topic"],
                resource_id=row["resource_id"],
            )
            if snap is None:
                reconciler._mark_inbox(iid, "pending", "AWAITING_PROVIDER_STATUS")
                continue
            reconciler.reconcile_snapshot(
                inbox_id=iid,
                environment=row["environment"],
                snapshot=snap,
                expected_collector=collector_id,
                expected_app_id=app_id,
                is_test=False,
            )
            inbox_done += 1
        except Exception as exc:
            inbox_errors += 1
            reconciler._mark_inbox(iid, "pending", f"SYNC_ERR:{sanitize_log_text(exc)[:200]}")

    orders_checked = 0
    orders_reconciled = 0

    with system_tx(read_only=True) as conn:
        open_orders = conn.execute("SELECT * FROM gaia_tax.peek_open_live_orders(25)").fetchall()

    cycle_key = datetime.now(timezone.utc).strftime("%Y-%m")
    for ord_row in open_orders:
        orders_checked += 1
        ext_ref = str(ord_row["external_reference"])
        prov_id = str(ord_row["provider_id"] or "")
        try:
            snap = adapter.fetch_resource_snapshot(
                environment="live",
                topic="subscription_preapproval",
                resource_id=prov_id,
                external_reference=ext_ref,
            )
            if not snap:
                continue
            ev_id = f"sync:{ord_row['order_id']}:{cycle_key}:{snap.get('event_type', 'update')}"
            with system_tx() as conn:
                ex = conn.execute(
                    "SELECT id, state FROM gaia_tax.inbox WHERE environment='live' AND provider='mercadopago' AND event_id=%s",
                    (ev_id,),
                ).fetchone()
                if ex and ex["state"] == "done":
                    continue
                if not ex:
                    ex = conn.execute(
                        """
                        INSERT INTO gaia_tax.inbox
                            (environment, provider, event_id, topic, resource_id, signature_valid, state, is_test_isolation)
                        VALUES
                            ('live', 'mercadopago', %s, 'reconciler_poll', %s, true, 'pending', false)
                        RETURNING id, state
                        """,
                        (ev_id, prov_id or ext_ref),
                    ).fetchone()
            reconciler.reconcile_snapshot(
                inbox_id=str(ex["id"]),
                environment="live",
                snapshot=snap,
                expected_collector=collector_id,
                expected_app_id=app_id,
                is_test=False,
            )
            orders_reconciled += 1
        except Exception:
            continue

    return {
        "status": "ok",
        "inbox_checked": len(pending_inbox),
        "inbox_done": inbox_done,
        "inbox_errors": inbox_errors,
        "orders_checked": orders_checked,
        "orders_reconciled": orders_reconciled,
    }


if __name__ == "__main__":
    print(json.dumps(run_reconciliation_cycle(), ensure_ascii=False))
    sys.exit(0)
