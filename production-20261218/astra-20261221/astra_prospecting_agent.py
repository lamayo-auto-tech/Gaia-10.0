#!/usr/bin/env python3
"""Agente Astra dedicado de prospeccao Gaia (ordem David 2026-12-22 03:41 -03).

Parte dedicada da API GPT-6.3 Astra, separada do chat e do OpenHands, como
inteligencia de prospeccao/captacao 24h. NAO substitui o Mautic (motor de
envio), NAO desconstrói nada: le metricas/leads ja coletados, qualifica e
prioriza, sugere caminhos gratuitos, gera variacoes de campanha PT/EN com
destaque Astra e planos, grava recomendacoes auditaveis. Sem inventar
e-mail, sem reativar opt-out, sem comprar lista. Orcamento de tokens
configuravel por ciclo/dia (cota interna do agente, reportada; nao e trava
global da prospeccao: captação/envio existentes seguem independentes).
"""
import json, os, re, subprocess, sys, urllib.request, datetime

CFG = "/etc/gaia-marketing/astra-prospecting.env"
MAX_TOKENS_CYCLE = int(os.environ.get("ASTRA_PROSP_MAX_TOKENS_CYCLE", "4000"))
MAX_TOKENS_DAY = int(os.environ.get("ASTRA_PROSP_MAX_TOKENS_DAY", "60000"))
PRICE_IN = float(os.environ.get("ASTRA_PRICE_IN_PER_1M", "9"))
PRICE_OUT = float(os.environ.get("ASTRA_PRICE_OUT_PER_1M", "45"))
LEADS_PER_CYCLE = int(os.environ.get("ASTRA_PROSP_LEADS_PER_CYCLE", "15"))

def load_cfg():
    cfg = {}
    for path in [CFG, "/etc/pandora-one/azure.env", "/etc/pandora-one/pandora-one.env", "/etc/pandora-one.env"]:
        try:
            for line in open(path, encoding="utf-8", errors="ignore"):
                line = line.strip()
                if line and not line.startswith("#") and "=" in line:
                    k, v = line.split("=", 1)
                    cfg.setdefault(k.strip(), v.strip().strip('"').strip("'"))
        except OSError:
            pass
    cfg.update({k: v for k, v in os.environ.items() if k.startswith(("ASTRA", "AZURE"))})
    return cfg

_DB = [os.environ.get("ASTRA_PROSP_DB", "")]
def _detect_db():
    if _DB[0]:
        return _DB[0]
    for cand in ["gaia_nemisis", "gaia", "pandora_one", "postgres"]:
        r = subprocess.run(["sudo", "-u", "postgres", "psql", "-d", cand, "-tA", "-c",
                            "SELECT 1 FROM information_schema.schemata WHERE schema_name='gaia_tax';"],
                           capture_output=True, text=True, timeout=30)
        if r.stdout.strip() == "1":
            _DB[0] = cand
            return cand
    _DB[0] = "gaia_nemisis"
    return _DB[0]

def psql(sql):
    db = _detect_db()
    r = subprocess.run(["sudo", "-u", "postgres", "psql", "-d", db, "-q", "-tA", "-F", "\t", "-c", sql],
                       capture_output=True, text=True, timeout=60)
    if r.returncode != 0:
        r = subprocess.run(["psql", "-d", db, "-q", "-tA", "-F", "\t", "-c", sql],
                           capture_output=True, text=True, timeout=60)
    return r.stdout.strip()

def esc(s):
    return str(s).replace("'", "''")[:4000]

def ensure_tables():
    psql("""CREATE SCHEMA IF NOT EXISTS gaia_marketing;
    CREATE TABLE IF NOT EXISTS gaia_marketing.astra_agent_cycles(
      id bigserial PRIMARY KEY, started_at timestamptz DEFAULT now(), finished_at timestamptz,
      status text, tokens_in int DEFAULT 0, tokens_out int DEFAULT 0, cost_usd_est numeric DEFAULT 0,
      leads_scored int DEFAULT 0, variants int DEFAULT 0, recommendations int DEFAULT 0, detail jsonb);
    CREATE TABLE IF NOT EXISTS gaia_marketing.astra_lead_scores(
      lead_id text PRIMARY KEY, score int, segment text, reason text, next_action text,
      updated_at timestamptz DEFAULT now());
    CREATE TABLE IF NOT EXISTS gaia_marketing.astra_campaign_variants(
      id bigserial PRIMARY KEY, lang text, arm text, subject text, body_text text,
      created_at timestamptz DEFAULT now(), status text DEFAULT 'draft');
    CREATE TABLE IF NOT EXISTS gaia_marketing.astra_recommendations(
      id bigserial PRIMARY KEY, kind text, title text, detail text, free_path boolean DEFAULT true,
      created_at timestamptz DEFAULT now(), status text DEFAULT 'open');""")

def snapshot():
    q = """SELECT 'leads_total',count(*) FROM gaia_tax.prospecting_leads
    UNION ALL SELECT 'opt_out',count(*) FROM gaia_tax.prospecting_leads WHERE opt_out
    UNION ALL SELECT 'com_email',count(*) FROM gaia_tax.prospecting_leads WHERE NOT opt_out AND contact_email_hash IS NOT NULL
    UNION ALL SELECT 'sem_email',count(*) FROM gaia_tax.prospecting_leads WHERE NOT opt_out AND contact_email_hash IS NULL;"""
    out = {}
    for line in psql(q).splitlines():
        p = line.split("\t")
        if len(p) == 2:
            out[p[0]] = int(p[1])
    m = psql("SELECT coalesce(sent_today,0),coalesce(opens,0),coalesce(clicks,0),coalesce(leads_email,0) FROM gaia_marketing.daily_metrics ORDER BY day DESC LIMIT 1;")
    if m:
        v = m.split("\t"); out.update(sent_today=int(v[0]), opens=int(v[1]), clicks=int(v[2]), mautic_leads_email=int(v[3]))
    return out

def sample_leads():
    q = (f"SELECT id::text, replace(coalesce(entity_name,''),chr(9),' '), coalesce(entity_kind,''), coalesce(uf,''), "
         f"coalesce(fit_score::text,''), (contact_email_hash IS NOT NULL)::text, "
         f"coalesce(metadata_json->>'source', metadata_json->>'source_channel','') "
         f"FROM gaia_tax.prospecting_leads WHERE opt_out IS FALSE ORDER BY fit_score DESC NULLS LAST LIMIT {LEADS_PER_CYCLE};")
    rows = []
    for line in psql(q).splitlines():
        p = line.split("\t")
        if len(p) >= 7:
            rows.append({"id": p[0], "name": p[1][:80], "kind": p[2], "uf": p[3], "fit_score": p[4],
                         "has_email": p[5] == "true", "source": p[6]})
    return rows

def astra_call(cfg, prompt):
    endpoint = cfg.get("ASTRA_ENDPOINT") or cfg.get("AZURE_ASTRA_ENDPOINT") or \
        "https://pandora-astra-australiaeast.openai.azure.com"
    key = cfg.get("ASTRA_API_KEY") or cfg.get("AZURE_ASTRA_API_KEY") or cfg.get("AZURE_OPENAI_API_KEY") or ""
    deployment = cfg.get("ASTRA_DEPLOYMENT", "gpt-6.3-astra")
    url = endpoint.rstrip("/") + "/openai/v1/responses"
    body = json.dumps({"model": deployment, "input": prompt,
                       "max_output_tokens": MAX_TOKENS_CYCLE}).encode()
    req = urllib.request.Request(url, data=body, headers={
        "Content-Type": "application/json", "api-key": key,
        "Authorization": f"Bearer {key}"})
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = json.loads(resp.read().decode())
    text = data.get("output_text") or ""
    if not text:
        for item in data.get("output", []):
            for c in item.get("content", []):
                text += c.get("text", "")
    usage = data.get("usage", {})
    return text, int(usage.get("input_tokens", 0)), int(usage.get("output_tokens", 0))

def main():
    ensure_tables()
    today = psql("SELECT coalesce(sum(tokens_in+tokens_out),0) FROM gaia_marketing.astra_agent_cycles WHERE started_at>=CURRENT_DATE;")
    used_today = int(today or 0)
    snap, leads = snapshot(), sample_leads()
    cycle_id = psql("INSERT INTO gaia_marketing.astra_agent_cycles(status,detail) VALUES('running','{}') RETURNING id;")
    if used_today >= MAX_TOKENS_DAY:
        psql(f"UPDATE gaia_marketing.astra_agent_cycles SET status='budget_day_reached',finished_at=now(),"
             f"detail='{esc(json.dumps({'used_today':used_today,'snapshot':snap}))}'::jsonb WHERE id={cycle_id};")
        print(json.dumps({"status": "budget_day_reached", "used_today": used_today, "snapshot": snap}))
        return
    prompt = f"""Voce e o agente dedicado de prospeccao da Gaia Nemesis/Gaia Tax/Pandora One (separado do chat e do OpenHands).
Metricas atuais: {json.dumps(snap, ensure_ascii=False)}
Amostra de leads recentes (sem e-mail exposto): {json.dumps(leads, ensure_ascii=False)}
Regras: nunca inventar e-mail, nunca reativar opt-out, nunca comprar lista, so caminhos gratuitos/legais (LGPD), Mautic continua motor de envio com descadastro publico. Precos: Nemesis Free R$0/Starter R$39,90/Pro R$79,90/Studio R$149,90 mes; Tax a partir de R$49,90 mes; nunca prometer homologacao Receita. Destaque: ChatGPT 6.3 Astra na tela Astra 6.3, OpenHands .exe e diretor de video. Link https://gaia.lamayoai.com
Responda SOMENTE JSON valido:
{{"lead_scores":[{{"id":"...","score":0-100,"segment":"tax|nemesis|pandora","reason":"curto","next_action":"curto"}}],
"campaign_variants":[{{"lang":"pt|en","arm":"tax|nemesis|pandora","subject":"...","body_text":"max 600 chars, com destaque Astra, planos e link"}}],
"recommendations":[{{"kind":"fonte_gratuita|enriquecimento|segmento|horario|metrica","title":"...","detail":"acao concreta sem gasto"}}],
"analysis":"2-3 frases sobre gargalo e proximo passo"}}"""
    cfg = load_cfg()
    text, tin, tout = astra_call(cfg, prompt)
    parsed = {}
    m = re.search(r"\{.*\}", text, re.S)
    if m:
        try:
            parsed = json.loads(m.group(0))
        except Exception:
            parsed = {"analysis": "resposta Astra nao-JSON/truncada; ciclo registrado sem scores",
                      "campaign_variants": [], "recommendations": [], "lead_scores": []}
    scored = 0
    for s in parsed.get("lead_scores", [])[:LEADS_PER_CYCLE]:
        psql("INSERT INTO gaia_marketing.astra_lead_scores(lead_id,score,segment,reason,next_action) VALUES"
             f"('{esc(s.get('id',''))}',{int(s.get('score',0))},'{esc(s.get('segment',''))}','{esc(s.get('reason',''))}','{esc(s.get('next_action',''))}') "
             "ON CONFLICT (lead_id) DO UPDATE SET score=EXCLUDED.score,segment=EXCLUDED.segment,reason=EXCLUDED.reason,next_action=EXCLUDED.next_action,updated_at=now();")
        scored += 1
    variants = 0
    for v in parsed.get("campaign_variants", [])[:6]:
        psql("INSERT INTO gaia_marketing.astra_campaign_variants(lang,arm,subject,body_text) VALUES"
             f"('{esc(v.get('lang','pt'))}','{esc(v.get('arm','nemesis'))}','{esc(v.get('subject',''))}','{esc(v.get('body_text',''))}');")
        variants += 1
    recs = 0
    for r in parsed.get("recommendations", [])[:8]:
        psql("INSERT INTO gaia_marketing.astra_recommendations(kind,title,detail) VALUES"
             f"('{esc(r.get('kind',''))}','{esc(r.get('title',''))}','{esc(r.get('detail',''))}');")
        recs += 1
    cost = tin / 1e6 * PRICE_IN + tout / 1e6 * PRICE_OUT
    detail = {"snapshot": snap, "analysis": parsed.get("analysis", ""), "used_today_before": used_today}
    psql(f"UPDATE gaia_marketing.astra_agent_cycles SET status='ok',finished_at=now(),tokens_in={tin},tokens_out={tout},"
         f"cost_usd_est={cost:.6f},leads_scored={scored},variants={variants},recommendations={recs},"
         f"detail='{esc(json.dumps(detail, ensure_ascii=False))}'::jsonb WHERE id={cycle_id};")
    print(json.dumps({"status": "ok", "cycle": cycle_id, "tokens_in": tin, "tokens_out": tout,
                      "cost_usd_est": round(cost, 6), "leads_scored": scored, "variants": variants,
                      "recommendations": recs, "snapshot": snap,
                      "analysis": parsed.get("analysis", "")}, ensure_ascii=False))

if __name__ == "__main__":
    main()
