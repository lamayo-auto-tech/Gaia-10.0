#!/usr/bin/env python3
"""Read-only watcher for the 3 official Receita Federal RTC GitHub repositories.
NEVER modifies code, NEVER pulls, NEVER restarts production engines.
"""
import json
import subprocess
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

OUT = Path("/var/lib/gaia-tax/rfb_watcher_status.json")
REPOS = [
    {
        "key": "regular",
        "label": "RTC Regime Regular",
        "github": "ReceitaFederal/calculadora-rtc-regime-regular",
        "pinned_version": "1.7.3",
        "pinned_commit": "0d4b073",
        "local_dir": "/opt/gaia-tax/upstream/regular",
    },
    {
        "key": "simples",
        "label": "RTC Simples Nacional",
        "github": "ReceitaFederal/calculadora-rtc-simples-nacional",
        "pinned_version": "1.0.2",
        "pinned_commit": "a926d5a",
        "local_dir": "/opt/gaia-tax/upstream/simples",
    },
    {
        "key": "danfse",
        "label": "DANFSe PDF Generator",
        "github": "ReceitaFederal/calculadora-rtc-gerador-danfse",
        "pinned_version": "1.0.0",
        "pinned_commit": "8d79e6b",
        "local_dir": "/opt/gaia-tax/upstream/danfse",
    },
]


def _gh_json(url: str):
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "gaia-tax-rfb-watcher/1.0", "Accept": "application/vnd.github+json"},
    )
    with urllib.request.urlopen(req, timeout=15) as r:
        return json.loads(r.read().decode("utf-8"))


def _local_head(local_dir: str) -> str:
    try:
        return subprocess.check_output(
            ["git", "-C", local_dir, "rev-parse", "--short", "HEAD"], text=True, timeout=5
        ).strip()
    except Exception:
        return ""


def main():
    results = []
    updates_available = 0
    for repo in REPOS:
        entry = {
            "key": repo["key"],
            "label": repo["label"],
            "github": repo["github"],
            "pinned_version": repo["pinned_version"],
            "pinned_commit": repo["pinned_commit"],
            "local_head": _local_head(repo["local_dir"]),
            "remote_head": None,
            "latest_release": None,
            "update_available": False,
            "auto_upgrade": False,
            "error": None,
        }
        try:
            commits = _gh_json(f"https://api.github.com/repos/{repo['github']}/commits?per_page=1")
            if isinstance(commits, list) and commits:
                sha = (commits[0].get("sha") or "")[:7]
                entry["remote_head"] = sha
                entry["remote_commit_date"] = (
                    ((commits[0].get("commit") or {}).get("committer") or {}).get("date")
                )
        except Exception as e:
            entry["error"] = f"commits:{type(e).__name__}"
        try:
            rel = _gh_json(f"https://api.github.com/repos/{repo['github']}/releases/latest")
            entry["latest_release"] = rel.get("tag_name")
        except Exception:
            try:
                tags = _gh_json(f"https://api.github.com/repos/{repo['github']}/tags?per_page=1")
                if isinstance(tags, list) and tags:
                    entry["latest_release"] = tags[0].get("name")
            except Exception:
                pass
        if entry["remote_head"] and entry["local_head"] and entry["remote_head"] != entry["local_head"]:
            entry["update_available"] = True
            updates_available += 1
        results.append(entry)

    payload = {
        "updated_at": datetime.now(timezone.utc).isoformat(),
        "mode": "read_only_alert_no_auto_upgrade",
        "repos_checked": len(results),
        "updates_available": updates_available,
        "repos": results,
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps({"status": "ok", "repos": len(results), "updates_available": updates_available}))


if __name__ == "__main__":
    main()
