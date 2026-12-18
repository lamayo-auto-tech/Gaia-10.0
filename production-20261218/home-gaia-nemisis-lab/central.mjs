import { offers as gaiaOffers } from '/usr/local/lib/gaia-nemisis-billing/financeiro.mjs';
import { readFileSync as readBillingFile } from 'node:fs';
import http from 'node:http';
import { getCommercial } from './commercial.mjs';
import { reviewResponse } from './guardian.mjs';
import { generateDraft } from './draft-recovery.mjs';
import { commercialPolicy } from './global-policy.mjs';
import { conversionForecast } from './quality-math.mjs';
import { saveTask, getHistory, getOperations, getReviewWorklist } from './history.mjs';
import { getAgentsStatus, getPncpDossie, getPrivateOpportunities } from './agent-registry.mjs';

const HOST = '127.0.0.1';
const PORT = 8090;
const OLLAMA = 'http://127.0.0.1:11434';
const MODEL = 'qwen3:30b-a3b';
const LIGHT_MODEL = 'qwen3:8b';
const modelForAgent = (ag) => (['DEVELOPER', 'SALES', 'HUNTER'].includes(ag) ? MODEL : LIGHT_MODEL);

const agents = {
  HUNTER: 'Analise a oportunidade comercial fornecida. Identifique necessidade, servico adequado, lacunas e riscos sem inventar dados.',
  SALES: 'Elabore propostas comerciais preliminares. Nao invente precos ou compromissos.',
  SUPPORT: 'Elabore respostas profissionais de atendimento ao cliente.',
  QUALITY: 'Revise o conteudo, identifique erros e sugira melhorias.',
  CREATIVE: 'Estruture planejamento editorial, copy, PDF, e-book, planilha ou diretriz visual com base estrita no briefing.',
  DEVELOPER: 'Estruture arquitetura tecnica, requisitos verificaveis e plano de testes para site, landing page, automacao ou sistema.'
};

const catalog = {
  CRAWLER: 'Pesquisa de oportunidades',
  HUNTER: 'Qualificacao de clientes',
  CONNECT: 'Comunicacao comercial',
  SALES: 'Propostas e negociacoes',
  FINANCE: 'Controle financeiro',
  CREATIVE: 'Criacao de produtos digitais',
  DEVELOPER: 'Desenvolvimento de sistemas',
  QUALITY: 'Controle de qualidade',
  DELIVERY: 'Entrega de produtos',
  SUPPORT: 'Atendimento ao cliente',
  GUARDIAN: 'Seguranca operacional',
  WATCHDOG: 'Monitoramento do sistema'
};

const cards = Object.entries(catalog).map(([name, desc]) => `
  <article data-agent="${name}">
    <h3>GAIA ${name}</h3>
    <p>${desc}</p>
    <small class="active">CARREGANDO TELEMETRIA AO VIVO...</small>
  </article>
`).join('');

const page = `<!DOCTYPE html>
<html lang="pt-BR">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>GAIA-NEMISIS</title>
<style>
*{box-sizing:border-box}
body{margin:0;background:#080d18;color:#e2e8f0;
font-family:Arial,sans-serif;padding:30px}
main{max-width:1400px;margin:auto}
h1{font-size:38px;color:#a78bfa;letter-spacing:4px}
h2{color:#c4b5fd}
h3{color:#ddd6fe}
p{color:#94a3b8;line-height:1.5}
.grid{display:grid;gap:15px;
grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
article,section{background:#111827;border:1px solid #29344b;
padding:22px;border-radius:12px}
section{margin:22px 0}
.active{color:#4ade80}
.pending{color:#fbbf24}
textarea,select{width:100%;background:#080d18;color:white;
padding:14px;border:1px solid #475569;border-radius:8px;
margin:8px 0 16px;font-size:15px}
textarea{min-height:130px}
button{background:#7c3aed;color:white;border:0;
padding:14px 25px;border-radius:8px;cursor:pointer;font-size:16px}
button:disabled{opacity:.5}
pre{white-space:pre-wrap;overflow-wrap:anywhere;
line-height:1.7;color:#e2e8f0}
</style>
</head>
<body>
<main>
<h1>GAIA-NEMISIS</h1><p><a href="/planos">Planos e serviços</a> · <a href="/financeiro/ofertas">Emitir proposta</a></p>
<p>Central de Inteligencia Operacional</p>

<section>
<h2>Infraestrutura</h2>
<p id="health">Verificando inteligencia artificial...</p>
<p>Pandora 3 | Qwen3 8B | Ambiente local</p>
<div id="admin-health" aria-live="polite">Consultando serviços internos...</div>
<p><button id="refresh-admin-health" type="button">Atualizar saúde operacional</button></p>
<p>Indicadores de leitura. Não autoriza alterações nem pagamentos.</p>
<p>Operação comercial integrada 24/7 com revisão humana em envios comerciais e pagamentos reais Mercado Pago.</p>
</section>

<section>
<h2>Central comercial</h2>
<div id="crm">Carregando indicadores...</div>
<h2>Catalogo de servicos</h2>
<div id="services" class="grid"></div>
</section>
<h2>Agentes inteligentes</h2>
<div id="agents-summary">Carregando status dos 12 agentes...</div><div id="agents-grid" class="grid">${cards}</div>

<section>
<h2>Laboratorio de inteligencia artificial</h2>

<label>Selecione o agente</label>
<select id="agent">
<option value="HUNTER">GAIA HUNTER (Qualificacao)</option>
<option value="SALES">GAIA SALES (Propostas)</option>
<option value="SUPPORT">GAIA SUPPORT (Atendimento)</option>
<option value="QUALITY">GAIA QUALITY (Qualidade)</option>
<option value="CREATIVE">GAIA CREATIVE (Editorial e Design)</option>
<option value="DEVELOPER">GAIA DEVELOPER (Web e Sistemas)</option>
</select>

<label>Digite uma tarefa de teste</label>
<textarea id="prompt" maxlength="2000"
placeholder="Descreva a tarefa..."></textarea>

<button id="run">Executar agente</button>

<pre id="output" aria-live="polite"></pre>
</section>

<section>
<h2>Fila e revisao operacional</h2>
<div id="operations" aria-live="polite">Carregando indicadores...</div>
<button id="refresh-operations">Atualizar indicadores</button>
<h3>Fila elegível para revisão</h3>
<p>Lista interna somente para leitura, ordenada por prioridade e antiguidade.</p>
<div id="review-worklist" aria-live="polite">Carregando fila...</div>
<h2>Historico de atividades</h2>
<div id="history">Carregando historico...</div>
</section>
<section><h2>Dossie PNCP (Triagem Humana — Sem Raspagem Privada)</h2><div id="pncp-dossie" aria-live="polite">Carregando editais compativeis...</div></section><p>GAIA-NEMISIS | Central Operacional 24/7</p>
</main>
<script src="/ui.js"></script>
</body>
</html>`;

const ui = `
const el = id => document.getElementById(id);

async function health() {
  try {
    const r = await fetch('/api/status');
    const j = await r.json();
    el('health').textContent = j.online
      ? 'Ollama ONLINE | Qwen3 8B disponivel'
      : 'Modelo ou Ollama indisponivel';
  } catch {
    el('health').textContent = 'Falha de conexao';
  }
}

health();

async function loadAdminHealth() {
  const target = el('admin-health');
  try {
    const r = await fetch('/api/admin-health', {cache:'no-store'});
    if (!r.ok) throw new Error();
    const data = await r.json();
    target.replaceChildren();
    for (const item of data.services) {
      const line = document.createElement('p');
      line.textContent = item.name + ': ' + (item.ok === true ? 'Operacional' : item.ok === false ? 'Atenção' : 'Não verificado');
      line.className = item.ok === true ? 'active' : 'pending';
      target.append(line);
    }
    const stamp = document.createElement('p');
    stamp.textContent = 'Monitor: ' + (data.checkedAt ? new Date(data.checkedAt).toLocaleString('pt-BR') : 'sem leitura recente');
    target.append(stamp);
  } catch { target.textContent = 'Indicadores indisponíveis'; }
}
el('refresh-admin-health').onclick = loadAdminHealth;
loadAdminHealth();

async function loadCommercial() {
  try {
    const r = await fetch('/api/commercial');
    const j = await r.json();

    if (!r.ok) throw new Error();

    const total = j.opportunities.reduce(
      (sum, item) => sum + item.total, 0
    );

    el('crm').textContent =
      'Clientes: ' + j.customers +
      ' | Oportunidades: ' + total +
      ' | Servicos ativos: ' + j.enabled_services;

    el('crm').textContent +=
      ' | Emails de teste: ' + j.emails_sent +
      ' | Envios nao TEST: ' + j.non_test_emails_sent +
      ' | Interessados pelo formulario: ' + j.inbound_customers +
      ' | Interessados Gmail: ' + j.gmail_inbound_customers +
      ' | Total captado: ' + j.total_inbound_customers +
      ' | Contatos autorizados: ' + j.authorized_contacts;

    el('services').replaceChildren();

    for (const service of j.services) {
      const card = document.createElement('article');
      const title = document.createElement('h3');
      const desc = document.createElement('p');
      const price = document.createElement('p');
      const status = document.createElement('small');

      title.textContent = service.name;
      desc.textContent = service.description;

      price.textContent = service.price_cents === null
        ? 'Preco sob consulta'
        : 'R$ ' + (Number(service.price_cents) / 100)
          .toFixed(2).replace('.', ',');

      status.textContent = service.enabled
        ? 'ATIVO NO CATALOGO'
        : 'AGUARDANDO HOMOLOGACAO';

      status.className = service.enabled
        ? 'active' : 'pending';

      card.append(title, desc, price, status);
      el('services').append(card);
    }
  } catch {
    el('crm').textContent = 'Modulo comercial indisponivel';
  }
}

loadCommercial();

async function loadOperations() {
  const target = el('operations');
  try {
    const r = await fetch('/api/operations');
    if (!r.ok) throw new Error();
    const data = await r.json();
    target.replaceChildren();
    const names = {queue:'Fila', tasks:'Tarefas', decisions:'Decisoes', projects:'Projetos', briefs:'Briefings', criteria:'Criterios de aceite'};
    for (const row of data.counts) {
      const item = document.createElement('p');
      item.textContent = names[row.source] + ' | ' + row.state + ': ' + row.total;
      target.append(item);
    }
    if (!data.counts.length) target.textContent = 'Nenhum registro.';
    const heading = document.createElement('h3');
    heading.textContent = 'Revisão pendente por agente';
    target.append(heading);
    const groups = Array.isArray(data.review_by_agent) ? data.review_by_agent : [];
    if (!groups.length) {
      const empty = document.createElement('p');
      empty.textContent = Array.isArray(data.review_by_agent) ? 'Nenhuma revisão pendente.' : 'Distribuição indisponível.';
      target.append(empty);
    }
    for (const group of groups) {
      const line = document.createElement('p');
      const oldest = new Date(group.oldest_at);
      line.textContent = group.agent + ': ' + group.total + ' pendente(s) | prioridade máxima: ' + group.highest_priority + ' | mais antiga: ' + (Number.isFinite(oldest.getTime()) ? oldest.toLocaleString('pt-BR') : 'não informada');
      target.append(line);
    }
    const note = document.createElement('p');
    note.textContent = 'AUTHORIZER: revisão automática de rascunhos elegíveis. Exceções permanecem na fila.';
    target.append(note);
  } catch { target.textContent = 'Indicadores indisponiveis'; }
}
async function loadReviewWorklist() {
  const target=el('review-worklist');
  try {
    const r=await fetch('/api/review-worklist',{cache:'no-store'});
    if (!r.ok) throw new Error();
    const data=await r.json();
    target.replaceChildren();
    const summary=document.createElement('p');
    const attention=data.items.filter(item=>item.triage?.category==='requires_attention').length;
    const routine=data.items.filter(item=>item.triage?.category==='routine_review').length;
    summary.textContent=data.total+' elegível(is); exibindo '+data.items.length+'. Atenção especial: '+attention+' | Revisão rotineira: '+routine+'. AUTHORIZER ativo para rascunhos elegíveis; revisão por exceção.';
    target.append(summary);
    for (const item of data.items) {
      const row=document.createElement('article');
      const title=document.createElement('h3');
      title.textContent=item.agent+' | prioridade '+item.priority;
      const meta=document.createElement('p');
      meta.textContent='Criada em '+new Date(item.created_at).toLocaleString('pt-BR');
      const id=document.createElement('p');
      id.textContent='Fila: '+item.queue_id+' | Rascunho: '+item.task_id;
      id.style.overflowWrap='anywhere';
      const triage=document.createElement('p');
      const reasons=Array.isArray(item.triage?.reasons)?item.triage.reasons:[];
      triage.textContent=item.triage?.category==='routine_review'
        ? 'Revisão rotineira; autorização final ainda pendente.'
        : 'Atenção especial: '+(reasons.join(' | ')||'Classificação indisponível')+'. Autorização final pendente.';
      row.append(title,meta,triage,id); target.append(row);
    }
  } catch { target.textContent='Fila de revisão indisponível'; }
}
el('refresh-operations').onclick = () => Promise.all([loadOperations(),loadReviewWorklist()]);
loadOperations();
loadReviewWorklist();
async function loadHistory() {
  const target = el('history');

  try {
    const r = await fetch('/api/history');
    const j = await r.json();

    if (!r.ok) throw new Error();

    target.replaceChildren();

    if (!j.tasks.length) {
      target.textContent = 'Nenhuma tarefa registrada.';
    }

    for (const task of j.tasks) {
      const item = document.createElement('article');
      const title = document.createElement('h3');
      const content = document.createElement('pre');

      title.textContent = task.agent + ' | ' +
        new Date(task.created_at).toLocaleString('pt-BR');

      content.textContent =
        task.prompt + '\\n\\n' + task.response;

      const review = document.createElement('p');
      review.textContent = 'Status: ' + task.status + ' | Guardian: ' + (Array.isArray(task.review_flags) ? task.review_flags.join(' | ') : 'Sem detalhes');
      item.append(title, review, content);
      target.append(item);
    }
  } catch {
    target.textContent = 'Historico indisponivel';
  }
}

loadHistory();
async function loadAgentsLive() {
  const sum = el('agents-summary');
  const grid = el('agents-grid');
  if (!grid) return;
  try {
    const r = await fetch('/api/agents', {cache:'no-store'});
    if (!r.ok) throw new Error();
    const d = await r.json();
    if (sum) sum.textContent = 'Agentes operacionais: ' + d.operational_count + '/' + d.total_agents + ' | Atencao: ' + d.attention_count + ' | Ollama qwen3:30b-a3b/8b: ' + (d.ollama_online ? 'ONLINE' : 'OFFLINE');
    grid.replaceChildren();
    for (const a of d.agents) {
      const card = document.createElement('article');
      const h = document.createElement('h3');
      h.textContent = 'GAIA ' + a.code;
      const p = document.createElement('p');
      p.textContent = a.title + ' (' + (a.uses_ai ? ('IA Local ' + (a.ai_model || 'qwen3:8b')) : 'Executor Deterministico') + ')';
      const st = document.createElement('small');
      st.className = a.status === 'OPERACIONAL' ? 'active' : 'pending';
      st.textContent = a.status;
      const meta = document.createElement('p');
      meta.style.fontSize = '12px';
      meta.textContent = 'Entrada: ' + a.input_contract + ' | Saida: ' + a.output_contract;
      card.append(h, p, st, meta);
      grid.append(card);
    }
  } catch { if (sum) sum.textContent = 'Telemetria dos agentes indisponivel'; }
}
async function loadPncpDossie() {
  const box = el('pncp-dossie');
  if (!box) return;
  try {
    const r = await fetch('/api/pncp-dossie', {cache:'no-store'});
    if (!r.ok) throw new Error();
    const d = await r.json();
    box.replaceChildren();
    const s = document.createElement('p');
    s.textContent = 'Editais unicos: ' + (d.unique_editais || 0) + ' | Compativeis: ' + (d.compatible_editais_count || 0) + ' | Raspagem de contatos privados: NAO';
    box.append(s);
    for (const item of (d.top_editais || []).slice(0, 8)) {
      const a = document.createElement('article');
      const h = document.createElement('h3');
      h.textContent = (item.organization || 'Orgao publico') + ' | Fit ' + item.fit_score + ' | ' + (item.recommended_services || []).join(', ');
      const desc = document.createElement('p');
      desc.textContent = item.description_excerpt || '';
      const meta = document.createElement('p');
      meta.textContent = 'Ref: ' + item.reference + ' | Prazo: ' + item.deadline + ' | URL: ' + item.source_url;
      a.append(h, desc, meta);
      box.append(a);
    }
  } catch { box.textContent = 'Dossie PNCP indisponivel'; }
}
loadAgentsLive();
loadPncpDossie();

el('run').onclick = async () => {
  const prompt = el('prompt').value.trim();
  if (!prompt) return;

  el('run').disabled = true;
  el('output').textContent = 'Processando tarefa localmente...';

  try {
    const r = await fetch('/api/task', {
      method: 'POST',
      headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({
        agent: el('agent').value,
        prompt
      })
    });

    const j = await r.json();
    el('output').textContent = r.ok
      ? 'RASCUNHO - REVISAO OBRIGATORIA | ' +
        j.review_flags.join(' | ') + ' | ' + j.response
      : j.error;
    if (r.ok) await Promise.all([loadHistory(), loadOperations()]);
  } catch {
    el('output').textContent = 'Erro na comunicacao com o servidor';
  } finally {
    el('run').disabled = false;
  }
};
`;

let taskQueue = Promise.resolve();
let queuedTasks = 0;
const MAX_QUEUED_TASKS = 20;

const server = http.createServer(async (req, res) => {

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy',
    "default-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'");

  const send = (status, data) => {
    res.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8'
    });
    res.end(JSON.stringify(data));
  };

  if (req.headers.host !== HOST + ':' + PORT) {
    return send(403, {error: 'Acesso local apenas'});
  }

  if (['/financeiro/ofertas','/financeiro/ofertas?pedidos'].includes(req.url)) return gaiaOffers(req, res, 'http://' + HOST + ':' + PORT);
    if (req.method === 'GET' && ['/planos', '/api/catalogo'].includes(req.url)) {
      const isPage = req.url === '/planos';
      const file = '/usr/local/lib/gaia-nemisis-billing/' + (isPage ? 'planos.html' : 'catalogo.json');
      const content = readBillingFile(file);
      res.writeHead(200, {'Content-Type': (isPage ? 'text/html' : 'application/json') + '; charset=utf-8'});
      return res.end(content);
    }
    if (req.method === 'GET' && req.url === '/') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8'
    });
    return res.end(page);
  }

  if (req.method === 'GET' && req.url === '/ui.js') {
    res.writeHead(200, {
      'Content-Type': 'text/javascript; charset=utf-8'
    });
    return res.end(ui);
  }

  if (req.method === 'GET' && req.url === '/api/status') {
    try {
      const r = await fetch(OLLAMA + '/api/tags', {
        signal: AbortSignal.timeout(3000)
      });
      const j = await r.json();
      return send(200, {
        online: r.ok && j.models.some(m => m.name === MODEL) && j.models.some(m => m.name === LIGHT_MODEL),
        model: MODEL,
        models: [MODEL, LIGHT_MODEL]
      });
    } catch {
      return send(200, {online: false});
    }
  }

  if (req.method === 'GET' && req.url === '/api/commercial') {
    try {
      return send(200, await getCommercial());
    } catch {
      return send(503, {error: 'Modulo comercial indisponivel'});
    }
  }

  if (req.method === 'GET' && req.url === '/api/admin-health') {
    const services = [];
    try {
      const r = await fetch('http://127.0.0.1:3101/health', {signal: AbortSignal.timeout(2000)});
      const j = await r.json();
      services.push({name:'Autenticação e banco exclusivo',ok:r.ok && j.success === true && j.data?.database === 'connected'});
    } catch { services.push({name:'Autenticação e banco exclusivo',ok:false}); }
    let state;
    try { state = JSON.parse(readBillingFile('/var/lib/gaia-nemisis-watchdog/health.json','utf8')); } catch {}
    const age = Date.now() - Date.parse(state?.checked_at);
    const fresh = Number.isFinite(age) && age >= 0 && age <= 180000;
    const checks = {
      'postgresql@16-main.service':'PostgreSQL',
      'ollama_api':'Ollama',
      'central_api':'Central',
      'worker_result':'Orquestrador',
      'backup_result':'Backup operacional',
      'auth_backup_result':'Backup da autenticação',
      'crawler_result':'Coletor de oportunidades',
      'security_result':'Segurança',
      'gaia-nemisis-payments.timer':'Agendamento da conciliacao financeira',
      'payments_result':'Conciliacao Mercado Pago',
      'gaia-portal-api.service':'Portal do cliente',
      'gaia-download.service':'Entrega e downloads autorizados',
      'gaia-portal-private-tls.service':'TLS privado do portal',
      'commercial_production_result':'Produção comercial',
      'production_queue_result':'Fila de produção',
      'support_ai_result':'Atendimento inteligente',
      'intelligent_review_result':'Revisão inteligente',
      'mail_commercial_result':'Ciclo de e-mail comercial',
      'monitor24_result':'Monitoramento operacional',
      'history24_result':'Histórico de disponibilidade'
    };
    for (const [key,name] of Object.entries(checks)) {
      const value = state?.checks?.[key]?.ok;
      services.push({name,ok:fresh && typeof value === 'boolean' ? value : null});
    }
    return send(200,{services,checkedAt:fresh ? state.checked_at : null});
  }

  if (req.method === 'GET' && req.url === '/api/agents') {
    try { return send(200, await getAgentsStatus()); }
    catch { return send(503, {error: 'Telemetria de agentes indisponivel'}); }
  }
  if (req.method === 'GET' && req.url === '/api/pncp-dossie') {
    try { return send(200, getPncpDossie()); }
    catch { return send(503, {error: 'Dossie PNCP indisponivel'}); }
  }
  if (req.method === 'GET' && req.url === '/api/private-opportunities') {
    try { return send(200, getPrivateOpportunities()); }
    catch { return send(503, {error: 'Oportunidades privadas indisponiveis'}); }
  }
  if (req.method === 'GET' && req.url === '/api/operations') {
    try { return send(200, await getOperations()); }
    catch { return send(503, {error: 'Indicadores indisponiveis'}); }
  }
  if (req.method === 'GET' && req.url === '/api/review-worklist') {
    try { return send(200, await getReviewWorklist()); }
    catch { return send(503, {error: 'Fila de revisao indisponivel'}); }
  }
  if (req.method === 'GET' && req.url === '/api/history') {
    try {
      return send(200, {tasks: await getHistory()});
    } catch {
      return send(503, {error: 'Banco indisponivel'});
    }
  }

  if (req.method === 'POST' && req.url === '/api/task') {

    if (req.headers.origin !== 'http://' + HOST + ':' + PORT ||
        !req.headers['content-type']?.startsWith('application/json')) {
      return send(403, {error: 'Solicitacao nao autorizada'});
    }

    if (queuedTasks >= MAX_QUEUED_TASKS) {
      return send(503, {error: 'Fila de processamento cheia. Tente novamente em instantes.'});
    }

    // Fila FIFO: evita rejeitar tarefas legitimas quando o Ollama ja esta ocupado.
    // O processamento continua serializado para proteger a memoria da Pandora 3.
    queuedTasks += 1;
    const previousTask = taskQueue;
    let releaseTask;
    taskQueue = new Promise(resolve => { releaseTask = resolve; });
    await previousTask;

    try {
      let body = '';

      for await (const chunk of req) {
        body += chunk;
        if (Buffer.byteLength(body) > 10000) {
          return send(413, {error: 'Tarefa muito extensa'});
        }
      }

      let data;

      try {
        data = JSON.parse(body);
      } catch {
        return send(400, {error: 'JSON invalido'});
      }

      if (!data ||
          !Object.hasOwn(agents, data.agent) ||
          typeof data.prompt !== 'string' ||
          !data.prompt.trim() ||
          data.prompt.length > 7000) {
        return send(400, {error: 'Tarefa invalida'});
      }

      let result;
      if (data.prompt.startsWith('FORECAST_JSON:')) {
        try {
          const computed = conversionForecast(JSON.parse(data.prompt.slice('FORECAST_JSON:'.length)));
          result = {message: {content: JSON.stringify(computed)}, done: true, done_reason: 'stop'};
        } catch {
          return send(400, {error: 'Previsao estruturada invalida'});
        }
      } else {
      result = await generateDraft(OLLAMA + '/api/chat', {
        method: 'POST',
        headers: {'Content-Type': 'application/json'},
        signal: AbortSignal.timeout(240000),
        body: JSON.stringify({
          model: modelForAgent(data.agent),
          stream: false,
          think: false,
          messages: [
            {
              role: 'system',
              content: 'Responda em portugues. Gere apenas rascunhos, sem executar acoes externas. ' +
                agents[data.agent] + ' ' + commercialPolicy(data.agent, 'pt-BR') +
                ' Nunca solicite senhas, credenciais, tokens, chaves ou dados de acesso.'
            },
            {
              role: 'user',
              content: data.prompt
            }
          ],
          options: {
            num_ctx: 8192,
            num_predict: data.agent === 'DEVELOPER' ? 1536 : 512,
            temperature: 0.3,
            num_thread: 8
          }
        })
      }, {agent:data.agent, prompt:data.prompt});


      }

      if (typeof result.message?.content !== 'string' || !result.message.content.trim() || result.done !== true) {
        throw new Error('Resposta vazia');
      }

      const review = reviewResponse(
        data.agent, result.message.content, result.done_reason, data.prompt
      );

      const taskId = await saveTask(
        data.agent, data.prompt, result.message.content, review
      );

      return send(200, {
        taskId,
        status: review.status,
        approved: false,
        review_flags: review.flags,
        response: result.message.content,
        agent: data.agent
      });

    } catch {
      return send(502, {
        error: 'Falha no processamento da inteligencia artificial'
      });
    } finally {
      queuedTasks -= 1;
      releaseTask();
    }
  }

  return send(404, {error: 'Rota inexistente'});
});

server.listen(PORT, HOST, () => {
  console.log('====================================');
  console.log(' GAIA-NEMISIS - CENTRAL OPERACIONAL');
  console.log(' http://127.0.0.1:8090');
  console.log(' Modelos: qwen3:30b-a3b + qwen3:8b');
  console.log(' Modo: TESTES LOCAIS');
  console.log('====================================');
});
