import json, os, sqlite3, sys, tempfile
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ["GAIA_MODEL_USAGE_DB"] = os.path.join(tempfile.mkdtemp(), "u.sqlite3")
import gaia_model_router as r

MSG = [{"role": "user", "content": "SEGREDO-NAO-GRAVAR diga oi"}]
local = lambda m, mx: "resposta local"
def fake_azure(url, body):
    assert "SEGREDO" in body.decode()
    return {"choices": [{"message": {"content": "resposta azure"}}],
            "usage": {"prompt_tokens": 1000, "completion_tokens": 500}}
def boom(url, body): raise TimeoutError("t")

passed = []
def check(name, cond):
    assert cond, name; passed.append(name); print("PASS", name)

# 1 flag desligada por padrão -> local
os.environ.pop("GAIA_AZURE_ENABLED", None)
out = r.route_chat("u1", "pro", "chat", MSG, local, transport=fake_azure)
check("flag_off_local", out["provider"] == "local" and out["fallback_reason"] == "flag_off")

# 2 flag ligada sem chave -> local
os.environ["GAIA_AZURE_ENABLED"] = "1"
os.environ.pop("AZURE_OPENAI_API_KEY", None); os.environ.pop("AZURE_OPENAI_ENDPOINT", None)
out = r.route_chat("u1", "pro", "chat", MSG, local, transport=fake_azure)
check("sem_chave_local", out["fallback_reason"] == "azure_not_configured")

# 3 Azure sintético ok + custo (1000 in, 500 out => 0.0025+0.005=0.0075)
os.environ["AZURE_OPENAI_ENDPOINT"] = "https://exemplo.invalid"
os.environ["AZURE_OPENAI_API_KEY"] = "chave-sintetica-teste"
out = r.route_chat("u2", "starter", "developer-core", MSG, local, transport=fake_azure)
check("azure_ok", out["provider"] == "azure" and abs(out["cost_usd"] - 0.0075) < 1e-9)

# 4 erro/timeout Azure -> fallback local
out = r.route_chat("u3", "pro", "chat", MSG, local, transport=boom)
check("erro_fallback", out["provider"] == "local" and "azure_error" in out["fallback_reason"])

# 5 teto global de gasto -> fallback
os.environ["GAIA_AZURE_DAILY_SPEND_CAP_USD"] = "0.001"
out = r.route_chat("u4", "studio", "chat", MSG, local, transport=fake_azure)
check("teto_global", out["fallback_reason"] == "global_spend_cap")
os.environ["GAIA_AZURE_DAILY_SPEND_CAP_USD"] = "5.00"

# 6 teto tokens do plano (free 20k): injeta uso e confere fallback
for _ in range(14):
    r._log("u5", "free", "chat", "azure", "gpt-4o", 1000, 500, 0.0075, "ok")  # 21k tokens, 14 tarefas... quota free=10
try:
    r.route_chat("u5", "free", "chat", MSG, local, transport=fake_azure)
    check("quota_free", False)
except r.QuotaExceeded:
    check("quota_free_10_total", True)
r._log("u6", "starter", "chat", "azure", "gpt-4o", 100000, 60000, 0.85, "ok")  # 160k > 150k
out = r.route_chat("u6", "starter", "chat", MSG, local, transport=fake_azure)
check("teto_tokens_plano", out["fallback_reason"] == "plan_token_cap")

# 7 quotas canônicas
check("quotas_canonicas", (r.PLANS["free"]["tasks"], r.PLANS["starter"]["tasks"],
      r.PLANS["pro"]["tasks"], r.PLANS["studio"]["tasks"], r.PLANS["tax"]["tasks"])
      == (10, 50, 150, 400, 300))

# 8 ledger sem conteúdo sensível nem chave
con = sqlite3.connect(os.environ["GAIA_MODEL_USAGE_DB"])
rows = con.execute("SELECT * FROM usage").fetchall()
blob = json.dumps(rows)
check("ledger_sem_conteudo", "SEGREDO" not in blob and "chave-sintetica" not in blob and len(rows) >= 18)
print(f"ALL {len(passed)} TESTS PASS")
