/* GAIA Admin Expansion Dashboard (v4 — A10 GPU live + OpenHands telemetry + Plan Split + Mautic 29/29) */
(function () {
  'use strict';
  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }
  function render(data) {
    var az = data.azure || {};
    var mk = data.marketing || {};
    var vm = az.vm_a10_david || {};
    var gpt = az.gpt4o || {};
    var g54 = az.gpt5_4_mini || {};
    var em = az.email_acs || {};
    var lim = mk.new_azure_limits || {};
    var bn = mk.bottleneck || {};
    var taxDb = mk.tax_prospecting_db || {};
    var lc = mk.tax_last_cycle || {};
    var qs = gpt.quota_summary || {};
    var rfb = az.rfb_watcher || {};
    var term = az.terminal_ubuntu || {};
    var ps = az.plan_entitlement_split || {};
    var ohSum = az.openhands_summary || {};
    var ohRuns = data.openhands_runs || [];

    var ab = document.getElementById('exp-azure-badge');
    if (ab) ab.textContent = (vm.worker_8787_reachable ? 'A10 GPU ATIVO 24/7' : (vm.last_verified_power || 'DESCONHECIDO').toUpperCase());
    var aBody = document.getElementById('exp-azure-body');
    if (aBody) {
      var wStatus = vm.worker_8787_reachable
        ? ('ATIVO (' + esc(vm.gpu_name || 'NVIDIA A10-24Q') + ' · ' + esc(vm.vram_total_mib || 24512) + ' MiB · driver ' + esc(vm.driver_version || '') + ' · jobs: ' + esc(vm.jobs_recorded || 0) + ')')
        : esc(vm.worker_8787_status || 'aguardando');
      aBody.innerHTML =
        '<div><strong>vm-a10-david:</strong> ' + esc(vm.vm_size || '—') + ' · <strong>' + esc(vm.last_verified_power || '—') + '</strong> · Worker 8787: <strong>' + wStatus + '</strong></div>' +
        '<div><strong>Auto-Shutdown:</strong> ' + esc(vm.auto_shutdown || '—') + ' (' + esc(vm.policy || '') + ')</div>' +
        '<div><strong>GPT-4o (' + esc(gpt.region || '—') + '):</strong> ' + (gpt.env_configured ? 'Configurado (ATIVO)' : 'Pendente') + ' · Bloqueio por custo: <strong>' + (gpt.cost_blocking ? 'Sim' : 'NÃO (monitor/alerta)') + '</strong></div>' +
        '<div><strong>GPT-5.4-mini (' + esc(g54.region || '—') + '):</strong> ' + esc(g54.status || '—') + ' · ' + esc(g54.sku || '') + ' ' + esc(g54.capacity_tpm_k || 0) + 'K TPM · <em>Nunca disfarçado de Astra</em></div>' +
        '<div><strong>Astra 6.3:</strong> ' + esc(qs.astra_6_3_status || 'bloqueado externo') + '</div>' +
        '<div><strong>Ledger real (Azure):</strong> ' + esc(gpt.ledger_calls || 0) + ' chamadas · ' + esc(gpt.ledger_total_tokens || 0) + ' tokens · US$ ' + esc(gpt.ledger_estimated_cost_usd || 0) + ' · Bloqueios cota: ' + esc(qs.quota_blocks || 0) + ' · Alertas custo: ' + esc(gpt.ledger_cost_alerts || 0) + '</div>' +
        '<div style="margin-top:6px;"><strong>Contas &amp; Assinaturas (reconciliação real):</strong> ' + esc(ps.auth_users_total || 0) + ' contas (' + esc(ps.auth_users_verified || 0) + ' verificadas) · ' + esc(ps.active_paid_subscriptions || 0) + ' assinaturas pagas ativas · ' + esc(ps.free_accounts_estimated || 0) + ' contas Free</div>' +
        '<div style="margin-top:6px;"><strong>Terminal Ubuntu:</strong> ' + esc(term.mode || 'aws_ssm_session_manager_audited') + ' · Shell web público: <strong>' + (term.public_web_shell_exposed ? 'EXPOSTO' : 'BLOQUEADO') + '</strong></div>';
    }

    var mb = document.getElementById('exp-mautic-badge');
    if (mb) mb.textContent = mk.mautic_installed ? 'ATIVO' : 'OFFLINE';
    var mBody = document.getElementById('exp-mautic-body');
    if (mBody) {
      var segs = (mk.mother_segments || []).map(function (s) { return esc(s.segment); }).join(', ');
      mBody.innerHTML =
        '<div><strong>Domínio Azure Email:</strong> ' + esc(em.domain || mk.domain || '—') + ' (' + esc(em.dns_status || '—') + ')</div>' +
        '<div><strong>Remetentes:</strong> ' + esc((em.senders || []).join(', ') || '—') + '</div>' +
        '<div><strong>Teste interno:</strong> ' + esc(em.test_send_status || '—') + '</div>' +
        '<div><strong>Mautic 5.2.12:</strong> ' + (mk.mautic_installed ? 'Instalado & HTTP 200 (127.0.0.1:8088)' : 'Pendente') + '</div>' +
        '<div><strong>5 Segmentos-mãe:</strong> ' + (segs || '—') + '</div>' +
        '<div><strong>Supressão permanente (hashes):</strong> ' + esc(mk.suppression_total || 0) + '</div>';
    }

    var bnBox = document.getElementById('exp-bottleneck-box');
    if (bnBox) {
      var rfbLines = (rfb.repos || []).map(function (rp) {
        return '<code>' + esc(rp.key) + ' ' + esc(rp.pinned_version) + ' (' + esc(rp.local_head || rp.pinned_commit) + ' → ' + esc(rp.remote_head || '?') + (rp.update_available ? ' UPDATE!' : ' OK') + ')</code>';
      }).join(' · ');
      var ohList = (ohSum.recent && ohSum.recent.length) ? ohSum.recent : ohRuns;
      var ohHtml = ohList.slice(0, 6).map(function (r) {
        return '<li><code>' + esc(r.project || r.run_id || 'run') + '</code> (' + esc(r.user || 'admin') + ' · ' + esc(r.plan || '—') + ') · <strong>' + esc(r.status || '—') + '</strong> · commit <code>' + esc((r.git_commit || r.commit || '').slice(0, 7) || '—') + '</code> · ' + esc(r.tokens || 0) + ' tok · ' + esc(r.files_count != null ? r.files_count : (r.files_changed || []).length) + ' arq</li>';
      }).join('');
      var ohStats = ohSum.total_runs != null
        ? (' (' + esc(ohSum.total_runs) + ' total · ' + esc(ohSum.passed) + ' passed · ' + esc(ohSum.failed) + ' failed · ' + esc(ohSum.total_files_generated) + ' arquivos · ' + esc(ohSum.total_tokens) + ' tok · EXE builds: ' + esc(ohSum.exe_builds_passed || 0) + '/' + esc(ohSum.exe_builds_total || 0) + ' (falhas: ' + esc(ohSum.exe_builds_failed || 0) + ', downloads: ' + esc(ohSum.exe_downloads_total || 0) + ') · Vídeos Avatar MP4: ' + esc(ohSum.video_builds_passed || 0) + '/' + esc(ohSum.video_projects_total || 0) + ' (falhas: ' + esc(ohSum.video_builds_failed || 0) + ', downloads: ' + esc(ohSum.video_downloads_total || 0) + ') · bloqueios cota: ' + esc(ohSum.quota_blocks_total || 0) + ')')
        : (' (' + ohRuns.length + ')');
      var exeBuildsHtml = (ohSum.recent_builds && ohSum.recent_builds.length)
        ? ('<div style="margin-top:8px;"><strong>Builds Executáveis (.exe) Recentes:</strong><ul style="margin:4px 0 0 18px;">' + ohSum.recent_builds.slice(0, 6).map(function (b) {
            return '<li><code>' + esc(b.filename || b.project) + '</code> (' + esc(b.user) + ' · ' + esc(b.plan) + ') · <strong>' + esc(b.status) + '</strong> · ' + esc(Math.round((b.size_bytes || 0) / 1024)) + ' KB · sha256:<code>' + esc(b.sha256 || '—') + '</code> · Defender:' + esc(b.defender || '—') + ' · ' + esc(b.duration_ms || 0) + 'ms · downloads:' + esc(b.downloads || 0) + '</li>';
          }).join('') + '</ul></div>')
        : '';
      var vidBuildsHtml = (ohSum.recent_videos && ohSum.recent_videos.length)
        ? ('<div style="margin-top:8px;"><strong>Vídeos com Avatar &amp; Voz Neural (Azure A10):</strong><ul style="margin:4px 0 0 18px;">' + ohSum.recent_videos.slice(0, 6).map(function (v) {
            return '<li><code>' + esc(v.project) + '</code> (' + esc(v.user) + ' · ' + esc(v.plan) + ') · <strong>' + esc(v.status) + '</strong> · ' + esc(v.aspect) + ' (' + esc(v.resolution || '—') + ', ' + esc(v.duration_sec || 0) + 's, ' + esc(Math.round((v.size_bytes || 0) / 1024)) + ' KB) · voz:' + esc(v.voice || '—') + ' · render:' + esc(v.render_ms || 0) + 'ms · downloads:' + esc(v.downloads || 0) + (v.error ? (' · erro:' + esc(v.error)) : '') + '</li>';
          }).join('') + '</ul></div>')
        : '';
      bnBox.innerHTML =
        '<div><strong>Teto antigo Gmail/Google:</strong> ' + esc(mk.legacy_gmail_cap || 60) + '/dia &nbsp;→&nbsp; ' +
        '<strong>Novo Azure Email:</strong> ' + esc(lim.azure_per_min || 30) + '/min · ' + esc(lim.azure_per_hour || 100) + '/hora ' +
        '(uso hora atual: <strong>' + esc(lim.hour_utilization_pct || 0) + '%</strong> · pedido aumento cota: <strong>' + (lim.quota_upgrade_recommended ? 'SIM' : 'NÃO') + '</strong>)</div>' +
        '<div style="margin-top:6px;"><strong>Base GAIA TAX (PostgreSQL):</strong> ' + esc(taxDb.total || 0) + ' leads em ' + esc(taxDb.ufs || 0) + ' UFs · ' +
        esc(taxDb.active || 0) + ' ativos · ' + esc(taxDb.opt_out || 0) + ' opt-out</div>' +
        '<div style="margin-top:6px;"><strong>Gargalo diagnosticado:</strong> <code>' + esc(bn.code || '—') + '</code> — ' + esc(bn.detail || '—') + '</div>' +
        '<div style="margin-top:8px;"><strong>RFB Watcher (somente leitura, sem auto-upgrade):</strong> ' + (rfbLines || 'aguardando') + '</div>' +
        '<div style="margin-top:8px;"><strong>OpenHands — Meus Projetos &amp; Telemetria' + ohStats + ':</strong>' + (ohHtml ? '<ul style="margin:4px 0 0 18px;">' + ohHtml + '</ul>' : ' nenhuma') + '</div>' +
        exeBuildsHtml + vidBuildsHtml;
    }

    var tWrap = document.getElementById('exp-targets-wrap');
    if (tWrap) {
      var rows = (mk.daily_targets || []).map(function (t) {
        return '<tr><td>' + esc(t.arm) + '</td><td>' + esc(t.locale) + '</td><td>' + esc(t.target_captured) + '</td><td>' + esc(t.target_qualified) + '</td><td>' + esc(t.target_mautic_synced) + '</td><td>' + esc(t.target_emails_sent) + '</td></tr>';
      }).join('');
      var qByPlan = (qs.by_plan || []).map(function (p) {
        return '<tr><td>' + esc(p.plan) + '</td><td>' + esc(p.calls) + '</td><td>' + esc(p.blocks) + '</td><td>' + esc(p.tokens) + '</td><td>US$ ' + esc(p.cost_usd) + '</td></tr>';
      }).join('');
      var qByModel = (qs.by_model || []).map(function (m) {
        return '<code>' + esc(m.provider) + ':' + esc(m.model) + ' (' + esc(m.calls) + ' calls, ' + esc(m.tokens) + ' tok)</code>';
      }).join(' · ');
      tWrap.innerHTML =
        '<div class="table-scroll"><table style="width:100%;border-collapse:collapse;font-size:0.86rem;"><thead><tr><th align="left">Ferramenta</th><th align="left">Idioma</th><th align="left">Meta Captação/dia</th><th align="left">Meta Qualif./dia</th><th align="left">Meta Mautic/dia</th><th align="left">Meta Envios/dia</th></tr></thead><tbody>' + rows + '</tbody></table></div>' +
        (qByPlan ? '<div style="margin-top:12px;"><strong>Cotas &amp; Uso por Plano (backend enforcement):</strong><div class="table-scroll"><table style="width:100%;border-collapse:collapse;font-size:0.84rem;margin-top:4px;"><thead><tr><th align="left">Plano</th><th align="left">Chamadas</th><th align="left">Bloqueios Cota</th><th align="left">Tokens</th><th align="left">Custo Monit.</th></tr></thead><tbody>' + qByPlan + '</tbody></table></div></div>' : '') +
        (qByModel ? '<div style="margin-top:8px;"><strong>Modelos reais que responderam:</strong> ' + qByModel + '</div>' : '');
    }

    var sWrap = document.getElementById('exp-sources-wrap');
    if (sWrap) {
      var sc = lc.source_counts || {};
      var items = Object.keys(sc).map(function (k) { return '<code>' + esc(k) + ': ' + esc(sc[k]) + '</code>'; }).join(' · ');
      sWrap.innerHTML = '<strong>Último ciclo (' + esc(lc.at || '—') + '):</strong> ' + esc(lc.stored_count || 0) + ' gravados, ' + esc(lc.drafts_created || 0) + ' drafts · ' + (items || '—');
    }

    var interU = document.getElementById('inter-updated');
    if (interU) interU.textContent = mk.updated_at || '—';
    var interT = document.getElementById('inter-timeline');
    if (interT) {
      interT.innerHTML =
        '<ul>' +
        '<li><strong>' + esc(az.updated_at || '—') + '</strong> — Azure 24/7: vm-a10-david ativa (' + esc(vm.gpu_name || 'A10') + ', worker 8787=' + (vm.worker_8787_reachable ? 'OK' : 'pendente') + '). GPT-4o + GPT-5.4-mini ativos.</li>' +
        '<li><strong>' + esc(em.test_send_status || '—') + '</strong> — Teste real Azure Email (mail.lamayoai.com).</li>' +
        '<li><strong>' + esc(lc.at || '—') + '</strong> — Ciclo prospecção 27 UFs: ' + esc(lc.stored_count || 0) + ' captados, gargalo=<code>' + esc(bn.code || '—') + '</code>.</li>' +
        '<li><strong>' + esc(rfb.updated_at || '—') + '</strong> — RFB Watcher: ' + esc(rfb.repos_checked || 0) + ' repos monitorados, ' + esc(rfb.updates_available || 0) + ' updates disponíveis.</li>' +
        '</ul>';
    }
  }

  function load() {
    fetch('/api/admin/expansion', { credentials: 'include' })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) { if (d && d.success) render(d); })
      .catch(function () {});
  }

  function bind() {
    document.querySelectorAll('.tab[data-tab="expansion"], .tab[data-tab="interaction"]').forEach(function (btn) {
      btn.addEventListener('click', load);
    });
    setTimeout(load, 1200);
    setInterval(function () { if (!document.hidden) load(); }, 60000);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
