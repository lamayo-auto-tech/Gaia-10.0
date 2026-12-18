import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const source = readFileSync(path.join(here, "cliente.js"), "utf8");
const start = source.indexOf("function sanitizeClientChatText");
const end = source.indexOf("function appendClientAiMsg", start);
assert.ok(start >= 0 && end > start, "chat contract helpers must exist in cliente.js");
const helperSource = source.slice(start, end) +
  "\nglobalThis.chatContract = { sanitizeClientChatText, normalizeClientChatHistory, validateClientChatStart, validateClientChatStatus };";
const context = vm.createContext({});
vm.runInContext(helperSource, context);
const h = context.chatContract;

test("20 mensagens sintéticas passam pela sanitização e pelo contrato start/status", () => {
  const history = [];
  for (let i = 1; i <= 20; i++) {
    const raw = `Mensagem de teste ${i}\u0000\u0007 com contexto GAIA TAX.`;
    const clean = h.sanitizeClientChatText(raw, 2000);
    assert.ok(clean.includes(`Mensagem de teste ${i}`));
    assert.ok([...clean].every(ch => ch.charCodeAt(0) >= 32));
    const payload = { agent: "SUPPORT", message: clean, history: h.normalizeClientChatHistory(history) };
    assert.equal(payload.agent, "SUPPORT");
    assert.ok(payload.message.length >= 3 && payload.message.length <= 2000);
    const id = i.toString(16).padStart(32, "0");
    assert.equal(h.validateClientChatStart({ ok: true, status: 202 }, { ok: true, job_id: id, status: "queued" }), "job");
    assert.doesNotThrow(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: true, job_id: id, status: "queued", reply: "", cursor: 0 }));
    assert.doesNotThrow(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: true, job_id: id, status: "running", reply: "Resposta parcial", cursor: 16 }));
    assert.doesNotThrow(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: true, job_id: id, status: "completed", reply: `Resposta sintética ${i}`, cursor: 20 }));
    history.push({ role: "user", content: clean }, { role: "assistant", content: `Resposta sintética ${i}` });
  }
  const normalized = h.normalizeClientChatHistory(history);
  assert.equal(normalized.length, 6, "history must be bounded to the latest six messages");
  assert.ok(normalized.every(x => ["user", "assistant"].includes(x.role)));
  assert.ok(normalized.every(x => x.content.length <= 500));
});

test("contrato start rejeita payload vazio, inválido e resposta HTTP falha", () => {
  assert.throws(() => h.validateClientChatStart({ ok: true, status: 200 }, {}), /CHAT_START_INVALID/);
  assert.throws(() => h.validateClientChatStart({ ok: false, status: 502 }, { error: "UPSTREAM_BAD_GATEWAY" }), /UPSTREAM_BAD_GATEWAY/);
  assert.throws(() => h.validateClientChatStart({ ok: true, status: 202 }, { job_id: "bad", status: "queued" }), /CHAT_START_INVALID/);
});

test("contrato status expõe falhas e estados desconhecidos", () => {
  assert.throws(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: false, status: "failed", error: "LLM_EMPTY" }), /LLM_EMPTY/);
  assert.throws(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: true, status: "unknown" }), /CHAT_STATUS_INVALID/);
  assert.throws(() => h.validateClientChatStatus({ ok: true, status: 200 }, { ok: true, status: "completed" }), /CHAT_COMPLETED_WITHOUT_REPLY/);
  assert.throws(() => h.validateClientChatStatus({ ok: false, status: 504 }, { error: "GATEWAY_TIMEOUT" }), /GATEWAY_TIMEOUT/);
});

test("histórico descarta papéis inválidos, controles e conteúdo excessivo", () => {
  const normalized = h.normalizeClientChatHistory([
    { role: "system", content: "não aceitar" },
    { role: "user", content: "A".repeat(900) + "\u0000" },
    null,
    { role: "assistant", content: "resposta segura" },
  ]);
  assert.equal(normalized.length, 2);
  assert.equal(normalized[0].content.length, 500);
  assert.ok([...normalized[0].content].every(ch => ch.charCodeAt(0) >= 32));
});

test("planos preservam quotas canônicas e checkout inglês usa Stripe", () => {
  const plans = readFileSync(path.join(here, "gaia-planos-cliente-20261215.js"), "utf8");
  assert.ok(plans.includes("Nemesis Free") && plans.includes("10 chamadas no total"));
  assert.ok(plans.includes("Nemesis Starter") && plans.includes("50 chamadas/dia"));
  assert.ok(plans.includes("Nemesis Pro") && plans.includes("150 chamadas/dia"));
  assert.ok(plans.includes("Nemesis Studio") && plans.includes("400 chamadas/dia"));
  assert.ok(plans.includes("Tax Individual") && plans.includes("300 chamadas/dia"));
  assert.ok(plans.includes("Tax Empresarial") && plans.includes("300 chamadas/dia"));
  assert.ok(plans.includes("https://buy.stripe.com/"));
  assert.ok(!plans.includes("setInterval("));
  assert.ok(!plans.includes("run();[400,1200,2500,5000].forEach(function(ms){setTimeout(run,ms);});"));
  const home = readFileSync(path.join(here, "index.html"), "utf8");
  const clientHtml = readFileSync(path.join(here, "cliente.html"), "utf8");
  assert.ok(!home.includes("eval(atob("));
  assert.ok(!clientHtml.includes("eval(atob("));
});
