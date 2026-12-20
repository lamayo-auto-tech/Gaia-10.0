/* GAIA Admin Expansion Dashboard (Onda 5 - real data only, zero inline scripts) */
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
    var em = az.email_acs || {};
    var lim = mk.new_azure_limits || {};
    var bn = mk.bottleneck || {};
    var taxDb = mk.tax_prospecting_db || {};
    var lc = mk.tax_last_cycle || {};

    var ab = document.getElementById('exp-azure-badge');
    if (ab) ab.textContent = (vm.last_verified_power || 'DESCONHECIDO').toUpperCase();
    var aBody = document.getElementById('exp-azure-body');
    if (aBody) {
      aBody.innerHTML =
        '<div><strong>vm-a10-david:</strong> ' + esc(vm.vm_size || '—') + ' · <strong>' + esc(vm.last_verified_power || '—') + '</strong></div>' +
        '<div><strong>Auto-Shutdown:</strong> ' + esc(vm.auto_shutdown || '—') + ' (' + esc(vm.policy || '') + ')</div>' +
        '<div><strong>GPT-4o (' + esc(gpt.region || '—') + '):</strong> ' + (gpt.env_configured ? 'Configurado (ATIVO)' : 'Pendente') + ' · Bloqueio por custo: <strong>' + (gpt.cost_blocking ? 'Sim' : 'NÃO (monitor/alerta)') + '</strong></div>' +
        '<div><strong>Ledger real:</strong> ' + esc(gpt.ledger_calls || 0) + ' chamadas · ' + esc(gpt.ledger_total_tokens || 0) + ' tokens · US$ ' + esc(gpt.ledger_estimated_cost_usd || 0) + ' · Alertas: ' + esc(gpt.ledger_cost_alerts || 0) + '</div>';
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
      bnBox.innerHTML =
        '<div><strong>Teto antigo Gmail/Google:</strong> ' + esc(mk.legacy_gmail_cap || 60) + '/dia &nbsp;→&nbsp; ' +
        '<strong>Novo Azure Email:</strong> ' + esc(lim.azure_per_min || 30) + '/min · ' + esc(lim.azure_per_hour || 100) + '/hora ' +
        '(uso hora atual: <strong>' + esc(lim.hour_utilization_pct || 0) + '%</strong> · pedido aumento cota: <strong>' + (lim.quota_upgrade_recommended ? 'SIM' : 'NÃO') + '</strong>)</div>' +
        '<div style="margin-top:6px;"><strong>Base GAIA TAX (PostgreSQL):</strong> ' + esc(taxDb.total || 0) + ' leads em ' + esc(taxDb.ufs || 0) + ' UFs · ' +
        esc(taxDb.active || 0) + ' ativos · ' + esc(taxDb.opt_out || 0) + ' opt-out</div>' +
        '<div style="margin-top:6px;"><strong>Gargalo diagnosticado:</strong> <code>' + esc(bn.code || '—') + '</code> — ' + esc(bn.detail || '—') + '</div>';
    }

    var tWrap = document.getElementById('exp-targets-wrap');
    if (tWrap) {
      var rows = (mk.daily_targets || []).map(function (t) {
        return '<tr><td>' + esc(t.arm) + '</td><td>' + esc(t.locale) + '</td><td>' + esc(t.target_captured) + '</td><td>' + esc(t.target_qualified) + '</td><td>' + esc(t.target_mautic_synced) + '</td><td>' + esc(t.target_emails_sent) + '</td></tr>';
      }).join('');
      tWrap.innerHTML = '<table style="width:100%;border-collapse:collapse;font-size:0.86rem;"><thead><tr><th align="left">Ferramenta</th><th align="left">Idioma</th><th align="left">Meta Captação/dia</th><th align="left">Meta Qualif./dia</th><th align="left">Meta Mautic/dia</th><th align="left">Meta Envios/dia</th></tr></thead><tbody>' + rows + '</tbody></table>';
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
        '<li><strong>' + esc(az.updated_at || '—') + '</strong> — Azure 24/7: vm-a10-david em execução (auto-shutdown removido).</li>' +
        '<li><strong>' + esc(em.test_send_status || '—') + '</strong> — Teste real Azure Email (mail.lamayoai.com).</li>' +
        '<li><strong>' + esc(lc.at || '—') + '</strong> — Ciclo prospecção 27 UFs: ' + esc(lc.stored_count || 0) + ' captados, gargalo=<code>' + esc(bn.code || '—') + '</code>.</li>' +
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
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
