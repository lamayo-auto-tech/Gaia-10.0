(function () {
  "use strict";

  const TOKEN_KEY = "gaia_admin_token";
  const FALLBACK_KEY = "gaia_session_token";
  let lastOverview = null;

  const $ = (id) => document.getElementById(id);

  function getToken() {
    try {
      return sessionStorage.getItem(TOKEN_KEY) || sessionStorage.getItem(FALLBACK_KEY) || "";
    } catch {
      return "";
    }
  }

  function setToken(tok) {
    try {
      if (tok) {
        sessionStorage.setItem(TOKEN_KEY, tok);
      } else {
        sessionStorage.removeItem(TOKEN_KEY);
      }
    } catch {}
  }

  function authHeaders(extra) {
    const h = Object.assign({}, extra || {});
    const tok = getToken();
    if (tok) {
      h.Authorization = "Bearer " + tok;
    }
    return h;
  }

  function showGate(msg, isErr) {
    $("admin-shell").classList.add("hidden");
    $("auth-gate").classList.remove("hidden");
    const st = $("admin-login-status");
    st.textContent = msg || "";
    st.className = "status-msg " + (isErr ? "err" : "ok");
  }

  function showShell() {
    $("auth-gate").classList.add("hidden");
    $("admin-shell").classList.remove("hidden");
  }

  function mk(tag, text, cls) {
    const el = document.createElement(tag);
    if (cls) el.className = cls;
    if (text !== undefined && text !== null) el.textContent = String(text);
    return el;
  }

  function pill(text, kind) {
    return mk("span", text, "pill pill-" + kind);
  }

  function fillKv(containerId, items) {
    const box = $(containerId);
    box.replaceChildren();
    for (const [k, v] of items) {
      const card = mk("div", null, "kv");
      card.append(mk("div", k, "kv-k"), mk("div", v, "kv-v"));
      box.append(card);
    }
  }

  function fmtDate(iso) {
    if (!iso) return "—";
    const n=Number(iso); const d = isFinite(n)&&String(iso).trim()!==''&&/^[0-9.]+$/.test(String(iso).trim()) ? new Date(n<1e12?n*1000:n) : new Date(iso);
    return Number.isFinite(d.getTime()) ? d.toLocaleString("pt-BR") : String(iso);
  }

  function renderPncpTable(filterSvc) {
    const tbody = $("pncp-tbody");
    tbody.replaceChildren();
    const dossie = lastOverview?.pncp_dossie || {};
    const rows = Array.isArray(dossie.top_editais) ? dossie.top_editais : [];
    const filtered = filterSvc
      ? rows.filter((r) => Array.isArray(r.recommended_services) && r.recommended_services.includes(filterSvc))
      : rows;
    for (const item of filtered.slice(0, 30)) {
      const tr = document.createElement("tr");
      tr.append(
        mk("td", item.organization || "Órgão público"),
        mk("td", item.reference || "—", "mono"),
        mk("td", (item.recommended_services || []).join(", "), "mono"),
        mk("td", String(item.fit_score ?? "—"), "mono"),
        mk("td", item.deadline || "—", "mono")
      );
      const tdAct = document.createElement("td");
      if (item.source_url && /^https:\/\//.test(item.source_url)) {
        const a = mk("a", "Abrir PNCP");
        a.href = item.source_url;
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        tdAct.append(a);
      } else {
        tdAct.textContent = "—";
      }
      tr.append(tdAct);
      tbody.append(tr);
    }
    if (!filtered.length) {
      const tr = document.createElement("tr");
      const td = mk("td", "Nenhum edital compatível para o filtro selecionado.", "muted");
      td.colSpan = 6;
      tr.append(td);
      tbody.append(tr);
    }
  }

  function renderPrivateOpportunitiesTable(priv) {
    const meta = $("private-opp-meta");
    const tbody = $("private-opp-tbody");
    if (!tbody) return;
    tbody.replaceChildren();
    if (!priv || !priv.available) {
      if (meta) meta.textContent = "Corretor privado sem snapshot";
      const tr = document.createElement("tr");
      const td = mk("td", "Nenhuma oportunidade privada carregada.", "muted");
      td.colSpan = 7;
      tr.append(td);
      tbody.append(tr);
      return;
    }
    const byStatus = priv.by_status && typeof priv.by_status === "object" ? priv.by_status : {};
    const stageStr = Object.entries(byStatus).map(([k, v]) => `${k}: ${v}`).join(" • ");
    if (meta) {
      meta.textContent = `Compatíveis: ${priv.total_compatible ?? 0} • Abertas: ${priv.open_count ?? 0} • Autônomo AUTHORIZER+GUARDIAN: ${priv.autonomous_approval_enabled ? "ATIVO" : "OFF"}${stageStr ? " • " + stageStr : ""}`;
    }
    const rows = Array.isArray(priv.top_opportunities) ? priv.top_opportunities : [];
    for (const item of rows.slice(0, 25)) {
      const tr = document.createElement("tr");
      tr.append(
        mk("td", item.source || "—", "mono"),
        mk("td", item.organization || item.title || "—"),
        mk("td", item.entity_type || "—", "mono"),
        mk("td", (item.recommended_services || []).join(", "), "mono"),
        mk("td", String(item.fit_score ?? "—"), "mono"),
        mk("td", item.status || "—", "mono")
      );
      const tdAct = document.createElement("td");
      if (item.source_url && /^https:\/\//i.test(item.source_url.trim())) {
        const a = mk("a", "Abrir Fonte");
        a.href = item.source_url.trim();
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        tdAct.append(a);
      } else {
        tdAct.textContent = "—";
      }
      tr.append(tdAct);
      tbody.append(tr);
    }
    if (!rows.length) {
      const tr = document.createElement("tr");
      const td = mk("td", "Nenhuma oportunidade privada compatível no momento.", "muted");
      td.colSpan = 7;
      tr.append(td);
      tbody.append(tr);
    }
  }

  function renderOverview(data) {
    lastOverview = data;
    const mon = data.monitor24 || {};
    const wd = data.watchdog || {};
    const ag = data.agents || {};
    const cr = mon.commercial_readiness || {};
    const res = mon.resources || {};
    const hist = data.history24 || {};
    const sh = data.self_heal || {};
    const drill = data.restore_drill || {};
    const man = data.release_manifest || {};
    const fin = data.finance || {};
    const crm = data.crm || {};
    const dossie = data.pncp_dossie || {};

    const isHealthy = mon.healthy === true && (mon.failed_units || []).length === 0;
    const dot = $("global-health-dot");
    dot.className = "pulse-dot" + (isHealthy ? "" : " warn");
    const gpill = $("global-health-pill");
    gpill.textContent = isHealthy ? "OPERACIONAL 24/7" : "ATENÇÃO OPERACIONAL";
    gpill.className = "pill " + (isHealthy ? "pill-ok" : "pill-warn");
    $("host-meta").textContent = "Pandora 3 • us-east-1 • Snapshot " + fmtDate(data.generated_at);
    if (data.admin_email) $("admin-identity-pill").textContent = data.admin_email;

    // KPI Strip
    const kpiBox = $("kpi-strip");
    kpiBox.replaceChildren();
    const kpis = [
      ["Produtos Homologados", `${cr.release_ready ?? 0}/${cr.total_services ?? 10}`, `Habilitados: ${cr.enabled ?? 0}/10 • Produção: ${cr.production_verified ?? 0}/10`],
      ["Agentes Operacionais", `${ag.operational_count ?? 0}/${ag.total_agents ?? 13}`, `6 IA + 7 Det. • qwen3:30b-a3b + 8b: ${ag.ollama_online ? "ONLINE" : "OFFLINE"}`],
      ["Unidades com Falha", String((mon.failed_units || []).length), `RAM livre: ${res.ram_available_percent ?? "—"}% • Disco: ${res.disk_used_percent ?? "—"}%`],
      ["Estabilidade 24h", hist.total ? `${hist.healthy_percent}%` : "—", `${hist.healthy_samples ?? 0}/${hist.total ?? 0} amostras saudáveis`],
      ["Checkouts MP (Live)", String(fin.total_orders ?? 0), `Elegíveis: ${fin.eligible_deliveries ?? 0} • Entregues: ${fin.fulfilled_deliveries ?? 0}`],
      ["Restore Drill", drill.passed ? "PASS" : "PENDENTE", `Manifesto SHA-256: ${man.file_count ?? 0} arquivos`]
    ];
    for (const [label, val, sub] of kpis) {
      const card = mk("div", null, "kpi");
      card.append(mk("div", label, "kpi-label"), mk("div", val, "kpi-val"), mk("div", sub, "kpi-sub"));
      kpiBox.append(card);
    }

    // Visitas sincronizadas (2026-12-23): contador proprio via overview,
    // atualiza junto no polling de 10s (contador lido fresco a cada overview). unknown = sem UA atras da Lambda
    // (nao provavel humano nem bot); human = beacon JS executado.
    let tBox = $("traffic-panel");
    if (!tBox) {
      tBox = mk("div", null, "kpi");
      tBox.id = "traffic-panel";
      kpiBox.after(tBox);
    }
    tBox.replaceChildren();
    const tr = data.traffic || {};
    if (tr.error || tr.today_views === undefined) {
      tBox.append(mk("div", "Visitas do site", "kpi-label"),
        mk("div", "contador indisponível", "kpi-val"),
        mk("div", "serviço gaia-traffic não respondeu nesta leitura", "kpi-sub"));
    } else {
      const tk = tr.today_by_kind || {};
      const kind = (k) => (tk[k]?.views ?? 0) + " views / " + (tk[k]?.visitors ?? 0) + " visitantes";
      const paths = (tr.by_path || []).map((p) => p.k + " " + p.views).join(" • ");
      const beaconOn = (tk.human?.views ?? 0) > 0;
      tBox.append(
        mk("div", "Gente de verdade hoje (humano/beacon)", "kpi-label"),
        mk("div", kind("human"), "kpi-val"),
        mk("div", "Visitas do site hoje/total: " + tr.today_views + " / " + tr.views + " views", "kpi-sub"),
        mk("div", "Googlebot: " + kind("googlebot") + " • Outros robôs: " + kind("bot") +
          " • Interno/monitor: " + kind("internal") + " • Desconhecido: " + kind("unknown"), "kpi-sub"),
        mk("div", "Por página: " + (paths || "—"), "kpi-sub"),
        mk("div", beaconOn
          ? "Beacon ativo: visitante humano real sendo medido."
          : "Beacon instalado na fonte, ainda sem hit humano registrado (página pública servida sem o beacon / cache da Lambda).", "kpi-sub"),
        mk("div", "Atualiza a cada 10s • atualizado " + new Date().toLocaleTimeString("pt-BR") + " • /planos, /assinaturas, /tax e /contratar não contadas (Lambda)", "kpi-sub"));
    }

    // Infra tab: stability bars & resources
    $("history-summary").textContent = `${hist.healthy_samples ?? 0}/${hist.total ?? 0} saudáveis (${hist.healthy_percent ?? 0}%)`;
    const bars = $("stability-bars");
    bars.replaceChildren();
    for (const s of (hist.recent_samples || [])) {
      const b = mk("div", null, "sbar " + (s.healthy ? "ok" : "bad"));
      b.title = `${fmtDate(s.ts)} — ${s.healthy ? "HEALTHY" : "UNHEALTHY"}`;
      bars.append(b);
    }
    fillKv("host-resources", [
      ["Disco Usado", `${res.disk_used_percent ?? "—"}%`],
      ["RAM Disponível", `${res.ram_available_gib ?? "—"} / ${res.ram_total_gib ?? "—"} GiB`],
      ["Load Avg (1m/5m/15m)", Array.isArray(res.load_average) ? res.load_average.map((n) => Number(n).toFixed(2)).join(" / ") : "—"],
      ["Endpoints Públicos", `Cliente ${mon.endpoints?.cliente_https ?? "—"} | Portal ${mon.endpoints?.portal_publico ?? "—"}`]
    ]);

    // Self-heal
    const alerts = Array.isArray(sh.active_operator_alerts) ? sh.active_operator_alerts : [];
    const shPill = $("selfheal-pill");
    shPill.textContent = alerts.length ? `${alerts.length} ALERTA(S)` : "CONTROLADO (0 ALERTAS)";
    shPill.className = "pill " + (alerts.length ? "pill-err" : "pill-ok");
    fillKv("selfheal-summary", [
      ["Último Ciclo", fmtDate(sh.checked_at)],
      ["Allowlist Serviços", String(sh.allowlist_services_count ?? 0)],
      ["Allowlist Timers", String(sh.allowlist_timers_count ?? 0)],
      ["Reboot / PG Auto", "BLOQUEADOS"],
      ["Leases Reenfileirados", String(sh.lease_recovery?.requeued ?? 0)],
      ["Ações Recentes", String((sh.actions_taken || []).length)]
    ]);
    const alertBox = $("selfheal-alerts");
    alertBox.replaceChildren();
    if (!alerts.length) {
      alertBox.append(mk("div", "Nenhum circuit breaker aberto. Todos os serviços dentro da política de auto-reparo.", "list-item"));
    } else {
      for (const al of alerts) {
        alertBox.append(mk("div", `${al.unit}: ${al.reason} (${al.attempts_in_last_hour}x/h)`, "list-item"));
      }
    }

    // Watchdog table
    $("watchdog-ts").textContent = "Verificado em " + fmtDate(wd.checked_at);
    const wbody = $("watchdog-tbody");
    wbody.replaceChildren();
    for (const [k, info] of Object.entries(wd.checks || {})) {
      const tr = document.createElement("tr");
      const ok = info?.ok === true;
      const tdSt = document.createElement("td");
      tdSt.append(pill(ok ? "OK" : "FALHA", ok ? "ok" : "err"));
      const detail = ok ? JSON.stringify(info.value) : String(info?.error || "erro");
      tr.append(mk("td", k, "mono"), tdSt, mk("td", detail, "mono"));
      wbody.append(tr);
    }

    // Agents tab
    const loops = Array.isArray(ag.coordination_loops) ? ag.coordination_loops : [];
    $("agents-count-badge").textContent = `${ag.operational_count ?? 0}/${ag.total_agents ?? 13} OPERACIONAIS • Loops: ${loops.length} • Atenção: ${ag.attention_count ?? 0}`;
    const agrid = $("agents-grid");
    agrid.replaceChildren();
    for (const a of (ag.agents || [])) {
      const card = mk("div", null, "agent-card");
      const head = mk("div", null, "agent-head");
      head.append(
        mk("span", "GAIA " + a.code, "agent-code"),
        pill(a.status, a.status === "OPERACIONAL" ? "ok" : a.status === "ATENCAO" ? "warn" : "err")
      );
      const peers = Array.isArray(a.collaborates_with) ? a.collaborates_with.join(", ") : "—";
      card.append(
        head,
        mk("div", a.title),
        mk("div", `Tipo: ${a.kind} | IA Local: ${a.uses_ai ? ("Sim (" + (a.ai_model || "qwen3:8b") + ")") : "Não (Determinístico)"} | Autonomia: ${a.individual_autonomy ? "Individual & Conjunta" : "Padrão"}`, "agent-meta"),
        mk("div", `Cooperação (${(a.collaborates_with || []).length}): ${peers}`, "agent-meta mono"),
        mk("div", `Entrada: ${a.input_contract}`, "agent-meta"),
        mk("div", `Saída: ${a.output_contract}`, "agent-meta")
      );
      if (a.metrics?.queue) {
        const q = a.metrics.queue;
        card.append(mk("div", `Fila: pending=${q.pending} running=${q.running} review=${q.needs_review} done=${q.completed} fail=${q.failed}`, "agent-meta mono"));
      }
      agrid.append(card);
    }

    // DEVELOPER EVOLUTION CORE panel
    const dc = (data.developer_evolution_core && data.developer_evolution_core.status) ? data.developer_evolution_core : (ag.developer_evolution_core || {});
    const dcPill = $("devcore-status-pill");
    if (dcPill) {
      dcPill.textContent = dc.status || "INDISPONÍVEL";
      dcPill.className = "pill " + (dc.status === "OPERACIONAL" ? "pill-ok" : "pill-warn");
    }
    if ($("devcore-kv")) {
      fillKv("devcore-kv", [
        ["Host", dc.host || "PANDORA 3"],
        ["Núcleo Cognitivo", dc.cognitive_core?.model || dc.cognitive_model || "qwen3:30b-a3b"],
        ["Linguagens Verificadas", `${dc.languages_passed ?? 0}/${dc.languages_total ?? 9}`],
        ["Verificadores Ativos", `${dc.verifiers_passed ?? 0}/${dc.verifiers_total ?? 4}`],
        ["GUARDIAN", dc.guardian_passed ? "APROVADO" : "PENDENTE"],
        ["Git Evolução", dc.git_commit ? String(dc.git_commit).slice(0, 12) : "—"]
      ]);
    }
    const dcLangs = $("devcore-langs");
    if (dcLangs) {
      dcLangs.replaceChildren();
      for (const item of (dc.languages || [])) {
        dcLangs.append(mk("div", `${item.language} (${item.role}) — ${item.ok ? "OK" : "FAIL"}`, "list-item mono"));
      }
      if (!(dc.languages || []).length) dcLangs.append(mk("div", "Aguardando ciclo DEVELOPER EVOLUTION CORE.", "list-item muted"));
    }
    const dcVer = $("devcore-verifiers");
    if (dcVer) {
      dcVer.replaceChildren();
      for (const item of (dc.verifiers || [])) {
        dcVer.append(mk("div", `${item.verifier} — ${item.ok ? "VERIFICADO" : "FALHA"}`, "list-item mono"));
      }
      if (!(dc.verifiers || []).length) dcVer.append(mk("div", "Aguardando verificadores formais/estruturais.", "list-item muted"));
    }
    const sd = (data.bounded_self_deploy && data.bounded_self_deploy.enabled) ? data.bounded_self_deploy : (ag.bounded_self_deploy || {});
    if ($("selfdeploy-kv")) {
      const gov = sd.governance || {};
      const hist = sd.history || {};
      fillKv("selfdeploy-kv", [
        ["Modo", sd.enabled ? "FULL-STACK (BACK + FRONT)" : "DESATIVADO"],
        ["Alvos Allowlist", `${sd.allowlist_count ?? 5} (${sd.backend_targets_count ?? 4} Back + ${sd.frontend_targets_count ?? 1} Front)`],
        ["Promoções Reais", `${hist.promoted_total ?? 0} (Back: ${hist.backend_promoted_total ?? 0} • Front: ${hist.frontend_promoted_total ?? 0})`],
        ["Release Front Ativa", sd.frontend_current_release || "—"],
        ["Rollbacks Automáticos", String(hist.rolled_back_total ?? 0)],
        ["Teto Diário / Breaker", `${gov.daily_used ?? 0}/${gov.daily_cap ?? 6} • ${gov.circuit_breaker_tripped ? "PAUSADO" : "OK"}`]
      ]);
    }
    const sdRec = $("selfdeploy-recent");
    if (sdRec) {
      sdRec.replaceChildren();
      for (const ev of (sd.history?.recent || []).slice(0, 5)) {
        sdRec.append(mk("div", `${fmtDate(ev.created_at)} • ${ev.target} • ${ev.status} • sha:${ev.sha12 || "—"} • git:${ev.git12 || "—"}`, "list-item mono"));
      }
      if (!(sd.history?.recent || []).length) sdRec.append(mk("div", "Aguardando primeiras promoções auditadas.", "list-item muted"));
    }

    // Commercial tab
    $("readiness-summary").textContent = `10 produtos • ${cr.release_ready ?? 0}/10 release_ready • ${cr.enabled ?? 0}/10 enabled`;
    const stbody = $("services-tbody");
    stbody.replaceChildren();
    for (const svc of (data.services || [])) {
      const tr = document.createElement("tr");
      const flag = (v) => {
        const td = document.createElement("td");
        td.append(pill(v ? "SIM" : "NÃO", v ? "ok" : "warn"));
        return td;
      };
      tr.append(
        mk("td", svc.code, "mono"),
        mk("td", svc.name),
        flag(svc.production_verified),
        flag(svc.quality_verified),
        flag(svc.delivery_verified),
        flag(svc.enabled),
        flag(svc.release_ready),
        mk("td", svc.approval_reference ? String(svc.approval_reference).slice(0, 48) + "…" : "—", "mono")
      );
      stbody.append(tr);
    }

    fillKv("finance-kv", [
      ["Modo Mercado Pago", "PRODUÇÃO LIVE (SQS FIFO)"],
      ["Total Checkouts", String(fin.total_orders ?? 0)],
      ["Pedidos Elegíveis", String(fin.eligible_deliveries ?? 0)],
      ["Entregas Concluídas", String(fin.fulfilled_deliveries ?? 0)],
      ["Briefings Exportados", String(fin.briefings_count ?? 0)],
      ["Grants Download", String(fin.download_grants ?? 0)]
    ]);
    const otbody = $("orders-tbody");
    otbody.replaceChildren();
    for (const o of (fin.by_sku || [])) {
      const tr = document.createElement("tr");
      tr.append(mk("td", o.sku, "mono"), mk("td", o.phase, "mono"), mk("td", String(o.total), "mono"), mk("td", String(o.eligible), "mono"));
      otbody.append(tr);
    }

    const sqa = data.solution_qa || {};
    $("solqa-badge").textContent = `${sqa.passed ?? 0}/${sqa.total ?? 0} PASS`;
    fillKv("solqa-kv", [
      ["AUTOMATION", `${sqa.by_service?.AUTOMATION?.passed ?? 0}/${sqa.by_service?.AUTOMATION?.total ?? 0}`],
      ["SYSTEM", `${sqa.by_service?.SYSTEM?.passed ?? 0}/${sqa.by_service?.SYSTEM?.total ?? 0}`],
      ["ECOMMERCE", `${sqa.by_service?.ECOMMERCE?.passed ?? 0}/${sqa.by_service?.ECOMMERCE?.total ?? 0}`],
      ["Último QA", fmtDate(sqa.timestamp)]
    ]);
    const hlist = $("homolog-list");
    hlist.replaceChildren();
    const hsum = Array.isArray(data.homolog_summary) ? data.homolog_summary : [];
    if (hsum.length) {
      for (const r of hsum) {
        let label = r.file;
        if (r.passed !== undefined && r.total !== undefined) {
          label += ` — ${r.passed}/${r.total} ${r.status || ""}`.trim();
        } else if (r.inspected !== undefined) {
          label += ` — ${r.inspected} triados (${r.completed_internal_low_risk ?? 0} internos, ${r.escalated_mandatory_human ?? 0} humanos)`;
        } else if (r.status) {
          label += ` — ${r.status}`;
        }
        hlist.append(mk("div", label, "list-item"));
      }
    } else {
      for (const f of (data.homolog_reports || [])) {
        hlist.append(mk("div", f, "list-item"));
      }
    }

    // Prospecting & CRM tab
    const mi = crm.mail_inbound || {};
    const mipill = $("mail-inbound-pill");
    mipill.textContent = mi.can_read_inbox ? "ENVIO + LEITURA ATIVOS" : "SOMENTE ENVIO";
    mipill.className = "pill " + (mi.can_read_inbox ? "pill-ok" : "pill-warn");
    fillKv("crm-kv", [
      ["Contas Verificadas", String(crm.verified_accounts ?? 0)],
      ["Contas Vinculadas", String(crm.linked_accounts ?? 0)],
      ["Clientes CRM", String(crm.customers_total ?? 0)],
      ["Contatos Autorizados", String(crm.authorized_contacts ?? 0)],
      ["Opt-Out Ativos", String(crm.opted_out_contacts ?? 0)],
      ["Candidatos E-mail", String(crm.mail_candidates ?? 0)],
      ["Envios Comerciais", String(crm.commercial_emails_sent ?? 0)],
      ["Mensagens Inbound Lidas", String(crm.inbound_seen_total ?? 0)],
      ["Pedidos Reivindicáveis", String((data.wave8_governance || {}).claimable_orders ?? "—")],
      ["Espelho Pedidos", String((data.wave8_governance || {}).order_mirror ?? "—")],
      ["Itens Workspace", String((data.wave8_governance || {}).workspace_items ?? "—")],
      ["Timer Portal Sync", (data.wave8_governance || {}).portal_sync_timer_active === true ? "ATIVO" : (data.wave8_governance || {}).portal_sync_timer_active === false ? "INATIVO" : "—"]
    ]);
    const qsum = data.queue_summary || {};
    const w8 = data.wave8_governance || {};
    $("queue-total-badge").textContent = `Total fila: ${qsum.total ?? 0}`;
    fillKv("queue-kv", [
      ["Pending", String(qsum.pending ?? 0)],
      ["Running", String(qsum.running ?? 0)],
      ["Needs Review", String(qsum.needs_review ?? 0)],
      ["Completed", String(qsum.completed ?? 0)],
      ["Failed", String(qsum.failed ?? 0)],
      ["Chamados Suporte Abertos", String(crm.open_support_tickets ?? 0)],
      ["Exceções Humanas", String(w8.exception_mandatory_human ?? "—")],
      ["Ciclos Autorrevisão", String(w8.review_cycle_runs ?? "—")],
      ["Memória Agentes", String(w8.agent_memory_entries ?? "—")],
      ["Timer Autorrevisão", w8.autorrevisao_timer_active === true ? "ATIVO" : w8.autorrevisao_timer_active === false ? "INATIVO" : "—"]
    ]);
    $("pncp-meta").textContent = `Editais únicos: ${dossie.unique_editais ?? 0} • Compatíveis: ${dossie.compatible_editais_count ?? 0}`;
    renderPncpTable($("pncp-service-filter").value);
    renderPrivateOpportunitiesTable(data.private_opportunities || {});

    // Governance tab
    $("drill-pill").textContent = drill.passed ? "DRILL APROVADO" : "PENDENTE";
    $("drill-pill").className = "pill " + (drill.passed ? "pill-ok" : "pill-warn");
    fillKv("backup-kv", [
      ["Último Drill Isolado", fmtDate(drill.timestamp)],
      ["Backups gaia_nemisis", `${drill.retention_counts?.gaia_nemisis ?? 0}/${drill.retention_counts?.policy_max ?? 30}`],
      ["Backups gaia_nemisis_auth", `${drill.retention_counts?.gaia_nemisis_auth ?? 0}/${drill.retention_counts?.policy_max ?? 30}`],
      ["Restore Postgres Nemisis", `${drill.restored_nemisis?.services_enabled ?? "—"}/${drill.restored_nemisis?.services ?? "—"} serviços`],
      ["Restore Postgres Auth", `${drill.restored_auth?.verified_users ?? "—"} conta(s) verificada(s)`],
      ["Restore orders.sqlite3", `${drill.restored_orders_sqlite?.integrity_check ?? "—"} (${drill.restored_orders_sqlite?.billing_orders ?? 0} pedidos)`]
    ]);
    $("manifest-pill").textContent = man.rollback_verification?.rollback_drill_ok ? "SHA-256 + ROLLBACK OK" : "PENDENTE";
    fillKv("manifest-kv", [
      ["Gerado em", fmtDate(man.generated_at)],
      ["Arquivos Inventariados", String(man.file_count ?? 0)],
      ["Release UI Ativa", man.client_release || "—"],
      ["Drill de Rollback", man.rollback_verification?.rollback_drill_ok ? "APROVADO" : "PENDENTE"],
      ["Proposta Offsite", drill.offsite_backup_proposal || "Aguardando aprovação de custo"]
    ]);

    const atbody = $("audit-tbody");
    atbody.replaceChildren();
    for (const ev of (data.audit_log || [])) {
      const tr = document.createElement("tr");
      tr.append(mk("td", fmtDate(ev.created_at), "mono"), mk("td", ev.action, "mono"), mk("td", JSON.stringify(ev.detail || {}), "mono"));
      atbody.append(tr);
    }
    if (!(data.audit_log || []).length) {
      const tr = document.createElement("tr");
      const td = mk("td", "Nenhum evento registrado.", "muted");
      td.colSpan = 3;
      tr.append(td);
      atbody.append(tr);
    }
  }

  // Sem cache-bust na query: o gateway rejeita query nao permitida com
  // HTTP 400 em /api/admin/overview e /api/admin/users (regressao v31,
  // 2026-12-23). cache:"no-store" ja impede cache sem tocar na URL.
  async function fetchOverview(useBearer) {
    return fetch("/api/admin/overview", {
      credentials: "same-origin",
      headers: useBearer ? authHeaders() : {},
      cache: "no-store"
    });
  }

  async function loadOverview(silentInit = false, attempt = 0) {
    let r;
    try {
      r = await fetchOverview(true);
    } catch {
      if (attempt < 2) {
        await new Promise((res) => setTimeout(res, 700 * (attempt + 1)));
        return loadOverview(silentInit, attempt + 1);
      }
      // Falha transitoria de rede nao desloga: mantem o painel se ja carregou.
      if (lastOverview) { showShell(); return false; }
      showGate("Falha de comunicacao ao consultar telemetria administrativa.", true);
      return false;
    }
    if ((r.status === 401 || r.status === 403) && getToken()) {
      // Token velho/expirado em sessionStorage nao pode derrubar a sessao
      // valida do cookie HttpOnly: tenta uma vez so com cookie.
      try {
        const r2 = await fetchOverview(false);
        if (r2.ok) {
          setToken("");
          try { sessionStorage.removeItem(FALLBACK_KEY); } catch {}
          r = r2;
        } else if (r2.status !== 401 && r2.status !== 403) {
          r = r2;
        }
      } catch {}
    }
    if (r.status === 401) {
      setToken("");
      try { sessionStorage.removeItem(FALLBACK_KEY); } catch {}
      showGate(
        silentInit
          ? "Autentique-se com a conta de administrador autorizada."
          : "Sessão expirada ou ausente. Faça login novamente.",
        !silentInit
      );
      return false;
    }
    if (r.status === 403) {
      setToken("");
      showGate("Acesso negado (HTTP 403): este painel é exclusivo do administrador usaesuporte@gmail.com.", true);
      return false;
    }
    if (!r.ok) {
      // Erro transitorio (400/429/5xx) nao e logout: tenta de novo e,
      // se o painel ja estava carregado, mantem a sessao/painel visivel.
      if (attempt < 2) {
        await new Promise((res) => setTimeout(res, 700 * (attempt + 1)));
        return loadOverview(silentInit, attempt + 1);
      }
      if (lastOverview) { showShell(); return false; }
      showGate("Falha ao consultar telemetria administrativa (HTTP " + r.status + ").", true);
      return false;
    }
    const j = await r.json().catch(() => null);
    if (!j || !j.success || !j.data) {
      if (attempt < 2) {
        await new Promise((res) => setTimeout(res, 700 * (attempt + 1)));
        return loadOverview(silentInit, attempt + 1);
      }
      if (lastOverview) { showShell(); return false; }
      showGate("Resposta inválida da API administrativa.", true);
      return false;
    }
    showShell();
    renderOverview(j.data);
    return true;
  }

  // Login submit
  $("admin-login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("admin-login-btn");
    const st = $("admin-login-status");
    btn.disabled = true;
    st.className = "status-msg";
    st.textContent = "Verificando credenciais...";
    try {
      const email = $("admin-email").value.trim().toLowerCase();
      const senha = $("admin-password").value;
      const r = await fetch("/auth/login", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha })
      });
      const d = await r.json().catch(() => ({}));
      const tok = d?.token || d?.data?.token || d?.accessToken || d?.data?.accessToken;
      if (!r.ok || !tok) {
        st.className = "status-msg err";
        st.textContent = d?.message || "Não foi possível autenticar. Confira e-mail e senha.";
        return;
      }
      setToken(tok);
      $("admin-password").value = "";
      await loadOverview();
    } catch {
      st.className = "status-msg err";
      st.textContent = "Erro de comunicação com o serviço de autenticação.";
    } finally {
      btn.disabled = false;
    }
  });

  // Tabs
  document.querySelectorAll(".tab").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".tab").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      const target = $("panel-" + btn.dataset.tab);
      if (target) target.classList.add("active");
    });
  });

  $("pncp-service-filter").addEventListener("change", (e) => renderPncpTable(e.target.value));
  $("btn-refresh").addEventListener("click", () => loadOverview());
  $("btn-logout").addEventListener("click", async () => {
    try {
      await fetch("/auth/logout", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: "{}"
      });
    } catch {}
    setToken("");
    try { sessionStorage.removeItem(FALLBACK_KEY); } catch {}
    showGate("Sessão administrativa encerrada e revogada com segurança.", false);
  });

  // Live AI Agent Console
  $("agent-run-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("console-run-btn");
    const out = $("console-output");
    const agent = $("console-agent").value;
    const prompt = $("console-prompt").value.trim();
    if (prompt.length < 5) return;
    btn.disabled = true;
    out.textContent = `[${new Date().toLocaleTimeString("pt-BR")}] Executando GAIA ${agent} localmente via Ollama qwen3:30b-a3b/8b + revisão GUARDIAN...`;
    try {
      const r = await fetch("/api/admin/agent-run", {
        method: "POST",
        credentials: "same-origin",
        headers: authHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ agent, prompt })
      });
      if (r.status === 401) {
        setToken("");
        try { sessionStorage.removeItem(FALLBACK_KEY); } catch {}
        return showGate("Sessão expirada.", true);
      }
      const j = await r.json().catch(() => ({}));
      if (r.ok && j.success && j.data) {
        const flags = Array.isArray(j.data.review_flags) ? j.data.review_flags.join(" | ") : "OK";
        out.textContent = `AGENTE: GAIA ${agent}\nGUARDIAN: ${flags}\n---\n${j.data.response || ""}`;
      } else {
        out.textContent = `ERRO (HTTP ${r.status}): ${j.message || j.error || "Falha ao executar agente."}`;
      }
    } catch {
      out.textContent = "Erro de rede ao acionar console de agentes.";
    } finally {
      btn.disabled = false;
    }
  });

  // Auto-init via cookie HttpOnly (ou sessionStorage se presente)
  loadOverview(true);
  // Atualizacao automatica: snapshot do servidor regenera a cada 1 min;
  // sem polling a pagina ficava congelada no primeiro carregamento.
  setInterval(() => {
    if (document.hidden) return;
    if ($("admin-shell").classList.contains("hidden")) return;
    loadOverview(true).catch(() => {});
  }, 10000);
})();

// Painel admin de usuarios (aditivo 2026-12-15)
(function(){
  const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const tok=()=>sessionStorage.getItem("gaia_admin_token")||sessionStorage.getItem("gaia_session_token")||"";
  let _usersBusy=false,_usersQueued=false;
  async function loadUsers(manual){if(_usersBusy){if(manual)_usersQueued=true;return;}_usersBusy=true;
    const btn=document.getElementById("users-refresh"),st=document.getElementById("users-status");
    if(manual){if(btn){btn.disabled=true;btn.textContent="Atualizando...";}if(st)st.textContent="Atualizando usuarios "+new Date().toLocaleTimeString("pt-BR")+"...";}
    try{await loadUsersInner();if(manual&&st)st.textContent="Usuarios atualizados "+new Date().toLocaleTimeString("pt-BR")+".";}
    catch(e){const el=document.getElementById("users-summary");if(el)el.textContent="Erro ao carregar usuarios: "+(e&&e.message||e);if(st)st.textContent="Falha ao atualizar: "+(e&&e.message||e);}
    finally{_usersBusy=false;if(btn){btn.disabled=false;btn.textContent="Atualizar";}if(_usersQueued){_usersQueued=false;loadUsers(true);}}}
async function loadUsersInner(){const _s=document.getElementById("users-summary");if(_s&&!_s.dataset.loaded)_s.textContent="Buscando usuarios...";
    const q=document.getElementById("users-search")?.value||"";
    // Sem "_=" na query: gateway so permite search/limit/offset e responde
    // HTTP 400 ao cache-bust (regressao v31). no-store impede cache.
    const _url="/api/admin/users?limit=100&search="+encodeURIComponent(q);
    let r=await fetch(_url,{credentials:'same-origin',cache:'no-store',headers:tok()?{Authorization:"Bearer "+tok()}:{}});
    if((r.status===401||r.status===403)&&tok()){
      // Token velho nao derruba cookie valido: tenta so com cookie.
      try{const r2=await fetch(_url,{credentials:'same-origin',cache:'no-store',headers:{}});
        if(r2.ok){try{sessionStorage.removeItem("gaia_admin_token");sessionStorage.removeItem("gaia_session_token");}catch{}r=r2;}
        else if(r2.status!==401&&r2.status!==403)r=r2;}catch{}
    }
    const d=await r.json().catch(()=>({}));
    const tb=document.getElementById("users-tbody"); if(!tb) return;
    if(!r.ok||!d.success){const _s2=document.getElementById("users-summary");_s2.textContent=(r.status===401||r.status===403?"Sem acesso admin ou sessao expirada (":"Falha transitoria ao carregar usuarios (")+r.status+").";if(!_s2.dataset.loaded)tb.innerHTML="";return;}
    const data=d.data;
    const _el=document.getElementById("users-summary");_el.dataset.loaded="1";_el.textContent="Total: "+data.total+" | verificados: "+data.verified+" | por plano (pagina): "+JSON.stringify(data.by_plan_page||{})+" | atualizado "+new Date().toLocaleTimeString("pt-BR");
    tb.innerHTML=(data.users||[]).map(u=>"<tr><td>"+esc(u.email)+"</td><td>"+esc(u.nome)+"</td><td>"+esc(u.plan_sku)+(u.plan_status?" ("+esc(u.plan_status)+")":"")+"</td><td>"+(u.verified?"sim":"nao")+"</td><td>"+esc(String(u.criado_em||"").slice(0,10))+"</td><td><button type=\"button\" data-del=\""+esc(u.id)+"\" data-email=\""+esc(u.email)+"\">Excluir</button></td></tr>").join("");
    tb.querySelectorAll("[data-del]").forEach(b=>b.addEventListener("click",async()=>{
      const email=b.getAttribute("data-email");
      const typed=prompt("Excluir usuario definitivamente? Digite o e-mail exato para confirmar: "+email);
      if(typed===null) return;
      const rr=await fetch("/api/admin/users/delete",{method:"POST",credentials:'same-origin',headers:Object.assign({"Content-Type":"application/json"},tok()?{Authorization:"Bearer "+tok()}:{}),body:JSON.stringify({user_id:b.getAttribute("data-del"),confirm_email:typed})});
      const dd=await rr.json().catch(()=>({}));
      document.getElementById("users-status").textContent=rr.ok&&dd.success?("Usuario excluido: "+email):("Exclusao recusada: "+(dd.code||rr.status));
      loadUsers();
    }));
  }
  document.addEventListener("click",e=>{if(e.target&&e.target.id==="users-refresh"){e.preventDefault();loadUsers(true);}});
  document.getElementById("users-search")?.addEventListener("input",()=>setTimeout(loadUsers,400));
  if(document.getElementById("panel-users")) loadUsers();
  setInterval(()=>{if(!document.hidden)loadUsers();},10000);
})();
