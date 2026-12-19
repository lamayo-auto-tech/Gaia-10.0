"""Roteador único de modelos Gaia/Pandora One — Azure GPT-4o + fallback local.

Fase 2 (cópia isolada, 2026-12-19). Regras:
- Flag GAIA_AZURE_ENABLED desligada por padrão; sem flag/chave => fallback local.
- Chave/endpoint só de variáveis de ambiente do servidor; nunca logados.
- Quotas canônicas de tarefas: Free 10 total, Starter 50/dia, Pro 150/dia,
  Studio 400/dia, Gaia Tax pago 300/dia. Preços não são tocados aqui.
- Teto de tokens Azure por plano + teto global diário de gasto estimado;
  ao bater qualquer teto (ou erro/timeout Azure) => fallback local.
- Ledger SQLite de uso: usuário (hash), plano, módulo, modelo, tokens,
  custo estimado, status, data/hora. Nenhum conteúdo de mensagem é gravado.
"""
import hashlib, json, os, sqlite3, time, urllib.request, urllib.error
from datetime import datetime, timezone, timedelta

TZ = timezone(timedelta(hours=-3))  # America/Sao_Paulo (sem DST)

# plano -> (tarefas, período, teto tokens Azure no período, max tokens saída/chamada)
PLANS = {
    "free":    {"tasks": 10,  "period": "total", "azure_tokens": 20_000,    "max_out": 512},
    "starter": {"tasks": 50,  "period": "day",   "azure_tokens": 150_000,   "max_out": 1024},
    "pro":     {"tasks": 150, "period": "day",   "azure_tokens": 500_000,   "max_out": 2048},
    "studio":  {"tasks": 400, "period": "day",   "azure_tokens": 1_500_000, "max_out": 4096},
    "tax":     {"tasks": 300, "period": "day",   "azure_tokens": 1_000_000, "max_out": 2048},
}
ALIASES = {"individual": "tax", "contador": "tax", "advocacia": "tax",
           "escritorio": "tax", "empresarial": "tax", "gaia_tax": "tax",
           "visitor": "free", "visitante": "free", "": "free"}

class QuotaExceeded(Exception):
    pass

def _env(name, default=""):
    return os.environ.get(name, default).strip()

def azure_enabled():
    return _env("GAIA_AZURE_ENABLED", "0") in ("1", "true", "True", "yes")

def _price_in():  # USD por 1M tokens entrada (estimativa configurável)
    return float(_env("GAIA_AZURE_PRICE_IN_PER_1M", "2.50"))

def _price_out():
    return float(_env("GAIA_AZURE_PRICE_OUT_PER_1M", "10.00"))

def daily_spend_cap_usd():
    return float(_env("GAIA_AZURE_DAILY_SPEND_CAP_USD", "5.00"))

def estimate_cost_usd(tokens_in, tokens_out):
    return tokens_in / 1e6 * _price_in() + tokens_out / 1e6 * _price_out()

def _db_path():
    return _env("GAIA_MODEL_USAGE_DB", "/opt/pandora-one-azure-isolated-20261219/usage.sqlite3")

def _db():
    path = _db_path()
    os.makedirs(os.path.dirname(path) or ".", exist_ok=True)
    con = sqlite3.connect(path, timeout=10)
    con.execute("""CREATE TABLE IF NOT EXISTS usage(
        id INTEGER PRIMARY KEY, ts TEXT, day TEXT, user_hash TEXT, plan TEXT,
        module TEXT, provider TEXT, model TEXT, tokens_in INTEGER,
        tokens_out INTEGER, cost_usd REAL, status TEXT)""")
    con.commit()
    return con

def _user_hash(user_id):
    return hashlib.sha256(str(user_id).encode()).hexdigest()[:16]

def _today():
    return datetime.now(TZ).strftime("%Y-%m-%d")

def _log(user_id, plan, module, provider, model, tin, tout, cost, status):
    con = _db()
    con.execute("INSERT INTO usage(ts,day,user_hash,plan,module,provider,model,"
                "tokens_in,tokens_out,cost_usd,status) VALUES(?,?,?,?,?,?,?,?,?,?,?)",
                (datetime.now(TZ).isoformat(), _today(), _user_hash(user_id), plan,
                 module, provider, model, int(tin), int(tout), float(cost), status))
    con.commit(); con.close()

def _usage(user_id, plan):
    cfg = PLANS[plan]
    con = _db()
    if cfg["period"] == "total":
        row = con.execute("SELECT COUNT(*),COALESCE(SUM(CASE WHEN provider='azure' "
                          "THEN tokens_in+tokens_out ELSE 0 END),0) FROM usage "
                          "WHERE user_hash=?", (_user_hash(user_id),)).fetchone()
    else:
        row = con.execute("SELECT COUNT(*),COALESCE(SUM(CASE WHEN provider='azure' "
                          "THEN tokens_in+tokens_out ELSE 0 END),0) FROM usage "
                          "WHERE user_hash=? AND day=?",
                          (_user_hash(user_id), _today())).fetchone()
    spent = con.execute("SELECT COALESCE(SUM(cost_usd),0) FROM usage WHERE day=?",
                        (_today(),)).fetchone()[0]
    con.close()
    return row[0], row[1], spent

def normalize_plan(plan):
    p = str(plan or "free").strip().lower()
    p = ALIASES.get(p, p)
    return p if p in PLANS else "free"

def _azure_call(messages, max_out, transport=None):
    endpoint = _env("AZURE_OPENAI_ENDPOINT").rstrip("/")
    key = _env("AZURE_OPENAI_API_KEY")
    deployment = _env("AZURE_OPENAI_DEPLOYMENT", "gpt-4o")
    version = _env("AZURE_OPENAI_API_VERSION", "2024-10-21")
    if not endpoint or not key:
        raise RuntimeError("azure_not_configured")
    url = f"{endpoint}/openai/deployments/{deployment}/chat/completions?api-version={version}"
    body = json.dumps({"messages": messages, "max_tokens": max_out,
                       "temperature": 0.7}).encode()
    if transport is not None:  # injeção só para teste sintético
        return transport(url, body)
    req = urllib.request.Request(url, data=body, method="POST", headers={
        "Content-Type": "application/json", "api-key": key})
    timeout = float(_env("GAIA_AZURE_TIMEOUT_S", "30"))
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode())

def route_chat(user_id, plan, module, messages, local_fallback,
               max_tokens=None, transport=None):
    """local_fallback(messages, max_out) -> str. Retorna dict com provider/modelo."""
    plan = normalize_plan(plan)
    cfg = PLANS[plan]
    max_out = min(int(max_tokens or cfg["max_out"]), cfg["max_out"])
    tasks_used, azure_tokens_used, spent_today = _usage(user_id, plan)
    if tasks_used >= cfg["tasks"]:
        raise QuotaExceeded(f"quota_{plan}_{cfg['period']}")
    reason = None
    if not azure_enabled():
        reason = "flag_off"
    elif not _env("AZURE_OPENAI_ENDPOINT") or not _env("AZURE_OPENAI_API_KEY"):
        reason = "azure_not_configured"
    elif azure_tokens_used >= cfg["azure_tokens"]:
        reason = "plan_token_cap"
    elif spent_today + estimate_cost_usd(4000, max_out) > daily_spend_cap_usd():
        reason = "global_spend_cap"
    if reason is None:
        try:
            data = _azure_call(messages, max_out, transport=transport)
            text = data["choices"][0]["message"]["content"]
            usage = data.get("usage") or {}
            tin = int(usage.get("prompt_tokens") or 0)
            tout = int(usage.get("completion_tokens") or 0)
            cost = estimate_cost_usd(tin, tout)
            model = _env("AZURE_OPENAI_DEPLOYMENT", "gpt-4o")
            _log(user_id, plan, module, "azure", model, tin, tout, cost, "ok")
            return {"text": text, "provider": "azure", "model": model,
                    "tokens_in": tin, "tokens_out": tout, "cost_usd": cost,
                    "fallback_reason": None}
        except Exception as exc:  # erro/timeout Azure nunca quebra o chat
            reason = "azure_error:" + type(exc).__name__
    text = local_fallback(messages, max_out)
    _log(user_id, plan, module, "local", "local-fallback", 0, 0, 0.0,
         "fallback:" + str(reason))
    return {"text": text, "provider": "local", "model": "local-fallback",
            "tokens_in": 0, "tokens_out": 0, "cost_usd": 0.0,
            "fallback_reason": reason}
