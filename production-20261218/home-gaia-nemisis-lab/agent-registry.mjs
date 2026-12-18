import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import pg from 'pg';

export const AGENT_SPECS = [
  {
    code: 'CRAWLER',
    title: 'Pesquisa de oportunidades (PNCP & Privado)',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['HUNTER', 'QUALITY', 'GUARDIAN', 'WATCHDOG'],
    units: ['gaia-nemisis-crawler.timer', 'gaia-pncp-dossie.timer', 'gaia-corretor-privado.timer'],
    watchdog_key: 'crawler_result',
    allowed_tools: ['pncp_public_http_ro', 'research_sqlite_rw', 'gaia-pncp-dossie', 'gaia-corretor-privado'],
    max_concurrency: 1,
    timeout_ms: 45000,
    input_contract: 'API publica PNCP (modalidades 4, 6, 8) e editais B2B/Sistema S publicos sem raspagem de dados pessoais',
    output_contract: 'research.sqlite3 + /var/lib/gaia-pncp-dossie/latest.json + nemisis_lab.private_opportunities'
  },
  {
    code: 'HUNTER',
    title: 'Qualificacao de leads e editais',
    kind: 'ai_ollama',
    uses_ai: true,
    ai_model: 'qwen3:30b-a3b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['CRAWLER', 'SALES', 'QUALITY', 'GUARDIAN', 'WATCHDOG'],
    units: ['gaia-nemisis-worker.timer', 'gaia-nemisis-research-intake.timer', 'gaia-private-intake.timer'],
    watchdog_key: 'worker_result',
    allowed_tools: ['ollama_qwen3_30b_a3b', 'nemisis_lab_queue', 'agent_memory'],
    max_concurrency: 1,
    timeout_ms: 120000,
    input_contract: 'Leads inbound consentidos (/api/public/contato), PCP_PRIVADO, RSS_B2B_RFP e editais PNCP',
    output_contract: 'Diagnostico estruturado em nemisis_lab.tasks sujeito a QUALITY + GUARDIAN'
  },
  {
    code: 'CONNECT',
    title: 'Comunicacao comercial e opt-out',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['SALES', 'AUTHORIZER', 'GUARDIAN', 'SUPPORT', 'WATCHDOG'],
    units: ['gaia-mail-comercial.timer', 'gaia-mail-inbound.timer', 'gaia-authorizer-replies.timer'],
    watchdog_key: 'mail_commercial_result',
    allowed_tools: ['gmail_oauth_send_restricted', 'gmail_inbound_ro', 'envios_sqlite3', 'authorizer_replies'],
    max_concurrency: 1,
    timeout_ms: 60000,
    input_contract: 'gaia_comercial_v1.authorizer_mail_candidates e respostas aprovadas pelo AUTHORIZER com opt-out ativo',
    output_contract: 'Envio auditado em envios.sqlite3 / communications + opt-out prioritario em nemisis_lab.customers'
  },
  {
    code: 'SALES',
    title: 'Propostas comerciais e respostas',
    kind: 'ai_ollama',
    uses_ai: true,
    ai_model: 'qwen3:30b-a3b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['HUNTER', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'CONNECT', 'WATCHDOG'],
    units: ['gaia-nemisis-worker.timer', 'gaia-ciclo-comercial.timer'],
    watchdog_key: 'worker_result',
    allowed_tools: ['ollama_qwen3_30b_a3b', 'nemisis_lab_queue', 'agent_memory'],
    max_concurrency: 1,
    timeout_ms: 120000,
    input_contract: 'Oportunidades qualificadas e respostas inbound deduplicadas com consentimento valido',
    output_contract: 'Proposta/rascunho comercial validado por QUALITY + GUARDIAN e submetido ao AUTHORIZER'
  },
  {
    code: 'FINANCE',
    title: 'Pagamentos e conciliacao Mercado Pago (somente leitura neste escopo)',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['CREATIVE', 'DEVELOPER', 'DELIVERY', 'GUARDIAN', 'WATCHDOG'],
    units: ['gaia-nemisis-payments.timer', 'gaia-oferta.timer'],
    watchdog_key: 'payments_result',
    allowed_tools: ['orders_sqlite3_readonly'],
    max_concurrency: 1,
    timeout_ms: 15000,
    input_contract: 'Leitura autorizada (?mode=ro) de billing_orders, billing_deliveries e billing_cycles',
    output_contract: 'Espelhos nao financeiros gaia_portal_v1.{order_mirror,subscription_entitlements_mirror}'
  },
  {
    code: 'CREATIVE',
    title: 'Producao editorial e identidade digital',
    kind: 'hybrid_ai_executor',
    uses_ai: true,
    ai_model: 'qwen3:8b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['FINANCE', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'DELIVERY', 'WATCHDOG'],
    units: ['gaia-nemisis-worker.timer', 'gaia-commercial-production.timer'],
    watchdog_key: 'commercial_production_result',
    allowed_tools: ['ollama_qwen3_8b', 'gaia-render', 'briefing_adapter'],
    max_concurrency: 1,
    timeout_ms: 120000,
    input_contract: 'Briefing estruturado versionado (PDF, COPY, SHEET, EBOOK, DESIGN)',
    output_contract: 'Artefatos reais personalizados + manifesto SHA-256 + revisao independente'
  },
  {
    code: 'DEVELOPER',
    title: 'DEVELOPER EVOLUTION CORE (Qwen3 + 9 Linguagens + Analise Formal + Memoria)',
    kind: 'hybrid_ai_executor',
    uses_ai: true,
    ai_model: 'qwen3:30b-a3b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['FINANCE', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'DELIVERY', 'WATCHDOG'],
    units: ['gaia-nemisis-worker.timer', 'gaia-commercial-production.timer', 'gaia-developer-core.timer', 'gaia-developer-self-deploy.timer'],
    watchdog_key: 'commercial_production_result',
    allowed_tools: ['ollama_qwen3_30b_a3b', 'gaia-developer-core', 'gaia-developer-self-deploy', 'gaia-construir-sob-medida', 'gaia-preview-entrega', 'build_site'],
    max_concurrency: 1,
    timeout_ms: 300000,
    input_contract: 'Briefings com scope_confirmed + contratos poliglotas (Rust, Prolog, Fortran, C++, Julia, Go, Python, Haskell, TypeScript)',
    output_contract: 'Artefato verificado (Tree-sitter, LLVM, Z3, Hypothesis) + GUARDIAN + Memoria evolutiva (PostgreSQL + Git) + SHA-256'
  },
  {
    code: 'QUALITY',
    title: 'Controle de qualidade e autorrevisao',
    kind: 'ai_ollama',
    uses_ai: true,
    ai_model: 'qwen3:8b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['HUNTER', 'SALES', 'CREATIVE', 'DEVELOPER', 'GUARDIAN', 'AUTHORIZER', 'WATCHDOG'],
    units: ['gaia-intelligent-review.timer', 'gaia-nemisis-worker.timer', 'gaia-autorrevisao.timer'],
    watchdog_key: 'intelligent_review_result',
    allowed_tools: ['review-loop.mjs', 'quality-math.mjs', 'gaia-testar-solucoes-funcionais'],
    max_concurrency: 1,
    timeout_ms: 120000,
    input_contract: 'Rascunhos, criterios verificaveis e pacotes gerados por CREATIVE/DEVELOPER',
    output_contract: 'Veredito estruturado em review_cycle_runs + exception_queue'
  },
  {
    code: 'DELIVERY',
    title: 'Empacotamento e entrega privada autenticada',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['FINANCE', 'CREATIVE', 'DEVELOPER', 'QUALITY', 'AUTHORIZER', 'GUARDIAN', 'SUPPORT', 'WATCHDOG'],
    units: ['gaia-commercial-production.timer', 'gaia-download.service', 'gaia-liberar-entrega-autonoma.timer'],
    watchdog_key: 'gaia-download.service',
    allowed_tools: ['gaia-download-broker', 'gaia-liberar-download', 'gaia-liberar-entrega-autonoma', 'audit_jsonl'],
    max_concurrency: 4,
    timeout_ms: 45000,
    input_contract: 'Sessao verificada + pagamento comprovado + briefing + ZIP integro + grant AUTHORIZER',
    output_contract: 'Stream ZIP privado HTTPS com Content-Disposition, Cache-Control: private, no-store e auditoria'
  },
  {
    code: 'SUPPORT',
    title: 'Atendimento inteligente ao cliente',
    kind: 'ai_ollama',
    uses_ai: true,
    ai_model: 'qwen3:8b',
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['DELIVERY', 'CONNECT', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'WATCHDOG'],
    units: ['gaia-support-ai.timer', 'gaia-nemisis-support-intake.timer', 'gaia-authorizer-support.timer'],
    watchdog_key: 'support_ai_result',
    allowed_tools: ['ollama_qwen3_8b', 'gaia-suporte-inteligente', 'gaia-responder-chamado', 'authorizer_support'],
    max_concurrency: 1,
    timeout_ms: 120000,
    input_contract: 'Chamados autenticados em /api/portal/chamados (dados nao confiaveis isolados)',
    output_contract: 'Rascunho qwen3:8b + aprovacao CAS em gaia_portal_v1.support_drafts'
  },
  {
    code: 'GUARDIAN',
    title: 'Seguranca, politicas e isolamento',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['HUNTER', 'SALES', 'CREATIVE', 'DEVELOPER', 'QUALITY', 'AUTHORIZER', 'CONNECT', 'DELIVERY', 'SUPPORT', 'WATCHDOG'],
    units: ['gaia-nemisis-security.timer', 'gaia-nemisis-auth.service'],
    watchdog_key: 'security_result',
    allowed_tools: ['guardian.mjs', 'check_baseline.py', 'trg_guard_agent_memory'],
    max_concurrency: 4,
    timeout_ms: 15000,
    input_contract: 'Respostas de IA, codigo, entregas, uploads/anexos, cookie/CSRF, credenciais e limites',
    output_contract: 'Bloqueio deterministico de segredos, promessas nao autorizadas e acessos cruzados'
  },
  {
    code: 'AUTHORIZER',
    title: 'Autorizacao autonoma 24/7, promocao comercial e liberacao de entregas',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['SALES', 'QUALITY', 'GUARDIAN', 'CONNECT', 'DELIVERY', 'SUPPORT', 'DEVELOPER', 'WATCHDOG'],
    units: [
      'gaia-authorizer.timer',
      'gaia-aprovador-autonomo.timer',
      'gaia-authorizer-replies.timer',
      'gaia-authorizer-support.timer',
      'gaia-liberar-entrega-autonoma.timer',
      'gaia-developer-self-deploy.timer'
    ],
    watchdog_key: 'authorizer_result',
    allowed_tools: ['review_decisions', 'guardian_flags', 'gaia-aprovador-autonomo', 'gaia-liberar-entrega-autonoma', 'gaia-developer-self-deploy'],
    max_concurrency: 1,
    timeout_ms: 45000,
    input_contract: 'Rascunhos, leads qualificados, pacotes integros e chamados elegiveis sem alertas bloqueantes do GUARDIAN',
    output_contract: 'Decisao auditavel com SHA-256, promocao autonoma ao CONNECT e liberacao autenticada no DELIVERY'
  },
  {
    code: 'WATCHDOG',
    title: 'Monitoramento 24/7 e auto-reparo seguro',
    kind: 'deterministic_executor',
    uses_ai: false,
    ai_model: null,
    individual_autonomy: true,
    coordination_mode: 'autonomous_individual_and_joint',
    collaborates_with: ['CRAWLER', 'HUNTER', 'SALES', 'CONNECT', 'FINANCE', 'CREATIVE', 'DEVELOPER', 'QUALITY', 'DELIVERY', 'SUPPORT', 'GUARDIAN', 'AUTHORIZER'],
    units: ['gaia-nemisis-watchdog.timer', 'gaia-monitor24.timer', 'gaia-historico24.timer', 'gaia-self-heal.timer'],
    watchdog_key: 'monitor24_result',
    allowed_tools: ['gaia-self-heal', 'watchdog.py', 'systemctl_allowlist'],
    max_concurrency: 1,
    timeout_ms: 60000,
    input_contract: 'Systemd units allowlisted, bancos, endpoints locais, leases da fila e recursos',
    output_contract: 'health.json + operacao.jsonl + recuperacao seletiva com backoff e circuit breaker'
  }
];

function unitActive(unit) {
  try {
    const out = execFileSync('/usr/bin/systemctl', ['is-active', unit], { encoding: 'utf8', timeout: 3000 }).trim();
    return out === 'active';
  } catch {
    return false;
  }
}

function readJsonSafe(path) {
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

export function getPncpDossie() {
  const data = readJsonSafe('/var/lib/gaia-pncp-dossie/latest.json');
  if (!data) {
    return { available: false, editais: [] };
  }
  const items = Array.isArray(data.top_opportunities)
    ? data.top_opportunities
    : (Array.isArray(data.compatible_editais) ? data.compatible_editais : []);
  return {
    available: true,
    generated_at: data.generated_at || null,
    total_raw_rows: data.total_raw_rows || 0,
    unique_editais: data.unique_editais || 0,
    compatible_editais_count: data.compatible_editais_count || items.length,
    by_recommended_service: data.by_recommended_service || {},
    by_urgency: data.by_urgency || {},
    private_contact_scraping: false,
    top_editais: items.slice(0, 25)
  };
}

export function getPrivateOpportunities() {
  const data = readJsonSafe('/var/lib/gaia-corretor-privado/latest.json');
  if (!data) {
    return {
      available: false,
      private_contact_scraping: false,
      autonomous_approval_enabled: false,
      auto_send_without_human_approval: false,
      top_opportunities: []
    };
  }
  const items = Array.isArray(data.top_opportunities) ? data.top_opportunities : [];
  return {
    available: true,
    generated_at: data.generated_at || null,
    sources_status: data.sources_status || {},
    total_collected: data.total_collected || 0,
    total_compatible: data.total_compatible || items.length,
    open_count: data.open_count || 0,
    by_entity_type: data.by_entity_type || {},
    by_recommended_service: data.by_recommended_service || {},
    by_status: data.by_status || {},
    private_contact_scraping: Boolean(data.private_contact_scraping),
    autonomous_approval_enabled: Boolean(data.autonomous_approval_enabled),
    autonomous_approver_agent: data.autonomous_approver_agent || 'AUTHORIZER+GUARDIAN',
    human_approval_required_for_qualified: Boolean(data.human_approval_required_for_qualified),
    auto_send_without_human_approval: Boolean(data.auto_send_without_human_approval),
    top_opportunities: items.slice(0, 25)
  };
}

export async function getAgentsStatus() {
  const watchdog = readJsonSafe('/var/lib/gaia-nemisis-watchdog/health.json');
  const dossie = readJsonSafe('/var/lib/gaia-pncp-dossie/latest.json');
  const privDossie = readJsonSafe('/var/lib/gaia-corretor-privado/latest.json');
  const autoApp = readJsonSafe('/var/lib/gaia-aprovador-autonomo/latest.json');
  const autoDel = readJsonSafe('/var/lib/gaia-liberar-entrega-autonoma/latest.json');
  const devCore = readJsonSafe('/var/lib/gaia-developer-core/latest.json');
  const selfDeploy = readJsonSafe('/var/lib/gaia-developer-evolution/latest.json');
  const solQa = readJsonSafe('/var/lib/gaia-readiness/solution-functional-qa.json');
  const ollamaOk = watchdog?.checks?.ollama_api?.ok === true;

  let queueByAgent = {};
  let memoryByAgent = {};
  let lastMemoryAt = {};
  let reviewByAgent = {};
  let tasksBacklogByAgent = {};
  let readiness = { total: 10, enabled: 0, release_ready: 0 };
  const db = new pg.Client({ host: '/var/run/postgresql', database: 'gaia_nemisis', user: 'ubuntu', connectionTimeoutMillis: 4000 });
  try {
    await db.connect();
    const q = await db.query(`
      SELECT agent,
             count(*) FILTER (WHERE status='pending')::int AS pending,
             count(*) FILTER (WHERE status='running')::int AS running,
             count(*) FILTER (WHERE status='needs_review')::int AS needs_review,
             count(*) FILTER (WHERE status='completed')::int AS completed,
             count(*) FILTER (WHERE status='failed')::int AS failed,
             count(*) FILTER (WHERE status='failed' AND coalesce(finished_at, created_at) >= now() - interval '24 hours')::int AS failed_24h,
             max(finished_at) FILTER (WHERE status='completed') AS last_success_at,
             max(coalesce(finished_at, started_at, created_at)) AS last_activity
      FROM nemisis_lab.queue
      GROUP BY agent
    `);
    for (const r of q.rows) queueByAgent[r.agent] = r;

    const mem = await db.query(`
      SELECT agent, count(*)::int AS active_entries, max(created_at) AS last_memory_at
      FROM nemisis_lab.agent_memory
      WHERE retention_until > now()
      GROUP BY agent
    `);
    for (const r of mem.rows) {
      memoryByAgent[r.agent] = r.active_entries;
      lastMemoryAt[r.agent] = r.last_memory_at;
    }

    const tb = await db.query(`
      SELECT agent, count(*)::int AS cnt
      FROM nemisis_lab.tasks
      WHERE status = 'needs_review'
      GROUP BY agent
    `);
    for (const r of tb.rows) tasksBacklogByAgent[r.agent] = r.cnt;

    const ex = await db.query(`
      SELECT agent, count(*)::int AS open_exceptions
      FROM nemisis_lab.exception_queue
      WHERE status = 'open'
      GROUP BY agent
    `);
    for (const r of ex.rows) reviewByAgent[r.agent] = r.open_exceptions;

    const rd = await db.query(`
      SELECT count(*)::int AS total,
             count(*) FILTER (WHERE enabled)::int AS enabled,
             count(*) FILTER (WHERE release_ready)::int AS release_ready
      FROM gaia_comercial_v1.launch_readiness
    `);
    if (rd.rows[0]) readiness = rd.rows[0];
  } catch {
    // fallback silently
  } finally {
    await db.end().catch(() => {});
  }

  const devCoreSummary = devCore ? {
    architecture: devCore.architecture || 'DEVELOPER EVOLUTION CORE',
    host: devCore.host || 'PANDORA 3',
    status: devCore.status || 'UNKNOWN',
    generated_at: devCore.generated_at || null,
    cognitive_model: devCore.cognitive_core?.model || null,
    languages_passed: devCore.languages_passed || 0,
    languages_total: devCore.languages_total || 9,
    languages: (devCore.languages || []).map((l) => ({ language: l.language, role: l.role, ok: l.ok })),
    verifiers_passed: devCore.verifiers_passed || 0,
    verifiers_total: devCore.verifiers_total || 4,
    verifiers: (devCore.verifiers || []).map((v) => ({ verifier: v.verifier, ok: v.ok })),
    guardian_passed: Boolean(devCore.guardian_passed),
    git_commit: devCore.git_commit || null,
    memory: devCore.memory || null
  } : null;

  const agents = AGENT_SPECS.map((spec) => {
    const unitStates = {};
    let allUnitsActive = true;
    for (const u of spec.units) {
      const ok = unitActive(u);
      unitStates[u] = ok ? 'active' : 'inactive';
      if (!ok) allUnitsActive = false;
    }
    const wCheck = watchdog?.checks?.[spec.watchdog_key];
    const wOk = wCheck ? wCheck.ok === true : null;
    const qRow = queueByAgent[spec.code] || null;
    const openEx = reviewByAgent[spec.code] || 0;
    const failed24h = qRow?.failed_24h || 0;
    const needsReviewBacklog = tasksBacklogByAgent[spec.code] || 0;

    let watchdogRunIso = null;
    if (watchdog?.checked_at && typeof wCheck?.value?.minutes_since_run === 'number') {
      const checkedMs = Date.parse(watchdog.checked_at);
      if (Number.isFinite(checkedMs)) {
        watchdogRunIso = new Date(checkedMs - wCheck.value.minutes_since_run * 60000).toISOString();
      }
    }

    let lastRealActivityAt = null;
    if (spec.code === 'CRAWLER') lastRealActivityAt = privDossie?.generated_at || dossie?.generated_at || watchdogRunIso;
    else if (spec.code === 'DEVELOPER') lastRealActivityAt = devCore?.generated_at || qRow?.last_success_at || watchdogRunIso;
    else if (spec.code === 'DELIVERY') lastRealActivityAt = autoDel?.generated_at || watchdogRunIso || lastMemoryAt[spec.code] || null;
    else if (spec.code === 'AUTHORIZER') lastRealActivityAt = autoApp?.generated_at || selfDeploy?.generated_at || watchdogRunIso;
    else lastRealActivityAt = qRow?.last_success_at || watchdogRunIso || lastMemoryAt[spec.code] || null;

    const healthWarnings = [];
    if (openEx > 0) healthWarnings.push(`open_exceptions:${openEx}`);
    if (failed24h > 0) healthWarnings.push(`recent_queue_failures_24h:${failed24h}`);
    if (needsReviewBacklog > 20) healthWarnings.push(`needs_review_backlog:${needsReviewBacklog}`);

    let status = 'OPERACIONAL';
    if (!allUnitsActive) status = 'INATIVO';
    else if (spec.uses_ai && !ollamaOk) status = 'ATENCAO';
    else if (wOk === false) status = 'ATENCAO';
    else if (openEx > 0 || failed24h > 0) status = 'ATENCAO';

    const metrics = {
      queue: qRow,
      last_success_at: qRow?.last_success_at || watchdogRunIso || lastRealActivityAt || watchdog?.checked_at || null,
      last_real_activity_at: lastRealActivityAt,
      open_exceptions: openEx,
      tasks_needs_review: needsReviewBacklog,
      health_warnings: healthWarnings,
      memory_entries: memoryByAgent[spec.code] || 0,
      max_concurrency: spec.max_concurrency,
      timeout_ms: spec.timeout_ms,
    };
    if (spec.code === 'CRAWLER' && dossie) {
      metrics.pncp_unique = dossie.unique_editais || 0;
      metrics.pncp_compatible = dossie.compatible_editais_count || 0;
    }
    if (spec.code === 'CRAWLER' && privDossie) {
      metrics.private_opportunities_total = privDossie.total_compatible || 0;
      metrics.private_opportunities_open = privDossie.open_count || 0;
    }
    if (spec.code === 'DEVELOPER') {
      if (solQa) metrics.solution_qa = `${solQa.passed || 0}/${solQa.total || 0}`;
      if (devCoreSummary) metrics.evolution_core = devCoreSummary;
      if (selfDeploy) metrics.bounded_self_deploy = selfDeploy;
    }
    if (spec.code === 'DELIVERY') {
      metrics.ready_products = `${readiness.release_ready}/${readiness.total}`;
      if (autoDel) {
        metrics.autonomous_delivery = {
          autonomous_delivery_enabled: Boolean(autoDel.autonomous_delivery_enabled),
          inspected: autoDel.inspected || 0,
          already_granted: autoDel.already_granted || 0,
          newly_granted: autoDel.newly_granted || 0
        };
      }
    }
    if (spec.code === 'AUTHORIZER' && autoApp) {
      metrics.autonomous_approver = {
        promoted_connect: autoApp.promoted_connect || 0,
        promoted_proposal_ready: autoApp.promoted_proposal_ready || 0,
        daily_used: autoApp.daily_used || 0,
        daily_cap: autoApp.daily_cap || 20
      };
    }

    return {
      code: spec.code,
      title: spec.title,
      kind: spec.kind,
      uses_ai: spec.uses_ai,
      ai_model: spec.ai_model ?? null,
      individual_autonomy: spec.individual_autonomy,
      coordination_mode: spec.coordination_mode,
      collaborates_with: spec.collaborates_with,
      status,
      heartbeat_at: watchdog?.checked_at || new Date().toISOString(),
      units: unitStates,
      allowed_tools: spec.allowed_tools,
      watchdog_check: wCheck || null,
      input_contract: spec.input_contract,
      output_contract: spec.output_contract,
      metrics
    };
  });

  const coordination_loops = [
    {
      id: 'commercial_capture',
      name: 'Captacao, qualificacao e proposta autonoma 24/7',
      agents: ['CRAWLER', 'HUNTER', 'SALES', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'CONNECT'],
      autonomous: true
    },
    {
      id: 'production_delivery',
      name: 'Conciliacao, engenharia, homologacao e entrega autenticada',
      agents: ['FINANCE', 'CREATIVE', 'DEVELOPER', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'DELIVERY'],
      autonomous: true
    },
    {
      id: 'client_support',
      name: 'Atendimento e pos-venda autonomos',
      agents: ['SUPPORT', 'DELIVERY', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'CONNECT'],
      autonomous: true
    },
    {
      id: 'evolution_governance',
      name: 'Evolucao tecnica poliglota e resiliencia 24/7',
      agents: ['DEVELOPER', 'QUALITY', 'GUARDIAN', 'AUTHORIZER', 'WATCHDOG'],
      autonomous: true
    }
  ];

  return {
    checked_at: new Date().toISOString(),
    ollama_online: ollamaOk,
    total_agents: agents.length,
    ai_agents_count: agents.filter((a) => a.uses_ai).length,
    deterministic_agents_count: agents.filter((a) => !a.uses_ai).length,
    operational_count: agents.filter((a) => a.status === 'OPERACIONAL').length,
    attention_count: agents.filter((a) => a.status === 'ATENCAO').length,
    inactive_count: agents.filter((a) => a.status === 'INATIVO').length,
    coordination_loops,
    autonomous_delivery: autoDel || null,
    developer_evolution_core: devCoreSummary,
    bounded_self_deploy: selfDeploy || null,
    agents
  };
}
