/* Pandora One — OpenHands Dev Agent UI Panel (external, CSP 'self', Dark/Light safe) */
(function () {
  'use strict';

  function getAuthHeader() {
    try {
      var tok = localStorage.getItem('gaia_token') || localStorage.getItem('gaia_session') || localStorage.getItem('token') || '';
      return tok ? { 'Authorization': 'Bearer ' + tok } : {};
    } catch (e) {
      return {};
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function injectStyle() {
    if (document.getElementById('oh-ui-style')) return;
    var st = document.createElement('style');
    st.id = 'oh-ui-style';
    st.textContent =
      '#oh-panel{position:fixed;right:18px;bottom:86px;width:min(420px,calc(100vw - 32px));max-height:72vh;overflow:auto;z-index:9990;' +
      'background:rgba(15,23,42,.97);color:#f1f5f9;border:1px solid rgba(56,189,248,.45);border-radius:14px;padding:14px 16px;' +
      'box-shadow:0 18px 48px rgba(0,0,0,.45);font:13px/1.45 system-ui,-apple-system,sans-serif;}' +
      'html[data-theme="light"] #oh-panel,html[data-gaia-theme="light"] #oh-panel{background:#ffffff;color:#0f172a;border-color:rgba(14,116,144,.4);}' +
      '#oh-panel[hidden]{display:none!important;}' +
      '#oh-panel h3{margin:0 0 8px;font-size:14px;display:flex;justify-content:space-between;align-items:center;}' +
      '#oh-panel textarea,#oh-panel input{width:100%;box-sizing:border-box;border-radius:8px;padding:8px 10px;border:1px solid rgba(148,163,184,.4);background:rgba(30,41,59,.8);color:#f8fafc;margin-bottom:8px;font:12.5px system-ui;}' +
      'html[data-theme="light"] #oh-panel textarea,html[data-gaia-theme="light"] #oh-panel textarea,html[data-theme="light"] #oh-panel input,html[data-gaia-theme="light"] #oh-panel input{background:#f8fafc;color:#0f172a;border-color:#cbd5e1;}' +
      '#oh-panel .oh-btn{background:#0284c7;color:#fff;border:0;border-radius:8px;padding:7px 12px;cursor:pointer;font-weight:600;font-size:12.5px;}' +
      '#oh-panel .oh-btn-sec{background:transparent;color:inherit;border:1px solid rgba(148,163,184,.45);border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px;}' +
      '#oh-runs{margin-top:10px;border-top:1px solid rgba(148,163,184,.25);padding-top:8px;font-size:12px;}' +
      '#oh-status{margin-top:8px;font-size:12px;white-space:pre-wrap;}';
    document.head.appendChild(st);
  }

  function loadRuns() {
    var box = document.getElementById('oh-runs');
    if (!box) return;
    box.textContent = 'Carregando execuções...';
    fetch('/api/pandora-one/openhands/runs', { credentials: 'include', headers: getAuthHeader() })
      .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, d: d }; }); })
      .then(function (res) {
        if (!res.ok) { box.textContent = 'Entre na sua conta para consultar as execuções.'; return; }
        var runs = (res.d && res.d.runs) || [];
        if (!runs.length) { box.textContent = 'Nenhuma execução registrada ainda.'; return; }
        box.innerHTML = '<strong>Histórico recente (' + runs.length + '):</strong><ul style="margin:6px 0 0 16px;padding:0;">' +
          runs.slice(0, 6).map(function (x) {
            return '<li style="margin-bottom:4px;"><code>' + esc(x.project || 'proj') + '</code> · <strong>' + esc(x.status) + '</strong> · commit <code>' + esc(x.git_commit || '—') + '</code> · ' + esc(x.tokens || 0) + ' tok</li>';
          }).join('') + '</ul>';
      })
      .catch(function () { box.textContent = 'Indisponível no momento.'; });
  }

  function buildUI() {
    if (document.getElementById('oh-toggle-btn')) return;
    injectStyle();
    var bar = document.querySelector('.composer-bottom') || document.body;
    var btn = document.createElement('button');
    btn.id = 'oh-toggle-btn';
    btn.type = 'button';
    btn.className = 'tool-button';
    btn.title = 'OpenHands Dev Agent (cota por plano)';
    btn.textContent = '⚡ OpenHands';
    if (bar.classList && bar.classList.contains('composer-bottom')) {
      var voiceBtn = document.getElementById('open-voice-modal-btn');
      bar.insertBefore(btn, voiceBtn || bar.firstChild);
    } else {
      btn.style.cssText = 'position:fixed;right:18px;bottom:24px;z-index:9989;';
      bar.appendChild(btn);
    }

    var panel = document.createElement('section');
    panel.id = 'oh-panel';
    panel.hidden = true;
    panel.setAttribute('aria-label', 'OpenHands Dev Agent');
    panel.innerHTML =
      '<h3><span>⚡ OpenHands · Dev Agent</span><button type="button" class="oh-btn-sec" id="oh-close-btn">✕</button></h3>' +
      '<div style="font-size:11.5px;opacity:.8;margin-bottom:8px;">Executor autônomo em workspace isolado (Azure GPT-4o / GPT-5.4-mini). Cotas aplicadas por plano no backend.</div>' +
      '<input id="oh-proj" type="text" maxlength="60" placeholder="Nome do workspace (ex: my-helper-pkg)" value="pandora-ui-task">' +
      '<textarea id="oh-prompt" rows="3" maxlength="2000" placeholder="Descreva os arquivos e testes unittest a criar..."></textarea>' +
      '<div style="display:flex;gap:8px;align-items:center;">' +
      '<button type="button" class="oh-btn" id="oh-run-btn">Executar Tarefa</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-refresh-btn">Atualizar</button>' +
      '</div>' +
      '<div id="oh-status"></div>' +
      '<div id="oh-runs"></div>';
    document.body.appendChild(panel);

    btn.addEventListener('click', function () {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) loadRuns();
    });
    document.getElementById('oh-close-btn').addEventListener('click', function () { panel.hidden = true; });
    document.getElementById('oh-refresh-btn').addEventListener('click', loadRuns);
    document.getElementById('oh-run-btn').addEventListener('click', function () {
      var proj = (document.getElementById('oh-proj').value || 'pandora-ui-task').trim();
      var prompt = (document.getElementById('oh-prompt').value || '').trim();
      var st = document.getElementById('oh-status');
      if (prompt.length < 10) { st.textContent = 'Descreva a tarefa com pelo menos 10 caracteres.'; return; }
      st.textContent = 'Executando tarefa OpenHands no workspace isolado...';
      var runBtn = document.getElementById('oh-run-btn');
      runBtn.disabled = true;
      fetch('/api/pandora-one/openhands/run', {
        method: 'POST',
        credentials: 'include',
        headers: Object.assign({ 'Content-Type': 'application/json' }, getAuthHeader()),
        body: JSON.stringify({ project: proj, prompt: prompt })
      })
        .then(function (r) { return r.json().then(function (d) { return { ok: r.ok, code: r.status, d: d }; }); })
        .then(function (res) {
          runBtn.disabled = false;
          if (!res.ok) {
            st.textContent = 'Erro (' + res.code + '): ' + ((res.d && (res.d.message || res.d.error)) || 'falha');
            return;
          }
          var r = res.d.run || {};
          st.textContent = 'Status: ' + (r.status || '?') + ' | commit: ' + (r.git_commit || '—') + ' | modelo: ' + (r.model || '?') + ' | tokens: ' + (r.tokens || 0) + ' | arquivos: ' + ((r.files_changed || []).join(', ') || '—');
          loadRuns();
        })
        .catch(function () {
          runBtn.disabled = false;
          st.textContent = 'Erro de conexão ao executar tarefa.';
        });
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', buildUI, { once: true });
  else buildUI();
})();

/* GAIA-QA4-PANDORA-FIX: Dark sidebar nav-item contrast ('Cadastro') + bare URL PT pill sync */
(function () {
  if (!document.getElementById('gaia-qa4-pandora-css')) {
    var st = document.createElement('style');
    st.id = 'gaia-qa4-pandora-css';
    st.textContent =
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item, ' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item span, ' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"], ' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"] span { color: #e2e8f0 !important; opacity: 1 !important; }' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item:hover { background: rgba(148,163,184,.15) !important; color: #ffffff !important; }' +
      'html .gaia-lang-btn.is-active, html [data-gaia-lang].is-active, html [aria-current="true"] { color: #0b1120 !important; background: #f59e0b !important; }';
    document.head.appendChild(st);
  }
  function syncLangPill() {
    var q = new URLSearchParams(location.search).get('lang');
    var target = (q === 'en' || q === 'pt') ? q : 'pt';
    document.querySelectorAll('button, a').forEach(function (el) {
      var t = (el.textContent || '').trim().toUpperCase();
      if (t !== 'PT' && t !== 'EN') return;
      var par = el.parentElement;
      if (!par || !/PT/.test(par.textContent) || !/EN/.test(par.textContent)) return;
      var isOn = (t.toLowerCase() === target);
      if (isOn) {
        el.style.setProperty('background', '#f59e0b', 'important');
        el.style.setProperty('color', '#0b1120', 'important');
        el.setAttribute('aria-pressed', 'true');
      } else {
        el.style.setProperty('background', 'transparent', 'important');
        el.style.setProperty('color', (document.documentElement.getAttribute('data-theme') === 'light') ? '#0f172a' : '#e2e8f0', 'important');
        el.setAttribute('aria-pressed', 'false');
      }
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(syncLangPill, 150); }, { once: true });
  else setTimeout(syncLangPill, 150);
})();
