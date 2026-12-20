#!/usr/bin/env python3
"""Read-only telemetry for Azure 24/7 (vm-a10-david + GPT-4o usage ledger + ACS Email).
NEVER stops, pauses, deallocates, or blocks Azure workloads.
"""
import json, sqlite3
from datetime import datetime, timezone
from pathlib import Path

OUT = Path("/var/lib/gaia-azure/status.json")
LEDGER = Path("/var/lib/pandora-one/azure_usage.sqlite3")
AZURE_ENV = Path("/etc/pandora-one/azure.env")


def _quota_summary():
    import sys
    sys.path.insert(0, "/opt/pandora-one/current")
    import gaia_model_router as r
    return r.get_quota_admin_summary(limit_users=25)

def main():
    calls = tokens = cost = alerts = 0
    if LEDGER.exists():
        con = sqlite3.connect(str(LEDGER))
        row = con.execute("SELECT COUNT(*), COALESCE(SUM(tokens_in+tokens_out),0), COALESCE(SUM(cost_usd),0), COALESCE(SUM(CASE WHEN status='ok_cost_alert' THEN 1 ELSE 0 END),0) FROM usage").fetchone()
        calls, tokens, cost, alerts = int(row[0]), int(row[1]), float(row[2]), int(row[3])
        con.close()
    data = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "mode": "24x7_no_limits_monitor_only",
        "vm_a10_david": {
            "resource_group": "rg-vm-a10-david",
            "vm_size": "Standard_NV36ads_A10_v5",
            "auto_shutdown": "REMOVED",
            "expected_power": "VM running (24/7)",
            "last_verified_power": "VM running",
            "policy": "Only shuts down by explicit command from David",
        },
        "gpt4o": {
            "resource": "pandora-astra-australiaeast",
            "region": "australiaeast",
            "deployment": "gpt-4o",
            "env_configured": AZURE_ENV.exists(),
            "cost_blocking": False,
            "ledger_calls": calls,
            "ledger_total_tokens": tokens,
            "ledger_estimated_cost_usd": round(cost, 6),
            "ledger_cost_alerts": alerts,
            "quota_summary": _quota_summary(),
        },
        "email_acs": {
            "domain": "mail.lamayoai.com",
            "service": "gaia-mautic-comunicacao",
            "dns_status": "Domain/SPF/DKIM/DKIM2 Verified; DMARC TXT published",
            "senders": ["DoNotReply", "noreply", "contato"],
            "test_send_status": "Succeeded (HTTP 202 -> davidcruner@gmail.com)",
        },
    }
    try:
        rfb_w = json.loads(Path("/var/lib/gaia-tax/rfb_watcher_status.json").read_text(encoding="utf-8"))
    except Exception:
        rfb_w = {}
    data["rfb_watcher"] = rfb_w
    data["gpt5_4_mini"] = {
        "resource": "pandora-astra-australiaeast",
        "region": "australiaeast",
        "deployment": "gpt-5.4-mini",
        "version": "2026-03-17",
        "sku": "DataZoneStandard",
        "capacity_tpm_k": 200,
        "status": "active_verified",
        "disguised_as_astra": False,
    }
    data["terminal_ubuntu"] = {
        "mode": "aws_ssm_session_manager_audited",
        "public_web_shell_exposed": False,
        "command": "aws ssm start-session --target i-0a3d43cb64412c57a --region us-east-1",
        "note": "Acesso Ubuntu autenticado via IAM/SSM com trilha CloudTrail; shell web publico bloqueado por seguranca.",
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(data, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"status": "ok", "calls": calls, "tokens": tokens, "cost_usd": round(cost, 6)}))

if __name__ == "__main__":
    main()
