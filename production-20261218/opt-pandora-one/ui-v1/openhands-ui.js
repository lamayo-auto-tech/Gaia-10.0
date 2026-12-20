/* Pandora One — OpenHands Full-Page Workspace & "Meus Projetos / Arquivos Gerados" (v2 - 2026-12-20)
 * Fixed left-sidebar item (#nav-openhands) + full-page main workspace view (#openhands-page)
 * External CSP 'self' script · PT-BR & EN · Dark & Light high-contrast · Mobile/Tablet/Desktop responsive */
(function () {
  'use strict';

  function isEn() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'en') return true;
      if (q === 'pt') return false;
    } catch (_) {}
    if (location.pathname.indexOf('/pandora-one') === 0) return false;
    return (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  }

  function T(pt, en) { return isEn() ? en : pt; }

  function getAuthHeader() {
    try {
      var tok = localStorage.getItem('gaia_token') || localStorage.getItem('gaia_session') || localStorage.getItem('token') || '';
      return tok ? { 'Authorization': 'Bearer ' + tok } : {};
    } catch (_) {
      return {};
    }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try {
      var d = new Date(iso);
      return d.toLocaleString(isEn() ? 'en-US' : 'pt-BR', { dateStyle: 'short', timeStyle: 'short' });
    } catch (_) { return String(iso).slice(0, 16); }
  }

  function fmtBytes(n) {
    n = Number(n || 0);
    if (n < 1024) return n + ' B';
    return (n / 1024).toFixed(1) + ' KB';
  }

  function triggerBlobDownload(bytesOrText, filename, mime) {
    var blob = new Blob([bytesOrText], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename || 'download.txt';
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }

  function b64ToBytes(b64) {
    var bin = atob(b64);
    var out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }

  function copyText(text, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = T('Copiado!', 'Copied!');
      setTimeout(function () { btn.textContent = old; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(function () {});
    } else {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try { document.execCommand('copy'); done(); } catch (_) {}
      ta.remove();
    }
  }

  function injectStyle() {
    if (document.getElementById('oh-ui-style')) return;
    var st = document.createElement('style');
    st.id = 'oh-ui-style';
    st.textContent =
      '/* Full-Page OpenHands Workspace inside <main class="workspace"> */\n' +
      '#openhands-page{width:100%;max-width:1160px;margin:0 auto;padding:18px 20px 36px;box-sizing:border-box;' +
      'display:flex;flex-direction:column;gap:14px;flex:1 1 auto;overflow-y:auto;' +
      'color:#f1f5f9;font:14px/1.5 system-ui,-apple-system,Segoe UI,sans-serif;}\n' +
      '#openhands-page[hidden]{display:none!important;}\n' +
      'html[data-theme="light"] #openhands-page,html[data-gaia-theme="light"] #openhands-page{color:#0f172a;}\n' +
      '.oh-hero{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;' +
      'padding:16px 20px;border-radius:16px;background:rgba(15,23,42,.88);border:1px solid rgba(56,189,248,.34);}\n' +
      'html[data-theme="light"] .oh-hero,html[data-gaia-theme="light"] .oh-hero{background:#ffffff;border-color:#cbd5e1;box-shadow:0 4px 16px rgba(15,23,42,.06);}\n' +
      '.oh-hero-title{display:flex;flex-wrap:wrap;align-items:center;gap:10px;}\n' +
      '.oh-hero-title h2{margin:0;font-size:20px;font-weight:800;color:inherit;}\n' +
      '.oh-hero-sub{font-size:12.5px;opacity:.82;margin-top:3px;color:inherit;}\n' +
      '.oh-quota-pill{font-size:11.5px;font-weight:700;padding:4px 11px;border-radius:999px;background:rgba(245,158,11,.18);color:#fbbf24;border:1px solid rgba(245,158,11,.45);white-space:nowrap;}\n' +
      'html[data-theme="light"] .oh-quota-pill,html[data-gaia-theme="light"] .oh-quota-pill{background:#fef3c7;color:#92400e;border-color:#f59e0b;}\n' +
      '.oh-tabs{display:flex;flex-wrap:wrap;gap:8px;border-bottom:1px solid rgba(148,163,184,.26);padding-bottom:2px;}\n' +
      '.oh-tab{background:transparent;color:inherit;border:0;border-bottom:2.5px solid transparent;padding:9px 16px;cursor:pointer;font:700 13.5px system-ui;opacity:.76;border-radius:8px 8px 0 0;}\n' +
      '.oh-tab:hover{opacity:1;}\n' +
      '.oh-tab.is-active{border-bottom-color:#f59e0b;opacity:1;color:#fbbf24;background:rgba(245,158,11,.08);}\n' +
      'html[data-theme="light"] .oh-tab.is-active,html[data-gaia-theme="light"] .oh-tab.is-active{color:#b45309;border-bottom-color:#d97706;background:#fffbeb;}\n' +
      '.oh-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(310px,1fr));gap:12px;}\n' +
      '.oh-card{border:1px solid rgba(148,163,184,.28);border-radius:14px;padding:15px 16px;background:rgba(15,23,42,.82);color:#f1f5f9;display:flex;flex-direction:column;gap:8px;}\n' +
      'html[data-theme="light"] .oh-card,html[data-gaia-theme="light"] .oh-card{background:#ffffff;color:#0f172a;border-color:#cbd5e1;box-shadow:0 2px 10px rgba(15,23,42,.04);}\n' +
      '.oh-detail-grid{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:14px;align-items:start;}\n' +
      '@media(max-width:900px){.oh-detail-grid{grid-template-columns:1fr;}}\n' +
      '@media(max-width:640px){#openhands-page{padding:12px 12px 28px;}.oh-grid{grid-template-columns:1fr;}.oh-hero{padding:13px 14px;}}\n' +
      '#openhands-page textarea,#openhands-page input{width:100%;box-sizing:border-box;border-radius:10px;padding:11px 13px;border:1px solid rgba(148,163,184,.42);background:#0f172a;color:#f8fafc;margin-bottom:10px;font:14px/1.45 system-ui;}\n' +
      'html[data-theme="light"] #openhands-page textarea,html[data-gaia-theme="light"] #openhands-page textarea,' +
      'html[data-theme="light"] #openhands-page input,html[data-gaia-theme="light"] #openhands-page input{background:#ffffff;color:#0f172a;border-color:#94a3b8;}\n' +
      '.oh-label{display:block;font-size:12.5px;font-weight:700;margin-bottom:5px;color:inherit;}\n' +
      '.oh-btn{background:#f59e0b;color:#0b1120!important;border:0;border-radius:9px;padding:8px 14px;cursor:pointer;font-weight:700;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;gap:5px;}\n' +
      '.oh-btn:hover:not(:disabled){filter:brightness(1.06);}\n' +
      '.oh-btn:disabled{opacity:.55;cursor:not-allowed;}\n' +
      '.oh-btn-sec{background:transparent;color:inherit;border:1px solid rgba(148,163,184,.45);border-radius:9px;padding:7px 12px;cursor:pointer;font-size:12.5px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:5px;}\n' +
      'html[data-theme="light"] .oh-btn-sec,html[data-gaia-theme="light"] .oh-btn-sec{background:#f8fafc;color:#0f172a;border-color:#94a3b8;}\n' +
      '.oh-btn-danger{background:transparent;color:#f87171;border:1px solid rgba(248,113,113,.5);border-radius:9px;padding:7px 12px;cursor:pointer;font-size:12.5px;font-weight:600;}\n' +
      'html[data-theme="light"] .oh-btn-danger,html[data-gaia-theme="light"] .oh-btn-danger{color:#b91c1c;border-color:#dc2626;background:#fef2f2;}\n' +
      '.oh-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;}\n' +
      '.oh-b-ok{background:rgba(34,197,94,.2);color:#4ade80;border:1px solid rgba(34,197,94,.4);}\n' +
      '.oh-b-fail{background:rgba(239,68,68,.2);color:#f87171;border:1px solid rgba(239,68,68,.4);}\n' +
      'html[data-theme="light"] .oh-b-ok,html[data-gaia-theme="light"] .oh-b-ok{background:#dcfce7;color:#166534;border-color:#86efac;}\n' +
      'html[data-theme="light"] .oh-b-fail,html[data-gaia-theme="light"] .oh-b-fail{background:#fee2e2;color:#991b1b;border-color:#fca5a5;}\n' +
      '.oh-code{background:#020617;color:#e2e8f0;border:1px solid rgba(148,163,184,.3);border-radius:10px;padding:12px 14px;overflow:auto;max-height:460px;font:12.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre;margin:6px 0;}\n' +
      'html[data-theme="light"] .oh-code,html[data-gaia-theme="light"] .oh-code{background:#f1f5f9;color:#0f172a;border-color:#cbd5e1;}\n' +
      '.oh-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center;}\n' +
      '.oh-muted{font-size:12px;opacity:.8;color:inherit;}\n' +
      '.oh-file-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(148,163,184,.2);}\n' +
      '.oh-file-row:last-child{border-bottom:0;}\n' +
      '.oh-empty{text-align:center;padding:34px 18px;border:1px dashed rgba(148,163,184,.42);border-radius:14px;background:rgba(15,23,42,.45);}\n' +
      'html[data-theme="light"] .oh-empty,html[data-gaia-theme="light"] .oh-empty{background:#f8fafc;border-color:#94a3b8;color:#0f172a;}\n' +
      '#oh-status{margin-top:10px;font-size:13px;font-weight:600;white-space:pre-wrap;}\n' +
      '/* Pandora One Light & Dark contrast safety */\n' +
      'html[data-theme="light"] .workspace,html[data-gaia-theme="light"] .workspace{color:#0f172a;}\n' +
      'html[data-theme="light"] .welcome h1,html[data-theme="light"] .welcome p,html[data-theme="light"] .suggestions button,' +
      'html[data-theme="light"] .suggestions button strong,html[data-theme="light"] .suggestions button span,' +
      'html[data-theme="light"] .composer-box,html[data-theme="light"] .composer-box textarea,' +
      'html[data-theme="light"] .tool-button,html[data-theme="light"] .status-line,html[data-theme="light"] .workspace-footer{' +
      'color:#0f172a!important;}\n' +
      'html[data-theme="light"] .suggestions button{background:#ffffff!important;border-color:#cbd5e1!important;}\n' +
      'html[data-theme="light"] .composer-box{background:#ffffff!important;border-color:#94a3b8!important;}\n' +
      'html[data-theme="light"] .tool-button{background:#f1f5f9!important;border-color:#cbd5e1!important;}\n' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item,' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item span,' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"],' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"] span{color:#e2e8f0!important;opacity:1!important;}\n' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item:hover{background:rgba(148,163,184,.15)!important;color:#ffffff!important;}\n' +
      'html,body{overflow-x:hidden!important;max-width:100vw!important;}\n' +
      'html .gaia-lang-btn.is-active,html [data-gaia-lang].is-active,html [aria-current="true"]{color:#0b1120!important;background:#f59e0b!important;}';
    document.head.appendChild(st);
  }

  var state = { open: false, tab: 'projects', runs: [], quota: null, selected: null, previewFile: null, includeArchived: false, prevWelcomeHidden: false, prevConvHidden: true };

  function apiCall(path, method, payload) {
    var opts = {
      method: method || 'GET',
      credentials: 'include',
      headers: Object.assign({ 'Content-Type': 'application/json' }, getAuthHeader())
    };
    if (payload) opts.body = JSON.stringify(payload);
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        return { ok: r.ok, code: r.status, d: d };
      });
    });
  }

  function updateQuotaPill() {
    var pill = document.getElementById('oh-quota-pill');
    var chip = document.getElementById('nav-oh-chip');
    var q = state.quota;
    if (!q) {
      if (pill) pill.textContent = T('Cota por plano', 'Plan quota');
      return;
    }
    var per = q.period === 'total' ? T('total', 'total') : T('/dia', '/day');
    if (pill) {
      pill.textContent = String(q.plan || 'free').toUpperCase() + ' · ' + q.used + '/' + q.limit + ' ' + per + ' (' + T('restam ', 'left ') + q.remaining + ')';
    }
    if (chip) {
      chip.textContent = q.used + '/' + q.limit;
    }
  }

  function closeMobileDrawer() {
    var sb = document.getElementById('sidebar');
    if (sb) sb.classList.remove('open');
    document.body.classList.remove('sidebar-open');
    var bd = document.getElementById('sidebar-backdrop');
    if (bd) bd.classList.remove('visible');
    var openBtn = document.getElementById('open-sidebar');
    if (openBtn) openBtn.setAttribute('aria-expanded', 'false');
  }

  function openFullPage(initialTab) {
    var page = document.getElementById('openhands-page');
    if (!page) return;
    closeMobileDrawer();
    if (!state.open) {
      var w = document.getElementById('welcome');
      var c = document.getElementById('conversation');
      state.prevWelcomeHidden = w ? w.hidden : false;
      state.prevConvHidden = c ? c.hidden : true;
    }
    state.open = true;

    ['welcome', 'conversation', 'admin-studio-split', 'ubuntu-desktop-panel', 'prompt-form', 'module'].forEach(function (id) {
      var el = document.getElementById(id);
      if (el) el.hidden = true;
    });
    page.hidden = false;

    document.querySelectorAll('.sidebar .nav-item').forEach(function (b) { b.classList.remove('active'); });
    var navBtn = document.getElementById('nav-openhands');
    if (navBtn) navBtn.classList.add('active');
    var mt = document.getElementById('module-title');
    if (mt) mt.textContent = 'OpenHands';

    state.selected = null;
    state.previewFile = null;
    setTab(initialTab || 'projects');
  }

  function closeFullPage(restoreDefaultChat) {
    if (!state.open) return;
    state.open = false;
    var page = document.getElementById('openhands-page');
    if (page) page.hidden = true;
    var navBtn = document.getElementById('nav-openhands');
    if (navBtn) navBtn.classList.remove('active');

    var pf = document.getElementById('prompt-form');
    var mod = document.getElementById('module');
    if (pf) pf.hidden = false;
    if (mod) mod.hidden = false;
    if (restoreDefaultChat) {
      var w = document.getElementById('welcome');
      var c = document.getElementById('conversation');
      if (w) w.hidden = state.prevWelcomeHidden;
      if (c) c.hidden = state.prevConvHidden;
      var chatBtn = document.querySelector('.sidebar .nav-item[data-module="Chat"]');
      if (chatBtn) chatBtn.classList.add('active');
      var mt = document.getElementById('module-title');
      if (mt) mt.textContent = T('Inteligência artificial', 'Artificial Intelligence');
    }
  }

  function setTab(nextTab) {
    state.tab = nextTab;
    var tRun = document.getElementById('oh-tab-run');
    var tProj = document.getElementById('oh-tab-projects');
    var vRun = document.getElementById('oh-view-run');
    var vProj = document.getElementById('oh-view-projects');
    if (tRun) tRun.classList.toggle('is-active', nextTab === 'run');
    if (tProj) tProj.classList.toggle('is-active', nextTab === 'projects');
    if (vRun) vRun.hidden = (nextTab !== 'run');
    if (vProj) vProj.hidden = (nextTab !== 'projects');
    if (nextTab === 'projects') loadRuns();
  }

  function renderProjectList() {
    var box = document.getElementById('oh-proj-content');
    var cnt = document.getElementById('oh-proj-count');
    if (cnt) cnt.textContent = String(state.runs.length);
    if (!box) return;

    if (state.selected) {
      renderProjectDetail(box, state.selected);
      return;
    }

    var hdr = '<div class="oh-row" style="justify-content:space-between;margin-bottom:12px;">' +
      '<strong style="font-size:15px;">' + T('Meus Projetos / Arquivos Gerados', 'My Projects / Generated Files') + '</strong>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn-sec" id="oh-toggle-arch">' + (state.includeArchived ? T('Ocultar arquivados', 'Hide archived') : T('Ver arquivados', 'Show archived')) + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-list-refresh">' + T('Atualizar', 'Refresh') + '</button>' +
      '</div></div>';

    if (!state.runs.length) {
      box.innerHTML = hdr +
        '<div class="oh-empty">' +
        '<div style="font-weight:700;font-size:15px;margin-bottom:6px;">' + T('Nenhum projeto gerado ainda', 'No projects generated yet') + '</div>' +
        '<div class="oh-muted" style="margin-bottom:14px;">' + T('Crie sua primeira tarefa em "+ Nova Tarefa" para gerar arquivos, testar automaticamente e baixar seu código ou ZIP aqui.', 'Create your first task in "+ New Task" to generate files, run tests automatically, and download your code or ZIP here.') + '</div>' +
        '<button type="button" class="oh-btn" id="oh-empty-new">' + T('+ Criar primeira tarefa', '+ Create first task') + '</button>' +
        '</div>';
      var bNew = document.getElementById('oh-empty-new');
      if (bNew) bNew.addEventListener('click', function () { setTab('run'); });
    } else {
      box.innerHTML = hdr + '<div class="oh-grid">' + state.runs.map(function (r) {
        var bCls = r.status === 'passed' ? 'oh-b-ok' : 'oh-b-fail';
        var fCnt = (r.files_changed || []).length;
        var qTxt = r.quota_after ? (r.quota_after.used + '/' + r.quota_after.limit + ' · ' + T('restam ', 'left ') + r.quota_after.remaining) : '—';
        return '<div class="oh-card">' +
          '<div class="oh-row" style="justify-content:space-between;">' +
          '<div><strong style="font-size:15px;">' + esc(r.project || 'projeto') + '</strong> <span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span>' +
          (r.archived ? ' <span class="oh-muted">[' + T('arquivado', 'archived') + ']</span>' : '') +
          (r.expired ? ' <span class="oh-muted">[' + T('expirado', 'expired') + ']</span>' : '') + '</div>' +
          '<span class="oh-muted">' + esc(fmtDate(r.at)) + '</span>' +
          '</div>' +
          '<div class="oh-muted">' +
          T('Modelo', 'Model') + ': <code>' + esc(r.model || '—') + '</code> · ' +
          esc(r.tokens || 0) + ' tok · ' + T('Cota', 'Quota') + ': ' + esc(qTxt) + '<br>' +
          'commit <code>' + esc(r.git_commit || '—') + '</code> · ' + fCnt + ' ' + T('arquivo(s)', 'file(s)') +
          '</div>' +
          '<div class="oh-row" style="margin-top:auto;padding-top:4px;">' +
          '<button type="button" class="oh-btn" data-oh-open="' + esc(r.run_id) + '">' + T('Abrir arquivos', 'Open files') + '</button>' +
          '<button type="button" class="oh-btn-sec" data-oh-zip="' + esc(r.run_id) + '">' + T('Baixar ZIP', 'Download ZIP') + '</button>' +
          '<button type="button" class="oh-btn-sec" data-oh-rerun="' + esc(r.run_id) + '">' + T('Nova versão', 'Re-run') + '</button>' +
          '</div></div>';
      }).join('') + '</div>';
    }

    var bRef = document.getElementById('oh-list-refresh');
    if (bRef) bRef.addEventListener('click', loadRuns);
    var bArch = document.getElementById('oh-toggle-arch');
    if (bArch) bArch.addEventListener('click', function () { state.includeArchived = !state.includeArchived; loadRuns(); });

    box.querySelectorAll('[data-oh-open]').forEach(function (el) {
      el.addEventListener('click', function () { openDetail(el.getAttribute('data-oh-open')); });
    });
    box.querySelectorAll('[data-oh-zip]').forEach(function (el) {
      el.addEventListener('click', function () { downloadZip(el.getAttribute('data-oh-zip')); });
    });
    box.querySelectorAll('[data-oh-rerun]').forEach(function (el) {
      el.addEventListener('click', function () {
        var rid = el.getAttribute('data-oh-rerun');
        var found = state.runs.filter(function (x) { return x.run_id === rid; })[0];
        if (found) prepareRerun(found);
      });
    });
  }

  function renderProjectDetail(box, r) {
    var bCls = r.status === 'passed' ? 'oh-b-ok' : 'oh-b-fail';
    var files = (r.files_meta && r.files_meta.length)
      ? r.files_meta
      : (r.files_changed || []).map(function (p) { return { path: p, size_bytes: 0 }; });

    var shareHtml = r.share_token
      ? '<div class="oh-card"><strong>' + T('Link seguro (somente leitura):', 'Secure read-only link:') + '</strong><div class="oh-row">' +
        '<code style="word-break:break-all;font-size:11.5px;">https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + esc(r.share_token) + '</code>' +
        '<button type="button" class="oh-btn-sec" id="oh-copy-share">' + T('Copiar link', 'Copy link') + '</button>' +
        '<button type="button" class="oh-btn-danger" id="oh-unshare-btn">' + T('Revogar', 'Revoke') + '</button>' +
        '</div></div>'
      : '';

    var previewHtml = state.previewFile
      ? '<div class="oh-card">' +
        '<div class="oh-row" style="justify-content:space-between;">' +
        '<strong>' + esc(state.previewFile.path) + ' <span class="oh-muted">(' + fmtBytes(state.previewFile.size_bytes) + ')</span></strong>' +
        '<div class="oh-row">' +
        '<button type="button" class="oh-btn-sec" id="oh-copy-file">' + T('Copiar código', 'Copy code') + '</button>' +
        '<button type="button" class="oh-btn" id="oh-dl-file">' + T('Baixar arquivo', 'Download file') + '</button>' +
        '</div></div>' +
        '<pre class="oh-code"><code>' + esc(state.previewFile.content || '') + '</code></pre>' +
        '</div>'
      : '<div class="oh-card"><div class="oh-empty">' + T('Selecione um arquivo à esquerda para visualizar o código, copiar ou baixar.', 'Select a file on the left to preview code, copy, or download.') + '</div></div>';

    var logsTxt = ((r.test_stdout || '') + (r.test_stderr ? '\n' + r.test_stderr : '')).trim();
    var filesHtml = r.expired
      ? '<div class="oh-empty">' + T('Arquivos expirados conforme retenção do plano.', 'Files expired per plan retention policy.') + '</div>'
      : (files.length
        ? files.map(function (f) {
            return '<div class="oh-file-row">' +
              '<span style="min-width:0;overflow-wrap:anywhere;"><code>' + esc(f.path) + '</code> <span class="oh-muted">' + (f.size_bytes ? '(' + fmtBytes(f.size_bytes) + ')' : '') + '</span></span>' +
              '<div class="oh-row" style="flex-shrink:0;">' +
              '<button type="button" class="oh-btn-sec" data-oh-prev="' + esc(f.path) + '">' + T('Prévia', 'Preview') + '</button>' +
              '<button type="button" class="oh-btn-sec" data-oh-dl="' + esc(f.path) + '">' + T('Baixar', 'Download') + '</button>' +
              '</div></div>';
          }).join('')
        : '<div class="oh-muted">' + T('Nenhum arquivo gerado nesta execução.', 'No files generated in this run.') + '</div>');

    box.innerHTML =
      '<div class="oh-row" style="justify-content:space-between;margin-bottom:12px;">' +
      '<button type="button" class="oh-btn-sec" id="oh-back-list">← ' + T('Voltar para Meus Projetos', 'Back to My Projects') + '</button>' +
      '<span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span>' +
      '</div>' +
      '<div class="oh-card" style="margin-bottom:12px;">' +
      '<div style="font-weight:800;font-size:16px;">' + esc(r.project) + '</div>' +
      '<div class="oh-muted">' + esc(fmtDate(r.at)) + ' · ' + esc(r.model || '—') + ' · ' + esc(r.tokens || 0) + ' tok · commit <code>' + esc(r.git_commit || '—') + '</code></div>' +
      '<div><strong>' + T('Tarefa:', 'Task:') + '</strong> ' + esc(r.prompt || '—') + '</div>' +
      (r.plan_summary ? '<div class="oh-muted"><strong>' + T('Plano:', 'Plan:') + '</strong> ' + esc(r.plan_summary) + '</div>' : '') +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-det-zip">' + T('Baixar ZIP', 'Download ZIP') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-share">' + T('Compartilhar link', 'Share link') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-rerun">' + T('Rodar novamente', 'Re-run / New version') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-arch">' + (r.archived ? T('Desarquivar', 'Unarchive') : T('Arquivar', 'Archive')) + '</button>' +
      '<button type="button" class="oh-btn-danger" id="oh-det-del">' + T('Excluir', 'Delete') + '</button>' +
      '</div></div>' +
      shareHtml +
      '<div class="oh-detail-grid" style="margin-top:12px;">' +
      '<div class="oh-card"><strong>' + T('Arquivos gerados', 'Generated files') + ' (' + files.length + '):</strong><div>' + filesHtml + '</div></div>' +
      '<div>' + previewHtml +
      (logsTxt ? '<div class="oh-card" style="margin-top:12px;"><strong>' + T('Logs de teste (exit ', 'Test logs (exit ') + esc(r.test_exit_code) + '):</strong><pre class="oh-code" style="max-height:180px;">' + esc(logsTxt) + '</pre></div>' : '') +
      '</div></div>' +
      '<div id="oh-det-msg" class="oh-muted" style="margin-top:8px;"></div>';

    document.getElementById('oh-back-list').addEventListener('click', function () {
      state.selected = null; state.previewFile = null; renderProjectList();
    });
    document.getElementById('oh-det-zip').addEventListener('click', function () { downloadZip(r.run_id); });
    document.getElementById('oh-det-rerun').addEventListener('click', function () { prepareRerun(r); });
    document.getElementById('oh-det-share').addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'share', run_id: r.run_id }).then(function (res) {
        if (res.ok && res.d.share) {
          state.selected.share_token = res.d.share.share_token;
          renderProjectList();
        }
      });
    });
    var btnCopyShare = document.getElementById('oh-copy-share');
    if (btnCopyShare) btnCopyShare.addEventListener('click', function () {
      copyText('https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + r.share_token, btnCopyShare);
    });
    var btnUnshare = document.getElementById('oh-unshare-btn');
    if (btnUnshare) btnUnshare.addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'unshare', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected.share_token = null; renderProjectList(); }
      });
    });
    document.getElementById('oh-det-arch').addEventListener('click', function () {
      var act = r.archived ? 'unarchive' : 'archive';
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: act, run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected = null; state.previewFile = null; loadRuns(); }
      });
    });
    document.getElementById('oh-det-del').addEventListener('click', function () {
      if (!confirm(T('Excluir este projeto e seus arquivos permanentemente?', 'Permanently delete this project and its files?'))) return;
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'delete', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected = null; state.previewFile = null; loadRuns(); }
      });
    });

    box.querySelectorAll('[data-oh-prev]').forEach(function (el) {
      el.addEventListener('click', function () { loadFilePreview(r.run_id, el.getAttribute('data-oh-prev'), false); });
    });
    box.querySelectorAll('[data-oh-dl]').forEach(function (el) {
      el.addEventListener('click', function () { loadFilePreview(r.run_id, el.getAttribute('data-oh-dl'), true); });
    });
    var bCopy = document.getElementById('oh-copy-file');
    if (bCopy && state.previewFile) bCopy.addEventListener('click', function () { copyText(state.previewFile.content || '', bCopy); });
    var bDl = document.getElementById('oh-dl-file');
    if (bDl && state.previewFile) bDl.addEventListener('click', function () {
      var fn = (state.previewFile.path || 'file.txt').split('/').pop();
      triggerBlobDownload(state.previewFile.content || '', fn, 'text/plain;charset=utf-8');
    });
  }

  function openDetail(runId) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'detail', run_id: runId }).then(function (res) {
      if (!res.ok) return;
      state.selected = res.d.run;
      state.previewFile = null;
      renderProjectList();
      var first = (state.selected.files_changed || [])[0];
      if (first && !state.selected.expired) loadFilePreview(runId, first, false);
    });
  }

  function loadFilePreview(runId, relPath, doDownload) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'file', run_id: runId, path: relPath }).then(function (res) {
      if (!res.ok) {
        var msg = document.getElementById('oh-det-msg');
        if (msg) msg.textContent = T('Erro ao abrir arquivo: ', 'Error opening file: ') + (res.d.error || res.code);
        return;
      }
      state.previewFile = res.d.file;
      if (doDownload) {
        var fn = (state.previewFile.path || 'file.txt').split('/').pop();
        triggerBlobDownload(state.previewFile.content || '', fn, 'text/plain;charset=utf-8');
      }
      renderProjectList();
    });
  }

  function downloadZip(runId) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'zip', run_id: runId }).then(function (res) {
      if (!res.ok || !res.d.zip_b64) {
        var msg = document.getElementById('oh-det-msg');
        if (msg) msg.textContent = T('Erro ao gerar ZIP: ', 'Error generating ZIP: ') + (res.d.error || res.code);
        return;
      }
      triggerBlobDownload(b64ToBytes(res.d.zip_b64), res.d.filename || 'projeto.zip', 'application/zip');
    });
  }

  function prepareRerun(r) {
    var pIn = document.getElementById('oh-proj');
    var tIn = document.getElementById('oh-prompt');
    if (pIn) pIn.value = String(r.project || 'projeto').replace(/-v\d+$/, '') + '-v2';
    if (tIn) tIn.value = r.prompt || '';
    state.selected = null;
    state.previewFile = null;
    setTab('run');
  }

  function loadRuns() {
    var box = document.getElementById('oh-proj-content');
    if (box && !state.selected) box.innerHTML = '<div class="oh-muted">' + T('Carregando seus projetos...', 'Loading your projects...') + '</div>';
    apiCall('/api/pandora-one/openhands/runs', 'GET').then(function (res) {
      if (!res.ok) {
        if (box) box.innerHTML = '<div class="oh-empty"><div style="font-weight:700;margin-bottom:6px;">' +
          T('Entre na sua conta GAIA para acessar seus projetos OpenHands', 'Sign in to your GAIA account to access your OpenHands projects') +
          '</div><div class="oh-muted" style="margin-bottom:12px;">' +
          T('Seus arquivos, código-fonte e downloads ZIP ficam isolados na sua conta.', 'Your files, source code and ZIP downloads stay isolated in your account.') +
          '</div><a class="oh-btn" href="/cliente.html?lang=' + (isEn() ? 'en' : 'pt') + '">' + T('Ir para Área do Cliente', 'Go to Client Area') + '</a></div>';
        return;
      }
      var all = (res.d && res.d.runs) || [];
      state.runs = state.includeArchived ? all : all.filter(function (x) { return !x.archived; });
      state.quota = (res.d && res.d.quota) || state.quota;
      updateQuotaPill();
      renderProjectList();
    }).catch(function () {
      if (box) box.innerHTML = '<div class="oh-empty">' + T('Serviço temporariamente indisponível.', 'Service temporarily unavailable.') + '</div>';
    });
  }

  function buildUI() {
    if (document.getElementById('oh-page-ready')) return;
    injectStyle();

    var page = document.getElementById('openhands-page');
    if (!page) {
      var ws = document.querySelector('main.workspace') || document.body;
      page = document.createElement('section');
      page.id = 'openhands-page';
      page.className = 'openhands-page';
      page.hidden = true;
      ws.insertBefore(page, ws.firstChild);
    }

    page.innerHTML =
      '<div id="oh-page-ready" class="oh-hero">' +
      '<div>' +
      '<div class="oh-hero-title"><h2>⚡ OpenHands</h2><span class="oh-quota-pill" id="oh-quota-pill">' + T('Cota por plano', 'Plan quota') + '</span></div>' +
      '<div class="oh-hero-sub">' + T('Gere código, testes e projetos completos no seu workspace isolado. Visualize, copie, baixe arquivos ou ZIP e acesse também pela Área do Cliente.', 'Generate code, tests and complete projects in your isolated workspace. Preview, copy, download files or ZIP and access them in Client Area too.') + '</div>' +
      '</div>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-hero-new">' + T('+ Nova Tarefa', '+ New Task') + '</button>' +
      '<a class="oh-btn-sec" href="/cliente.html?lang=' + (isEn() ? 'en' : 'pt') + '#gaia-client-my-projects">' + T('Abrir na Área do Cliente', 'Open in Client Area') + '</a>' +
      '<button type="button" class="oh-btn-sec" id="oh-back-chat">← ' + T('Voltar ao Chat', 'Back to Chat') + '</button>' +
      '</div></div>' +
      '<div class="oh-tabs" role="tablist">' +
      '<button type="button" class="oh-tab is-active" id="oh-tab-projects" role="tab">' + T('Meus Projetos / Arquivos', 'My Projects / Files') + ' (<span id="oh-proj-count">0</span>)</button>' +
      '<button type="button" class="oh-tab" id="oh-tab-run" role="tab">' + T('+ Nova Tarefa', '+ New Task') + '</button>' +
      '</div>' +
      '<div id="oh-view-projects"><div id="oh-proj-content"></div></div>' +
      '<div id="oh-view-run" hidden>' +
      '<div class="oh-card" style="max-width:780px;">' +
      '<div class="oh-muted" style="margin-bottom:6px;">' + T('Descreva o projeto ou script que deseja criar. O OpenHands gera os arquivos, executa os testes automatizados e salva o resultado em Meus Projetos.', 'Describe the project or script you want to build. OpenHands generates files, runs automated tests and saves the result in My Projects.') + '</div>' +
      '<label class="oh-label" for="oh-proj">' + T('Nome do projeto', 'Project name') + '</label>' +
      '<input id="oh-proj" type="text" maxlength="48" placeholder="' + T('Ex.: calculadora', 'e.g. calculator') + '" value="calculadora">' +
      '<label class="oh-label" for="oh-prompt">' + T('Descrição da tarefa e testes esperados', 'Task description and expected tests') + '</label>' +
      '<textarea id="oh-prompt" rows="6" maxlength="2000" placeholder="' + T('Descreva os arquivos, funções e testes unittest que o OpenHands deve criar...', 'Describe the files, functions and unittest tests OpenHands should build...') + '"></textarea>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-run-btn">' + T('Executar Tarefa', 'Run Task') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-cancel-run">' + T('Ver Meus Projetos', 'View My Projects') + '</button>' +
      '</div>' +
      '<div id="oh-status"></div>' +
      '</div></div>';

    // Ensure sidebar button exists (in case older HTML is cached)
    var navBtn = document.getElementById('nav-openhands');
    if (!navBtn) {
      var creativeBtn = document.querySelector('.sidebar .nav-item[data-module="Creative"]');
      if (creativeBtn && creativeBtn.parentNode) {
        navBtn = document.createElement('button');
        navBtn.id = 'nav-openhands';
        navBtn.type = 'button';
        navBtn.className = 'nav-item';
        navBtn.setAttribute('data-oh-nav', '1');
        navBtn.innerHTML = '<span class="nav-icon" aria-hidden="true"><svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg></span><span>OpenHands</span> <small class="nav-tier-chip" id="nav-oh-chip">' + T('Projetos', 'Projects') + '</small>';
        creativeBtn.parentNode.insertBefore(navBtn, creativeBtn.nextSibling);
      }
    }
    if (navBtn) {
      var navChip = document.getElementById('nav-oh-chip');
      if (navChip) navChip.textContent = T('Projetos', 'Projects');
      navBtn.addEventListener('click', function () { openFullPage('projects'); });
    }

    // Keep bottom shortcut button in composer, now opening the FULL PAGE instead of a corner modal
    var bar = document.querySelector('.composer-bottom');
    if (bar && !document.getElementById('oh-toggle-btn')) {
      var btn = document.createElement('button');
      btn.id = 'oh-toggle-btn';
      btn.type = 'button';
      btn.className = 'tool-button';
      btn.title = T('Abrir OpenHands em página completa · Meus Projetos e Arquivos', 'Open full-page OpenHands · My Projects & Files');
      btn.textContent = T('⚡ OpenHands · Projetos', '⚡ OpenHands · Projects');
      var voiceBtn = document.getElementById('open-voice-modal-btn');
      bar.insertBefore(btn, voiceBtn || bar.firstChild);
      btn.addEventListener('click', function () { openFullPage('projects'); });
    }

    // Wire returning to any other Pandora One mode cleanly
    document.querySelectorAll('.sidebar .nav-item[data-module], #new-conversation').forEach(function (el) {
      el.addEventListener('click', function () {
        if (state.open) closeFullPage(false);
      });
    });
    var convList = document.getElementById('conversation-list');
    if (convList) {
      convList.addEventListener('click', function () {
        if (state.open) closeFullPage(false);
      });
    }

    document.getElementById('oh-hero-new').addEventListener('click', function () { setTab('run'); });
    document.getElementById('oh-back-chat').addEventListener('click', function () { closeFullPage(true); });
    document.getElementById('oh-tab-projects').addEventListener('click', function () { state.selected = null; state.previewFile = null; setTab('projects'); });
    document.getElementById('oh-tab-run').addEventListener('click', function () { setTab('run'); });
    document.getElementById('oh-cancel-run').addEventListener('click', function () { setTab('projects'); });

    document.getElementById('oh-run-btn').addEventListener('click', function () {
      var proj = (document.getElementById('oh-proj').value || 'projeto').trim();
      var prompt = (document.getElementById('oh-prompt').value || '').trim();
      var st = document.getElementById('oh-status');
      if (prompt.length < 10) { st.textContent = T('Descreva a tarefa com pelo menos 10 caracteres.', 'Describe the task with at least 10 characters.'); return; }
      st.textContent = T('Executando tarefa no workspace isolado (gerando arquivos e rodando testes)...', 'Running task in isolated workspace (generating files & running tests)...');
      var runBtn = document.getElementById('oh-run-btn');
      runBtn.disabled = true;
      apiCall('/api/pandora-one/openhands/run', 'POST', { project: proj, prompt: prompt })
        .then(function (res) {
          runBtn.disabled = false;
          if (!res.ok) {
            if (res.code === 429) {
              st.textContent = T('Cota atingida: ', 'Quota reached: ') + ((res.d && (res.d.message || res.d.error)) || T('faça upgrade de plano para continuar.', 'upgrade your plan to continue.'));
            } else {
              st.textContent = T('Erro (', 'Error (') + res.code + '): ' + ((res.d && (res.d.message || res.d.error)) || 'falha');
            }
            return;
          }
          var r = res.d.run || {};
          if (r.quota_after) { state.quota = r.quota_after; updateQuotaPill(); }
          st.textContent = T('Concluído! Abrindo seus arquivos gerados...', 'Done! Opening your generated files...');
          state.selected = r;
          state.previewFile = null;
          setTab('projects');
          if (r.run_id) openDetail(r.run_id);
        })
        .catch(function () {
          runBtn.disabled = false;
          st.textContent = T('Erro de conexão ao executar tarefa.', 'Connection error while running task.');
        });
    });

    // Fetch quota silently for sidebar chip; open full page automatically if #openhands hash is present
    apiCall('/api/pandora-one/openhands/runs', 'GET').then(function (res) {
      if (res.ok && res.d && res.d.quota) {
        state.quota = res.d.quota;
        updateQuotaPill();
      }
    }).catch(function () {});

    if (location.hash === '#openhands' || /[?&]openhands=1/.test(location.search)) {
      openFullPage(/[?&]new=1/.test(location.search) ? 'run' : 'projects');
    }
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

  function boot() {
    buildUI();
    setTimeout(syncLangPill, 150);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
