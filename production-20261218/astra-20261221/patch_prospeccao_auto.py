#!/usr/bin/env python3
"""Automacao prospeccao Gaia 2026-12-22 (ordem David): enriquecimento CNPJ
publico + MX + supressao + metricas + destaque Astra no feeder Mautic,
e markup Bing nas fontes. Idempotente."""
import pathlib, re

FEEDER = pathlib.Path("/opt/gaia-marketing/gaia_mautic_daily_feeder.py")
SOURCES = pathlib.Path("/opt/gaia-tax/app/tax/prospecting/sources.py")

s = FEEDER.read_text(encoding="utf-8")
if "PROSP_AUTO_20261222" not in s:
    # imports
    s = s.replace("import subprocess\n", "import subprocess\nimport socket\nimport time\n", 1)
    s = s.replace('MAX_GH_PER_QUERY = int(os.environ.get("GAIA_FEEDER_MAX_GH", "25"))',
                  'MAX_GH_PER_QUERY = int(os.environ.get("GAIA_FEEDER_MAX_GH", "25"))\n'
                  'MAX_CNPJ_PER_RUN = int(os.environ.get("GAIA_FEEDER_MAX_CNPJ", "120"))  # PROSP_AUTO_20261222', 1)

    helpers = '''
# PROSP_AUTO_20261222 — enriquecimento automatico continuo (sistema Gaia)
_MX_CACHE: dict[str, bool] = {}

def _mx_ok(domain: str) -> bool:
    domain = domain.strip().lower()
    if domain in _MX_CACHE:
        return _MX_CACHE[domain]
    ok = False
    try:
        r = subprocess.run(["host", "-t", "MX", domain], capture_output=True, text=True, timeout=6)
        ok = "mail is handled" in (r.stdout or "")
        if not ok:
            socket.gethostbyname(domain)
            ok = True  # dominio resolve; MX ausente nao bloqueia sozinho
    except Exception:
        ok = False
    _MX_CACHE[domain] = ok
    return ok

def _cnpj_public_email(cnpj: str) -> tuple[str | None, str]:
    """E-mail corporativo do cadastro publico do CNPJ (Receita via APIs publicas)."""
    dig = re.sub(r"\\D", "", cnpj or "")
    if len(dig) != 14:
        return None, "cnpj_invalido"
    for url, method in ((f"https://brasilapi.com.br/api/cnpj/v1/{dig}", "cnpj_brasilapi"),
                        (f"https://publica.cnpj.ws/cnpj/{dig}", "cnpj_ws")):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "GaiaNemisisEnricher/1.0 (+https://gaia.lamayoai.com)"})
            with urllib.request.urlopen(req, timeout=10) as resp:
                data = json.loads(resp.read(300_000).decode("utf-8", "ignore"))
            em = data.get("email") or ((data.get("estabelecimento") or {}).get("email"))
            if em and _valid_email(str(em)) and _mx_ok(str(em).split("@")[-1]):
                return str(em).strip().lower(), method
            if em:
                return None, method + "_email_invalido_ou_sem_mx"
        except Exception:
            continue
    return None, "cnpj_sem_email_publico"

def _fix_mautic_cache() -> None:
    for d in ("/opt/gaia-mautic/web/var/cache", "/opt/gaia-mautic/web/var/cache/run",
              "/opt/gaia-mautic/web/var/cache/prod", "/opt/gaia-mautic/web/var/logs"):
        try:
            os.makedirs(d, exist_ok=True)
            subprocess.run(["chown", "-R", "www-data:www-data", d], timeout=30)
        except Exception:
            pass

def _sync_suppression_and_metrics() -> dict[str, Any]:
    """DNC/bounce do Mautic -> supressao permanente; metricas diarias auditaveis."""
    out: dict[str, Any] = {}
    try:
        dnc = _mysql("SELECT DISTINCT lower(l.email) FROM lead_donotcontact d JOIN leads l ON l.id=d.lead_id WHERE l.email<>'';")
        synced = 0
        for em in [x.strip() for x in dnc.splitlines() if x.strip()]:
            _psql("INSERT INTO gaia_marketing.suppression (email_hash) VALUES ('%s') ON CONFLICT DO NOTHING;" % _sha256(em))
            synced += 1
        out["dnc_synced_to_suppression"] = synced
    except Exception as e:
        out["dnc_sync_error"] = str(e)[:160]
    try:
        q = ("SELECT 'sent_total',count(*) FROM email_stats UNION ALL "
             "SELECT 'sent_today',count(*) FROM email_stats WHERE date_sent>=CURDATE() UNION ALL "
             "SELECT 'opens',count(*) FROM email_stats WHERE is_read=1 UNION ALL "
             "SELECT 'dnc',count(*) FROM lead_donotcontact UNION ALL "
             "SELECT 'leads_email',count(*) FROM leads WHERE email<>'';")
        m = {}
        for line in _mysql(q).splitlines():
            p = line.split("\\t")
            if len(p) == 2:
                m[p[0]] = int(p[1])
        clicks = _mysql("SELECT count(*) FROM page_hits WHERE redirect_id IS NOT NULL;")
        m["clicks"] = int(clicks or 0)
        out["metrics"] = m
        _psql("CREATE TABLE IF NOT EXISTS gaia_marketing.daily_metrics (day date PRIMARY KEY, sent_today int, sent_total int, opens int, clicks int, dnc int, leads_email int, updated_at timestamptz DEFAULT now());")
        _psql("INSERT INTO gaia_marketing.daily_metrics (day,sent_today,sent_total,opens,clicks,dnc,leads_email) VALUES (CURRENT_DATE,%d,%d,%d,%d,%d,%d) ON CONFLICT (day) DO UPDATE SET sent_today=EXCLUDED.sent_today,sent_total=EXCLUDED.sent_total,opens=EXCLUDED.opens,clicks=EXCLUDED.clicks,dnc=EXCLUDED.dnc,leads_email=EXCLUDED.leads_email,updated_at=now();"
              % (m.get("sent_today",0), m.get("sent_total",0), m.get("opens",0), m.get("clicks",0), m.get("dnc",0), m.get("leads_email",0)))
    except Exception as e:
        out["metrics_error"] = str(e)[:160]
    return out

def _enrich_cnpj_leads(suppressed: set[str], added_by_seg: dict[int, int]) -> dict[str, Any]:
    """Backlog qualificado sem e-mail -> CNPJ publico -> validacao -> Mautic."""
    stats = {"cnpj_scanned": 0, "cnpj_emails_found": 0, "cnpj_added": 0, "by_method": {}}
    raw = _psql(
        "SELECT id::text || E'\\t' || replace(coalesce(entity_name,''),E'\\t',' ') || E'\\t' || coalesce(entity_kind,'') || E'\\t' || coalesce(uf,'') || E'\\t' || "
        "coalesce(metadata_json->>'cnpj_fornecedor', metadata_json->>'cnpj', metadata_json->>'cnpj_public','') "
        "FROM gaia_tax.prospecting_leads WHERE opt_out IS FALSE AND contact_email_hash IS NULL "
        "AND coalesce(metadata_json->>'cnpj_fornecedor', metadata_json->>'cnpj', metadata_json->>'cnpj_public','') <> '' "
        f"ORDER BY fit_score DESC LIMIT {MAX_CNPJ_PER_RUN};")
    rows = []
    for line in raw.splitlines():
        p = line.split("\\t")
        if len(p) == 5:
            rows.append(p)
    stats["cnpj_scanned"] = len(rows)
    def work(row):
        lid, org, kind, uf, cnpj = row
        em, method = _cnpj_public_email(cnpj)
        return lid, org, kind, uf, em, method
    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as pool:
        for lid, org, kind, uf, em, method in pool.map(work, rows):
            stats["by_method"][method] = stats["by_method"].get(method, 0) + 1
            if not em:
                continue
            stats["cnpj_emails_found"] += 1
            try:
                _psql("UPDATE gaia_tax.prospecting_leads SET contact_email_hash='%s', contact_email_masked='%s', "
                      "metadata_json = metadata_json || '{\\"enriched_method\\":\\"%s\\"}'::jsonb, updated_at=now() WHERE id='%s';"
                      % (_sha256(em), _mask(em), method, lid))
            except Exception:
                pass
            if kind in ("escritorio_contabil", "advocacia_tributaria"):
                if _upsert_mautic_lead(email=em, firstname="Equipe Fiscal", company=org, locale="pt-BR",
                                       country="BR", segment_id=1, arm="gaia_tax", source_channel=method,
                                       source_url="https://brasilapi.com.br/api/cnpj/v1/", suppressed=suppressed, uf=uf):
                    added_by_seg[1] += 1; stats["cnpj_added"] += 1
            else:
                for seg, arm, fn in ((4, "gaia_nemesis", "Equipe"), (2, "pandora_one", "Equipe Tech")):
                    if _upsert_mautic_lead(email=em, firstname=fn, company=org, locale="pt-BR", country="BR",
                                           segment_id=seg, arm=arm, source_channel=method,
                                           source_url="https://brasilapi.com.br/api/cnpj/v1/", suppressed=suppressed, uf=uf):
                        added_by_seg[seg] += 1; stats["cnpj_added"] += 1
    return stats

'''
    anchor = "def _build_html("
    assert anchor in s
    s = s.replace(anchor, helpers + anchor, 1)

    # Astra banner inside every template html
    banner = '''    astra_banner = (
        '<tr><td style="padding:18px 32px 0;"><div style="padding:16px 18px;border-radius:14px;'
        'background:linear-gradient(135deg,#2a1a05,#1e293b);border:1px solid #f59e0b;color:#f8fafc;">'
        '<div style="font-size:12px;font-weight:800;letter-spacing:.08em;color:#fbbf24;">'
        + ("NOVO · CHATGPT 6.3 ASTRA NA GAIA" if lang == "pt" else "NEW · CHATGPT 6.3 ASTRA ON GAIA") + '</div>'
        '<p style="margin:8px 0 0;font-size:14px;line-height:1.55;color:#e2e8f0;">'
        + ("Tela Astra 6.3 com imagem, áudio e voz ao vivo · OpenHands compilando .exe pronto · diretor de vídeo com avatar. "
           "Nemesis Free R$ 0 · Starter R$ 39,90 · Pro R$ 79,90 · Studio R$ 149,90/mês · Gaia Tax a partir de R$ 49,90/mês."
           if lang == "pt" else
           "Astra 6.3 screen with image, audio and live voice · OpenHands compiling ready .exe apps · avatar video director. "
           "Nemesis Free US$ 0 · Starter US$ 9.90 · Pro US$ 29.90 · Studio US$ 79.90/mo · Gaia Tax from US$ 9.90/mo.")
        + '</p></div></td></tr>'
    )
'''
    s = s.replace("    li_html = \"\".join(", banner + "    li_html = \"\".join(", 1)
    s = s.replace('<tr><td style="padding:24px 32px;">', '{astra_banner}\n      <tr><td style="padding:24px 32px;">', 1)
    s = s.replace("GPT-4o", "ChatGPT 6.3 Astra")
    s = s.replace('"subject": "Auditoria XML', '"subject": "Com ChatGPT 6.3 Astra: auditoria XML')
    s = s.replace('"subject": "Sites, marketing', '"subject": "Com ChatGPT 6.3 Astra: sites, marketing')
    s = s.replace('"subject": "Build standalone', '"subject": "With ChatGPT 6.3 Astra: build standalone')
    s = s.replace('"subject": "Automate Websites', '"subject": "With ChatGPT 6.3 Astra: automate websites')
    s = s.replace('"subject": "Pandora One:', '"subject": "Pandora One com ChatGPT 6.3 Astra:')

    # upsert: only count genuinely new segment members
    s = s.replace(
        '    # 3) Link to Mautic segment (lead_lists_leads)',
        '    already = _mysql(f"SELECT count(*) FROM lead_lists_leads WHERE leadlist_id={segment_id} AND lead_id={lid} AND manually_removed=0;")\n'
        '    # 3) Link to Mautic segment (lead_lists_leads)', 1)
    # return True at end of upsert -> return already == 0 ; anchor on segment insert block end
    s = s.replace(
        '        f"VALUES ({segment_id}, {lid}, \'{now_s}\', 0, 1);"\n    )\n    return True',
        '        f"VALUES ({segment_id}, {lid}, \'{now_s}\', 0, 1);"\n    )\n    return str(already).strip() in ("0", "")', 1)

    # main: suppression/metrics + cnpj enrichment + cache fix + status fields
    s = s.replace("    suppressed = _load_suppressed_hashes()\n",
                  "    _fix_mautic_cache()\n    sync_res = _sync_suppression_and_metrics()\n    suppressed = _load_suppressed_hashes()\n", 1)
    s = s.replace("    # 1) Enrich active Brazilian businesses",
                  "    cnpj_stats = _enrich_cnpj_leads(suppressed, added_by_seg)\n\n    # 1) Enrich active Brazilian businesses", 1)
    # status dict additions: find added_this_run_by_segment line
    s = re.sub(r'("added_this_run_by_segment": added_by_seg,)',
               r'\1\n        "cnpj_enrichment": cnpj_stats,\n        "suppression_metrics": sync_res,', s, count=1)
    FEEDER.write_text(s, encoding="utf-8")
    print("FEEDER_PATCHED")
else:
    print("FEEDER_ALREADY")

t = SOURCES.read_text(encoding="utf-8")
if "PROSP_AUTO_20261222" not in t:
    old = """        for m in re.finditer(r'<h2[^>]*><a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html_txt, re.S):"""
    new = """        # PROSP_AUTO_20261222 markup Bing atual (b_algo/h2/a generico)
        hits = list(re.finditer(r'<h2[^>]*><a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html_txt, re.S))
        if not hits:
            hits = list(re.finditer(r'<li class="b_algo"[^>]*>.*?<a[^>]+href="([^"]+)"[^>]*>(.*?)</a>', html_txt, re.S))
        if not hits:
            hits = list(re.finditer(r'<a[^>]+href="(https?://[^"]+)"[^>]*>([^<]{8,120})</a>', html_txt))
        for m in hits:"""
    assert old in t, "bing anchor missing"
    t = t.replace(old, new, 1)
    SOURCES.write_text(t, encoding="utf-8")
    print("SOURCES_PATCHED")
else:
    print("SOURCES_ALREADY")
print("PATCH_OK")
