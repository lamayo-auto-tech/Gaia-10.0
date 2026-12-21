/* Pandora One — OpenHands Full-Page Workspace + Windows .exe & Avatar Video Studio (v5 - 2026-12-20)
 * Fixed left-sidebar item (#nav-openhands) + full-page workspace (#openhands-page)
 * Smart filter pills + live search + pagination (6/page) · External CSP 'self' · PT-BR & EN · Dark & Light */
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
      var tok = sessionStorage.getItem('gaia_session_token') || localStorage.getItem('gaia_token') || localStorage.getItem('gaia_session') || localStorage.getItem('token') || '';
      return tok ? { 'Authorization': 'Bearer ' + tok } : {};
    } catch (_) { return {}; }
  }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c];
    });
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    try { return new Date(iso).toLocaleString(isEn() ? 'en-US' : 'pt-BR', { dateStyle: 'short', timeStyle: 'short' }); }
    catch (_) { return String(iso).slice(0, 16); }
  }

  function fmtBytes(n) {
    n = Number(n || 0);
    if (n < 1024) return n + ' B';
    if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
    return (n / 1048576).toFixed(2) + ' MB';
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
    }
  }

  function stageLabel(stage, kind) {
    if (stage === 'generating_script') return T('1/3 Gerando roteiro comercial (GPT-4o)...', '1/3 Generating commercial script (GPT-4o)...');
    if (stage === 'rendering') return T('2/3 Sintetizando voz neural + lip-sync + render H.264 na Azure A10...', '2/3 Synthesizing neural voice + lip-sync + H.264 render on Azure A10...');
    if (stage === 'building_exe') return T('Compilando executável Windows (.exe) na Azure A10...', 'Building Windows executable (.exe) on Azure A10...');
    if (stage === 'ready') return kind === 'video' ? T('Vídeo pronto', 'Video ready') : T('Pronto', 'Ready');
    if (stage === 'failed') return T('Falhou', 'Failed');
    return stage || '';
  }

  function injectStyle() {
    if (document.getElementById('oh-ui-style')) return;
    var st = document.createElement('style');
    st.id = 'oh-ui-style';
    st.textContent =
      '#openhands-page{width:100%;max-width:1200px;margin:0 auto;padding:18px 20px 36px;box-sizing:border-box;' +
      'display:flex;flex-direction:column;gap:14px;flex:1 1 auto;overflow-y:auto;' +
      'color:#f1f5f9;font:14px/1.55 system-ui,-apple-system,Segoe UI,Inter,sans-serif;}\n' +
      '#openhands-page[hidden]{display:none!important;}\n' +
      'html[data-theme="light"] #openhands-page,html[data-gaia-theme="light"] #openhands-page{color:#0f172a;}\n' +
      '.oh-hero{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;' +
      'padding:18px 22px;border-radius:18px;background:rgba(15,23,42,.9);border:1px solid rgba(56,189,248,.34);backdrop-filter:blur(10px);}\n' +
      'html[data-theme="light"] .oh-hero,html[data-gaia-theme="light"] .oh-hero{background:#ffffff;border-color:#cbd5e1;box-shadow:0 4px 20px rgba(15,23,42,.06);}\n' +
      '.oh-hero-title{display:flex;flex-wrap:wrap;align-items:center;gap:10px;}\n' +
      '.oh-hero-title h2{margin:0;font-size:21px;font-weight:800;letter-spacing:-0.02em;color:inherit;}\n' +
      '.oh-hero-sub{font-size:12.5px;opacity:.84;margin-top:3px;color:inherit;}\n' +
      '.oh-quota-pill{font-size:11.5px;font-weight:700;padding:4px 11px;border-radius:999px;background:rgba(245,158,11,.18);color:#fbbf24;border:1px solid rgba(245,158,11,.45);white-space:nowrap;}\n' +
      'html[data-theme="light"] .oh-quota-pill,html[data-gaia-theme="light"] .oh-quota-pill{background:#fef3c7;color:#92400e;border-color:#f59e0b;}\n' +
      '.oh-tabs{display:flex;flex-wrap:wrap;gap:8px;border-bottom:1px solid rgba(148,163,184,.26);padding-bottom:2px;}\n' +
      '.oh-tab{background:transparent;color:inherit;border:0;border-bottom:2.5px solid transparent;padding:9px 16px;cursor:pointer;font:700 13.5px system-ui;opacity:.76;border-radius:10px 10px 0 0;transition:opacity .15s,background .15s;}\n' +
      '.oh-tab:hover{opacity:1;}\n' +
      '.oh-tab.is-active{border-bottom-color:#f59e0b;opacity:1;color:#fbbf24;background:rgba(245,158,11,.08);}\n' +
      'html[data-theme="light"] .oh-tab.is-active,html[data-gaia-theme="light"] .oh-tab.is-active{color:#b45309;border-bottom-color:#d97706;background:#fffbeb;}\n' +
      '.oh-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;}\n' +
      '@media(max-width:1080px){.oh-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}\n' +
      '.oh-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:12px;padding:10px 12px;border-radius:12px;background:rgba(15,23,42,.55);border:1px solid rgba(148,163,184,.22);}\n' +
      'html[data-theme="light"] .oh-toolbar,html[data-gaia-theme="light"] .oh-toolbar{background:#f8fafc;border-color:#cbd5e1;}\n' +
      '.oh-ftab{padding:6px 12px;border-radius:999px;font:700 12px system-ui;background:#1e293b;color:#e2e8f0;border:1px solid rgba(148,163,184,.34);cursor:pointer;}\n' +
      '.oh-ftab.is-active{background:#f59e0b;color:#0b1120;border-color:#f59e0b;}\n' +
      'html[data-theme="light"] .oh-ftab,html[data-gaia-theme="light"] .oh-ftab{background:#ffffff;color:#0f172a;border-color:#cbd5e1;}\n' +
      'html[data-theme="light"] .oh-ftab.is-active,html[data-gaia-theme="light"] .oh-ftab.is-active{background:#2563eb;color:#ffffff;border-color:#2563eb;}\n' +
      '.oh-pager{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(148,163,184,.22);}\n' +
      '.oh-form-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(210px,1fr));gap:12px;}\n' +
      '.oh-card{border:1px solid rgba(148,163,184,.28);border-radius:16px;padding:16px 18px;background:rgba(15,23,42,.86);color:#f1f5f9;display:flex;flex-direction:column;gap:9px;transition:border-color .18s,box-shadow .18s;}\n' +
      '.oh-card:hover{border-color:rgba(56,189,248,.48);}\n' +
      'html[data-theme="light"] .oh-card,html[data-gaia-theme="light"] .oh-card{background:#ffffff;color:#0f172a;border-color:#cbd5e1;box-shadow:0 2px 12px rgba(15,23,42,.05);}\n' +
      '.oh-thumb-wrap{position:relative;width:100%;aspect-ratio:16/9;max-height:175px;border-radius:11px;overflow:hidden;background:#020617;border:1px solid rgba(56,189,248,.28);display:flex;align-items:center;justify-content:center;}\n' +
      '.oh-thumb-img{width:100%;height:100%;object-fit:contain;background:#020617;display:block;}\n' +
      '.oh-thumb-pill{position:absolute;bottom:8px;right:8px;background:rgba(2,6,23,.82);color:#f8fafc;padding:3px 9px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid rgba(56,189,248,.45);}\n' +
      '.oh-detail-grid{display:grid;grid-template-columns:minmax(260px,340px) minmax(0,1fr);gap:14px;align-items:start;}\n' +
      '@media(max-width:900px){.oh-detail-grid{grid-template-columns:1fr;}}\n' +
      '@media(max-width:640px){#openhands-page{padding:10px 10px 28px;max-width:100vw;overflow-x:clip;}.oh-grid{grid-template-columns:1fr;}.oh-hero{padding:12px 13px;}.oh-toolbar{padding:8px 10px;}.oh-toolbar input#oh-search{width:100%!important;}.oh-tabs{gap:4px;}.oh-tab{padding:7px 10px;font-size:12.5px;}.oh-card{padding:13px 12px;}.oh-btn,.oh-btn-exe,.oh-btn-vid,.oh-btn-sec{min-height:38px;font-size:12.5px;}}\n' +
      '#openhands-page textarea,#openhands-page input[type="text"],#openhands-page input[type="url"],#openhands-page select{width:100%;box-sizing:border-box;border-radius:10px;padding:10px 13px;border:1px solid rgba(148,163,184,.42);background:#0f172a;color:#f8fafc;margin-bottom:8px;font:14px/1.45 system-ui;}\n' +
      'html[data-theme="light"] #openhands-page textarea,html[data-gaia-theme="light"] #openhands-page textarea,' +
      'html[data-theme="light"] #openhands-page input[type="text"],html[data-gaia-theme="light"] #openhands-page input[type="text"],' +
      'html[data-theme="light"] #openhands-page input[type="url"],html[data-gaia-theme="light"] #openhands-page input[type="url"],' +
      'html[data-theme="light"] #openhands-page select,html[data-gaia-theme="light"] #openhands-page select{background:#ffffff;color:#0f172a;border-color:#94a3b8;}\n' +
      '.oh-label{display:block;font-size:12.5px;font-weight:700;margin-bottom:4px;color:inherit;}\n' +
      '.oh-check{display:flex;align-items:center;gap:8px;margin:4px 0 8px;font-size:13px;font-weight:600;cursor:pointer;}\n' +
      '.oh-check input{width:17px;height:17px;accent-color:#f59e0b;}\n' +
      '.oh-btn{background:#f59e0b;color:#0b1120!important;border:0;border-radius:10px;padding:8px 14px;cursor:pointer;font-weight:700;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;gap:5px;}\n' +
      '.oh-btn-exe{background:#10b981;color:#052e16!important;border:0;border-radius:10px;padding:9px 15px;cursor:pointer;font-weight:800;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;gap:6px;box-shadow:0 4px 14px rgba(16,185,129,.25);}\n' +
      'html[data-theme="light"] .oh-btn-exe,html[data-gaia-theme="light"] .oh-btn-exe{background:#047857!important;color:#ffffff!important;}\n' +
      '.oh-btn-vid{background:#0284c7;color:#ffffff!important;border:0;border-radius:10px;padding:9px 15px;cursor:pointer;font-weight:800;font-size:13px;text-decoration:none;display:inline-flex;align-items:center;gap:6px;}\n' +
      '.oh-btn:hover:not(:disabled),.oh-btn-exe:hover:not(:disabled),.oh-btn-vid:hover:not(:disabled){filter:brightness(1.07);}\n' +
      '.oh-btn:disabled,.oh-btn-exe:disabled,.oh-btn-vid:disabled{opacity:.55;cursor:not-allowed;}\n' +
      '.oh-btn-sec{background:transparent;color:inherit;border:1px solid rgba(148,163,184,.45);border-radius:10px;padding:7px 12px;cursor:pointer;font-size:12.5px;font-weight:600;text-decoration:none;display:inline-flex;align-items:center;gap:5px;}\n' +
      'html[data-theme="light"] .oh-btn-sec,html[data-gaia-theme="light"] .oh-btn-sec{background:#f8fafc;color:#0f172a;border-color:#94a3b8;}\n' +
      '.oh-btn-danger{background:transparent;color:#f87171;border:1px solid rgba(248,113,113,.5);border-radius:10px;padding:7px 12px;cursor:pointer;font-size:12.5px;font-weight:600;}\n' +
      'html[data-theme="light"] .oh-btn-danger,html[data-gaia-theme="light"] .oh-btn-danger{color:#b91c1c;border-color:#dc2626;background:#fef2f2;}\n' +
      '.oh-badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;}\n' +
      '.oh-b-ok{background:rgba(34,197,94,.2);color:#4ade80;border:1px solid rgba(34,197,94,.4);}\n' +
      '.oh-b-exe{background:rgba(16,185,129,.22);color:#34d399;border:1px solid rgba(16,185,129,.48);}\n' +
      '.oh-b-vid{background:rgba(14,165,233,.22);color:#38bdf8;border:1px solid rgba(14,165,233,.48);}\n' +
      '.oh-b-warn{background:rgba(245,158,11,.2);color:#fbbf24;border:1px solid rgba(245,158,11,.45);}\n' +
      '.oh-b-fail{background:rgba(239,68,68,.2);color:#f87171;border:1px solid rgba(239,68,68,.4);}\n' +
      'html[data-theme="light"] .oh-b-ok,html[data-gaia-theme="light"] .oh-b-ok{background:#dcfce7;color:#166534;border-color:#86efac;}\n' +
      'html[data-theme="light"] .oh-b-exe,html[data-gaia-theme="light"] .oh-b-exe{background:#d1fae5;color:#065f46;border-color:#6ee7b7;}\n' +
      'html[data-theme="light"] .oh-b-vid,html[data-gaia-theme="light"] .oh-b-vid{background:#e0f2fe;color:#075985;border-color:#7dd3fc;}\n' +
      'html[data-theme="light"] .oh-b-warn,html[data-gaia-theme="light"] .oh-b-warn{background:#fef3c7;color:#92400e;border-color:#fcd34d;}\n' +
      'html[data-theme="light"] .oh-b-fail,html[data-gaia-theme="light"] .oh-b-fail{background:#fee2e2;color:#991b1b;border-color:#fca5a5;}\n' +
      '.oh-sec-note{padding:10px 12px;border-radius:10px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);font-size:12px;}\n' +
      'html[data-theme="light"] .oh-sec-note,html[data-gaia-theme="light"] .oh-sec-note{background:#fffbeb;border-color:#f59e0b;color:#78350f;}\n' +
      '.oh-code{background:#020617;color:#e2e8f0;border:1px solid rgba(148,163,184,.3);border-radius:10px;padding:12px 14px;overflow:auto;max-height:460px;font:12.5px/1.5 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre;margin:6px 0;}\n' +
      'html[data-theme="light"] .oh-code,html[data-gaia-theme="light"] .oh-code{background:#f1f5f9;color:#0f172a;border-color:#cbd5e1;}\n' +
      '.oh-video-wrap{display:flex;flex-direction:column;align-items:center;gap:10px;background:#020617;border-radius:14px;padding:12px;border:1px solid rgba(56,189,248,.35);}\n' +
      '.oh-video{width:100%;max-width:720px;max-height:540px;border-radius:10px;background:#000000;display:block;}\n' +
      '.oh-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center;}\n' +
      '.oh-muted{font-size:12px;opacity:.82;color:inherit;}\n' +
      '.oh-file-row{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:8px 0;border-bottom:1px solid rgba(148,163,184,.2);}\n' +
      '.oh-file-row:last-child{border-bottom:0;}\n' +
      '.oh-empty{text-align:center;padding:34px 18px;border:1px dashed rgba(148,163,184,.42);border-radius:14px;background:rgba(15,23,42,.45);}\n' +
      'html[data-theme="light"] .oh-empty,html[data-gaia-theme="light"] .oh-empty{background:#f8fafc;border-color:#94a3b8;color:#0f172a;}\n' +
      '#oh-status,#oh-vid-status{margin-top:10px;font-size:13px;font-weight:600;white-space:pre-wrap;}\n' +
      'html[data-theme="light"] .workspace,html[data-gaia-theme="light"] .workspace{color:#0f172a;}\n' +
      'html[data-theme="light"] .welcome h1,html[data-theme="light"] .welcome p,html[data-theme="light"] .suggestions button,' +
      'html[data-theme="light"] .suggestions button strong,html[data-theme="light"] .suggestions button span,' +
      'html[data-theme="light"] .composer-box,html[data-theme="light"] .composer-box textarea,' +
      'html[data-theme="light"] .tool-button,html[data-theme="light"] .status-line,html[data-theme="light"] .workspace-footer{color:#0f172a!important;}\n' +
      'html[data-theme="light"] .suggestions button{background:#ffffff!important;border-color:#cbd5e1!important;}\n' +
      'html[data-theme="light"] .composer-box{background:#ffffff!important;border-color:#94a3b8!important;}\n' +
      'html[data-theme="light"] .tool-button{background:#f1f5f9!important;border-color:#cbd5e1!important;}\n' +
      'html[data-theme="light"] .sidebar .nav-item,html[data-theme="light"] .sidebar .nav-item span,html[data-gaia-theme="light"] .sidebar .nav-item,html[data-gaia-theme="light"] .sidebar .nav-item span{color:#0f172a!important;}\n' +
      'html[data-theme="light"] .sidebar .nav-item.active,html[data-theme="light"] .sidebar .nav-item.active span,html[data-theme="light"] .sidebar .nav-item.new-conversation,html[data-theme="light"] .sidebar .nav-item.new-conversation span{color:#1e3a8a!important;}\n' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item,' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item span,' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"],' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar a[href="/cadastro.html"] span{color:#e2e8f0!important;opacity:1!important;}\n' +
      'html:not([data-theme="light"]):not([data-gaia-theme="light"]) .sidebar .nav-item:hover{background:rgba(148,163,184,.15)!important;color:#ffffff!important;}\n' +
      'html,body{overflow-x:hidden!important;max-width:100vw!important;}\n' +
      'html .gaia-lang-btn.is-active,html [data-gaia-lang].is-active,html [aria-current="true"]{color:#0b1120!important;background:#f59e0b!important;}';
    document.head.appendChild(st);
  }

  var state = {
    open: false, tab: 'projects', runs: [], quota: null, selected: null,
    previewFile: null, videoData: null, videoPlayErr: '', customAvatarB64: '',
    includeArchived: false, pollTimer: null, prevWelcomeHidden: false, prevConvHidden: true,
    filter: 'all', search: '', page: 1, pageSize: 6
  };

  function runCat(r) {
    if (r.kind === 'video') return 'video';
    if (r.exe_info && r.exe_info.available) return 'exe';
    return 'code';
  }

  function stopPoll() {
    if (state.pollTimer) { clearInterval(state.pollTimer); state.pollTimer = null; }
  }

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
    if (!q) { if (pill) pill.textContent = T('Cota por plano', 'Plan quota'); return; }
    var per = q.period === 'total' ? T('total', 'total') : T('/dia', '/day');
    if (pill) pill.textContent = String(q.plan || 'free').toUpperCase() + ' · ' + q.used + '/' + q.limit + ' ' + per + ' (' + T('restam ', 'left ') + q.remaining + ')';
    if (chip) chip.textContent = q.used + '/' + q.limit;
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
    state.selected = null; state.previewFile = null; state.videoData = null; state.videoPlayErr = '';
    stopPoll();
    setTab(initialTab || 'projects');
  }

  function closeFullPage(restoreDefaultChat) {
    stopPoll();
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
    ['projects', 'run', 'video'].forEach(function (k) {
      var t = document.getElementById('oh-tab-' + k);
      var v = document.getElementById('oh-view-' + k);
      if (t) t.classList.toggle('is-active', nextTab === k);
      if (v) v.hidden = (nextTab !== k);
    });
    if (nextTab === 'projects') loadRuns();
  }

  function exeBadgeHtml(r) {
    if (r.kind === 'video') {
      var vi = r.video_info || {};
      if (vi.available) {
        return '<span class="oh-badge oh-b-vid">🎬 ' + esc(vi.aspect || '9:16') + ' · ' + esc(vi.duration_sec || 0) + 's · ' + fmtBytes(vi.size_bytes) + '</span>';
      }
      if (vi.status === 'generating_script' || vi.status === 'rendering' || r.status === 'running') {
        return '<span class="oh-badge oh-b-warn">' + T('Renderizando vídeo...', 'Rendering video...') + '</span>';
      }
      return '<span class="oh-badge oh-b-fail">' + T('Render falhou', 'Render failed') + '</span>';
    }
    var ei = r.exe_info;
    if (!ei || ei.status === 'none') return '';
    if (ei.available) return '<span class="oh-badge oh-b-exe">EXE · ' + fmtBytes(ei.size_bytes) + '</span>';
    if (ei.status === 'building') return '<span class="oh-badge oh-b-warn">' + T('Compilando .exe...', 'Building .exe...') + '</span>';
    if (ei.status === 'security_blocked') return '<span class="oh-badge oh-b-fail">' + T('EXE bloqueado', 'EXE blocked') + '</span>';
    return '<span class="oh-badge oh-b-fail">' + T('Build .exe falhou', '.exe build failed') + '</span>';
  }

  function downloadExe(runId) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'exe', run_id: runId }).then(function (res) {
      if (!res.ok || !res.d.download_url) {
        var msg = document.getElementById('oh-det-msg');
        if (msg) msg.textContent = T('Erro ao baixar executável (.exe): ', 'Error downloading executable (.exe): ') + (res.d.error || res.code);
        return;
      }
      var a = document.createElement('a');
      a.href = res.d.download_url;
      a.download = res.d.filename || 'app.exe';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 400);
    });
  }

  function downloadVideoFile(runId, wantThumb) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'video', run_id: runId, download: !wantThumb }).then(function (res) {
      var u = wantThumb ? (res.d && res.d.thumb_download_url) : (res.d && res.d.download_url);
      if (!res.ok || !u) return;
      var a = document.createElement('a');
      a.href = u;
      a.target = '_blank';
      a.rel = 'noopener';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () { a.remove(); }, 400);
    });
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
        '<div class="oh-muted" style="margin-bottom:14px;">' + T('Crie um programa em "+ Nova Tarefa" (gera código + executável Windows .exe) ou crie um vídeo comercial com avatar e voz em "🎬 Vídeo com Avatar".', 'Create a program in "+ New Task" (code + portable Windows .exe) or an avatar video with neural voice in "🎬 Avatar Video".') + '</div>' +
        '<div class="oh-row" style="justify-content:center;">' +
        '<button type="button" class="oh-btn" id="oh-empty-new">' + T('+ Criar programa (.exe)', '+ Create program (.exe)') + '</button>' +
        '<button type="button" class="oh-btn-vid" id="oh-empty-vid">🎬 ' + T('Criar vídeo com Avatar', 'Create Avatar Video') + '</button>' +
        '</div></div>';
      var bNew = document.getElementById('oh-empty-new');
      if (bNew) bNew.addEventListener('click', function () { setTab('run'); });
      var bVid = document.getElementById('oh-empty-vid');
      if (bVid) bVid.addEventListener('click', function () { setTab('video'); });
    } else {
      var cAll = state.runs.length;
      var cExe = state.runs.filter(function (r) { return runCat(r) === 'exe'; }).length;
      var cVid = state.runs.filter(function (r) { return runCat(r) === 'video'; }).length;
      var cCod = state.runs.filter(function (r) { return runCat(r) === 'code'; }).length;
      var sq = String(state.search || '').trim().toLowerCase();
      var filt = state.runs.filter(function (r) {
        if (state.filter !== 'all' && runCat(r) !== state.filter) return false;
        if (sq && ((r.project || '') + ' ' + (r.prompt || '') + ' ' + (r.model || '')).toLowerCase().indexOf(sq) === -1) return false;
        return true;
      });
      var totalP = Math.max(1, Math.ceil(filt.length / state.pageSize));
      if (state.page > totalP) state.page = totalP;
      if (state.page < 1) state.page = 1;
      var shown = filt.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);
      var tbHtml = '<div class="oh-toolbar">' +
        '<div class="oh-row">' +
        '<button type="button" class="oh-ftab' + (state.filter === 'all' ? ' is-active' : '') + '" data-oh-filter="all">' + T('Todos', 'All') + ' (' + cAll + ')</button>' +
        '<button type="button" class="oh-ftab' + (state.filter === 'exe' ? ' is-active' : '') + '" data-oh-filter="exe">🖥 ' + T('Apps .exe', '.exe Apps') + ' (' + cExe + ')</button>' +
        '<button type="button" class="oh-ftab' + (state.filter === 'video' ? ' is-active' : '') + '" data-oh-filter="video">🎬 ' + T('Vídeos', 'Videos') + ' (' + cVid + ')</button>' +
        '<button type="button" class="oh-ftab' + (state.filter === 'code' ? ' is-active' : '') + '" data-oh-filter="code">💻 ' + T('Código', 'Code') + ' (' + cCod + ')</button>' +
        '</div>' +
        '<input id="oh-search" type="text" value="' + esc(state.search) + '" style="width:min(260px,100%);margin:0;padding:7px 11px;" placeholder="' + esc(T('Buscar projeto...', 'Search project...')) + '">' +
        '</div>';
      var pagerHtml = totalP > 1
        ? ('<div class="oh-pager"><span class="oh-muted">' + T('Página ', 'Page ') + state.page + ' / ' + totalP + ' (' + filt.length + ' ' + T('itens', 'items') + ')</span>' +
          '<div class="oh-row"><button type="button" class="oh-btn-sec" id="oh-prev"' + (state.page <= 1 ? ' disabled' : '') + '>← ' + T('Anterior', 'Previous') + '</button>' +
          '<button type="button" class="oh-btn-sec" id="oh-next"' + (state.page >= totalP ? ' disabled' : '') + '>' + T('Próximo', 'Next') + ' →</button></div></div>')
        : '';
      box.innerHTML = hdr + tbHtml + (!shown.length ? ('<div class="oh-empty">' + T('Nenhum projeto encontrado neste filtro.', 'No projects match this filter.') + '</div>') : ('<div class="oh-grid">' + shown.map(function (r) {
        var bCls = r.status === 'passed' ? 'oh-b-ok' : (r.status === 'running' ? 'oh-b-warn' : 'oh-b-fail');
        var fCnt = (r.files_changed || []).length;
        var ei = r.exe_info || {};
        var vi = r.video_info || {};
        var thumbHtml = '';
        if (r.kind === 'video') {
          thumbHtml = '<div class="oh-thumb-wrap">' +
            (vi.thumb_url
              ? '<img class="oh-thumb-img" src="' + esc(vi.thumb_url) + '" alt="' + esc(r.project) + '" loading="lazy">'
              : '<div class="oh-muted">🎬 ' + esc(stageLabel(r.stage || vi.status, 'video') || 'MP4 · Azure A10') + '</div>') +
            (vi.available ? '<span class="oh-thumb-pill">' + esc(vi.aspect || '9:16') + ' · ' + esc(vi.resolution || '') + ' · ' + esc(vi.duration_sec || 0) + 's</span>' : '') +
            '</div>';
        }
        var shaShort = ei.sha256 ? (' · sha256: <code>' + esc(ei.sha256.slice(0, 12)) + '</code>') : '';
        var primaryBtn = '';
        if (r.kind === 'video') {
          primaryBtn = '<button type="button" class="oh-btn-vid" data-oh-open="' + esc(r.run_id) + '">▶ ' + T('Assistir prévia', 'Watch preview') + '</button>' +
            (vi.available ? '<button type="button" class="oh-btn-exe" data-oh-mp4="' + esc(r.run_id) + '">⬇ ' + T('Baixar MP4', 'Download MP4') + '</button>' : '');
        } else {
          primaryBtn = (ei.available
              ? '<button type="button" class="oh-btn-exe" data-oh-exe="' + esc(r.run_id) + '">⬇ ' + T('Baixar .exe', 'Download .exe') + '</button>'
              : '') +
            '<button type="button" class="' + (ei.available ? 'oh-btn-sec' : 'oh-btn') + '" data-oh-open="' + esc(r.run_id) + '">' + T('Detalhes', 'Details') + '</button>' +
            '<button type="button" class="oh-btn-sec" data-oh-zip="' + esc(r.run_id) + '">ZIP</button>';
        }
        return '<div class="oh-card">' +
          thumbHtml +
          '<div class="oh-row" style="justify-content:space-between;">' +
          '<div class="oh-row"><strong style="font-size:14.5px;word-break:break-word;">' + esc(r.project || 'projeto') + '</strong> <span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span> ' + exeBadgeHtml(r) + '</div>' +
          '<span class="oh-muted">' + esc(fmtDate(r.at)) + '</span>' +
          '</div>' +
          '<div class="oh-muted">' +
          (r.kind === 'video'
            ? (T('Voz', 'Voice') + ': <code>' + esc(vi.voice || 'Neural TTS') + '</code> · ' + T('Avatar', 'Avatar') + ': <code>' + esc(vi.avatar || 'female') + '</code>')
            : (T('Modelo', 'Model') + ': <code>' + esc(r.model || '—') + '</code> · ' + esc(r.tokens || 0) + ' tok · ' + fCnt + ' ' + T('arquivo(s)', 'file(s)') + shaShort)) +
          '</div>' +
          '<div class="oh-row" style="margin-top:auto;padding-top:4px;">' +
          primaryBtn +
          '<button type="button" class="oh-btn-sec" data-oh-rerun="' + esc(r.run_id) + '">' + T('Nova versão', 'Re-run') + '</button>' +
          '</div></div>';
      }).join('') + '</div>')) + pagerHtml;
      box.querySelectorAll('[data-oh-filter]').forEach(function (fb) {
        fb.addEventListener('click', function () { state.filter = fb.getAttribute('data-oh-filter') || 'all'; state.page = 1; renderProjectList(); });
      });
      var ohs = document.getElementById('oh-search');
      if (ohs) {
        ohs.addEventListener('input', function () {
          state.search = ohs.value; state.page = 1;
          var pos = ohs.selectionStart || ohs.value.length;
          renderProjectList();
          var ohs2 = document.getElementById('oh-search');
          if (ohs2) { ohs2.focus(); try { ohs2.setSelectionRange(pos, pos); } catch (_) {} }
        });
      }
      var bp = document.getElementById('oh-prev'); if (bp) bp.addEventListener('click', function () { if (state.page > 1) { state.page--; renderProjectList(); } });
      var bn = document.getElementById('oh-next'); if (bn) bn.addEventListener('click', function () { if (state.page < totalP) { state.page++; renderProjectList(); } });
    }

    var bRef = document.getElementById('oh-list-refresh');
    if (bRef) bRef.addEventListener('click', loadRuns);
    var bArch = document.getElementById('oh-toggle-arch');
    if (bArch) bArch.addEventListener('click', function () { state.includeArchived = !state.includeArchived; loadRuns(); });

    box.querySelectorAll('[data-oh-exe]').forEach(function (el) {
      el.addEventListener('click', function () { downloadExe(el.getAttribute('data-oh-exe')); });
    });
    box.querySelectorAll('[data-oh-mp4]').forEach(function (el) {
      el.addEventListener('click', function () { downloadVideoFile(el.getAttribute('data-oh-mp4'), false); });
    });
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
    var bCls = r.status === 'passed' ? 'oh-b-ok' : (r.status === 'running' ? 'oh-b-warn' : 'oh-b-fail');
    var files = (r.files_meta && r.files_meta.length) ? r.files_meta : (r.files_changed || []).map(function (p) { return { path: p, size_bytes: 0 }; });
    var ei = r.exe_info;
    var vi = r.video_info;

    var exeCardHtml = '';
    if (r.kind !== 'video') {
      if (ei && ei.status === 'building') {
        exeCardHtml = '<div class="oh-card"><div class="oh-row"><span class="oh-badge oh-b-warn">' + T('Compilando executável Windows (.exe) na Azure A10...', 'Building Windows .exe on Azure A10...') + '</span><span class="oh-muted">' + T('PyInstaller + varredura de segurança + Windows Defender + SHA-256 (atualizando automaticamente)...', 'PyInstaller + security scan + Windows Defender + SHA-256 (auto-refreshing)...') + '</span></div></div>';
      } else if (ei && ei.available) {
        exeCardHtml = '<div class="oh-card">' +
          '<div class="oh-row" style="justify-content:space-between;">' +
          '<div><strong>🖥 ' + T('Executável Windows Portátil (.exe) Pronto', 'Portable Windows Executable (.exe) Ready') + '</strong> <span class="oh-badge oh-b-exe">' + fmtBytes(ei.size_bytes) + '</span> <span class="oh-badge oh-b-ok">Defender: ' + esc(ei.defender_status || 'clean') + '</span><div class="oh-muted" style="margin-top:3px;">' + T('Programa compilado pronto para abrir com 2 cliques no Windows (não precisa instalar Python nem abrir editor de código).', 'Compiled standalone Windows app — double-click to run (no Python or code editor needed).') + '</div></div>' +
          '<button type="button" class="oh-btn-exe" id="oh-det-exe">⬇ ' + T('Baixar executável (.exe)', 'Download executable (.exe)') + ' (' + esc(ei.filename) + ')</button>' +
          '</div>' +
          '<div class="oh-muted">SHA-256: <code style="word-break:break-all;">' + esc(ei.sha256) + '</code> <button type="button" class="oh-btn-sec" id="oh-copy-sha" style="padding:3px 8px;font-size:11px;">' + T('Copiar SHA-256', 'Copy SHA-256') + '</button> · ' + T('Build:', 'Build:') + ' ' + esc(ei.build_duration_ms || 0) + ' ms · ' + T('Downloads:', 'Downloads:') + ' ' + esc(ei.downloads || 0) + '</div>' +
          '<div class="oh-sec-note">🛡 <strong>' + T('Aviso de segurança:', 'Security notice:') + '</strong> ' + T('Arquivo .exe gerado em sandbox isolada na Azure A10, verificado por varredura estática e Windows Defender. Baixe somente se confiar na tarefa que você criou.', 'AI-generated .exe built in an isolated Azure A10 sandbox, verified via static scan and Windows Defender. Download only if you trust the task you created.') + '</div>' +
          (ei.build_log ? '<details><summary class="oh-muted" style="cursor:pointer;">' + T('Ver log de build PyInstaller', 'View PyInstaller build log') + '</summary><pre class="oh-code" style="max-height:150px;">' + esc(ei.build_log) + '</pre></details>' : '') +
          '</div>';
      } else if (ei && (ei.status === 'failed' || ei.status === 'security_blocked')) {
        exeCardHtml = '<div class="oh-card">' +
          '<div class="oh-row" style="justify-content:space-between;"><div><strong>' + T('Build do executável (.exe) não concluído:', 'Executable (.exe) build did not complete:') + '</strong> <span class="oh-badge oh-b-fail">' + esc(ei.status) + '</span></div>' +
          (ei.status !== 'security_blocked' ? '<button type="button" class="oh-btn-sec" id="oh-build-exe-now">↻ ' + T('Tentar compilar .exe novamente', 'Retry .exe build') + '</button>' : '') + '</div>' +
          '<div class="oh-muted">' + esc(ei.error || T('Falha ao compilar executável. Código-fonte e ZIP continuam disponíveis abaixo.', 'Failed to compile executable. Source code and ZIP remain available below.')) + '</div>' +
          (ei.build_log ? '<pre class="oh-code" style="max-height:140px;">' + esc(ei.build_log) + '</pre>' : '') +
          '</div>';
      } else {
        exeCardHtml = '<div class="oh-card"><div class="oh-row" style="justify-content:space-between;"><span class="oh-muted">' + T('Este projeto ainda não possui executável Windows (.exe). Clique para compilar agora na Azure A10.', 'This project does not have a Windows (.exe) build yet. Click to compile it now on Azure A10.') + '</span><button type="button" class="oh-btn-exe" id="oh-build-exe-now">⚙ ' + T('Compilar executável (.exe)', 'Build Windows .exe') + '</button></div></div>';
      }
    }

    var videoCardHtml = '';
    if (r.kind === 'video') {
      if (vi && vi.available) {
        var vUrl = state.videoData && state.videoData.video_url;
        var tUrl = (state.videoData && state.videoData.thumb_url) || vi.thumb_url || '';
        videoCardHtml = '<div class="oh-card">' +
          '<div class="oh-row" style="justify-content:space-between;">' +
          '<div><strong>🎬 ' + T('Vídeo com Avatar & Voz Neural (Azure A10)', 'Avatar & Neural Voice Video (Azure A10)') + '</strong> ' +
          '<span class="oh-badge oh-b-vid">' + esc(vi.aspect || '9:16') + ' · ' + esc(vi.resolution || '') + ' · ' + esc(vi.duration_sec || 0) + 's · ' + fmtBytes(vi.size_bytes) + '</span></div>' +
          '<div class="oh-row">' +
          '<button type="button" class="oh-btn-exe" id="oh-dl-mp4">⬇ ' + T('Baixar MP4', 'Download MP4') + '</button>' +
          (tUrl ? '<button type="button" class="oh-btn-sec" id="oh-dl-thumb">🖼 ' + T('Baixar capa', 'Download cover') + '</button>' : '') +
          '<button type="button" class="oh-btn-sec" id="oh-copy-script">📋 ' + T('Copiar roteiro', 'Copy script') + '</button>' +
          '</div></div>' +
          '<div class="oh-video-wrap">' +
          (vUrl
            ? '<video id="oh-player" class="oh-video" controls playsinline preload="metadata"' + (tUrl ? ' poster="' + esc(tUrl) + '"' : '') + ' src="' + esc(vUrl) + '"></video>'
            : '<div class="oh-muted" style="padding:28px;">' + T('Carregando player MP4 seguro...', 'Loading secure MP4 player...') + '</div>') +
          (state.videoPlayErr ? '<div class="oh-sec-note">' + esc(state.videoPlayErr) + '</div>' : '') +
          '</div>' +
          '<div class="oh-muted">' + T('Codec:', 'Codec:') + ' <code>' + esc(vi.codec || 'h264+aac') + '</code> · ' + T('Voz:', 'Voice:') + ' <code>' + esc(vi.voice || '—') + '</code> · ' + T('Avatar:', 'Avatar:') + ' <code>' + esc(vi.avatar || '—') + '</code> · ' + T('Render:', 'Render:') + ' ' + esc(vi.render_ms || 0) + ' ms · SHA-256: <code>' + esc((vi.sha256 || '').slice(0, 20)) + '…</code></div>' +
          '</div>';
      } else if (r.status === 'running' || (vi && (vi.status === 'generating_script' || vi.status === 'rendering'))) {
        videoCardHtml = '<div class="oh-card"><div class="oh-row"><span class="oh-badge oh-b-warn">' + esc(stageLabel(r.stage || (vi && vi.status) || 'rendering', 'video')) + '</span><span class="oh-muted">' + T('Atualizando automaticamente a cada 3 segundos...', 'Auto-refreshing every 3 seconds...') + '</span></div></div>';
      } else {
        videoCardHtml = '<div class="oh-card"><div class="oh-row"><span class="oh-badge oh-b-fail">' + T('Falha na renderização do vídeo', 'Video render failed') + '</span><span class="oh-muted">' + esc((vi && vi.error) || r.error || T('Erro ao renderizar na Azure A10.', 'Azure A10 render error.')) + '</span></div></div>';
      }
    }

    var shareHtml = r.share_token
      ? '<div class="oh-card"><strong>' + T('Link seguro (somente leitura):', 'Secure read-only link:') + '</strong><div class="oh-row">' +
        '<code style="word-break:break-all;font-size:11.5px;">https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + esc(r.share_token) + '</code>' +
        '<button type="button" class="oh-btn-sec" id="oh-copy-share">' + T('Copiar link', 'Copy link') + '</button>' +
        '<button type="button" class="oh-btn-danger" id="oh-unshare-btn">' + T('Revogar', 'Revoke') + '</button></div></div>'
      : '';

    var previewHtml = state.previewFile
      ? '<div class="oh-card"><div class="oh-row" style="justify-content:space-between;"><strong>' + esc(state.previewFile.path) + ' <span class="oh-muted">(' + fmtBytes(state.previewFile.size_bytes) + ')</span></strong>' +
        '<div class="oh-row"><button type="button" class="oh-btn-sec" id="oh-copy-file">' + T('Copiar texto/código', 'Copy text/code') + '</button><button type="button" class="oh-btn-sec" id="oh-dl-file">' + T('Baixar este arquivo', 'Download this file') + '</button></div></div>' +
        '<pre class="oh-code"><code>' + esc(state.previewFile.content || '') + '</code></pre></div>'
      : '<div class="oh-card"><div class="oh-empty">' + T('Selecione um arquivo à esquerda para visualizar, copiar ou baixar.', 'Select a file on the left to preview, copy, or download.') + '</div></div>';

    var logsTxt = ((r.test_stdout || '') + (r.test_stderr ? '\n' + r.test_stderr : '')).trim();
    var filesHtml = r.expired
      ? '<div class="oh-empty">' + T('Arquivos expirados conforme retenção do plano.', 'Files expired per plan retention.') + '</div>'
      : (files.length
        ? files.map(function (f) {
            return '<div class="oh-file-row"><span style="min-width:0;overflow-wrap:anywhere;"><code>' + esc(f.path) + '</code> <span class="oh-muted">' + (f.size_bytes ? '(' + fmtBytes(f.size_bytes) + ')' : '') + '</span></span>' +
              '<div class="oh-row" style="flex-shrink:0;"><button type="button" class="oh-btn-sec" data-oh-prev="' + esc(f.path) + '">' + T('Prévia', 'Preview') + '</button><button type="button" class="oh-btn-sec" data-oh-dl="' + esc(f.path) + '">' + T('Baixar', 'Download') + '</button></div></div>';
          }).join('')
        : '<div class="oh-muted">' + T('Nenhum arquivo gerado.', 'No files generated.') + '</div>');

    box.innerHTML =
      '<div class="oh-row" style="justify-content:space-between;margin-bottom:12px;">' +
      '<button type="button" class="oh-btn-sec" id="oh-back-list">← ' + T('Voltar para Meus Projetos', 'Back to My Projects') + '</button>' +
      '<div class="oh-row"><span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span> ' + exeBadgeHtml(r) + '</div></div>' +
      '<div class="oh-card" style="margin-bottom:12px;">' +
      '<div style="font-weight:800;font-size:16px;">' + esc(r.project) + '</div>' +
      '<div class="oh-muted">' + esc(fmtDate(r.at)) + ' · ' + esc(r.model || '—') + (r.git_commit ? (' · commit <code>' + esc(r.git_commit) + '</code>') : '') + '</div>' +
      '<div><strong>' + T('Pedido:', 'Prompt:') + '</strong> ' + esc(r.prompt || '—') + '</div>' +
      '<div class="oh-row">' +
      (ei && ei.available ? '<button type="button" class="oh-btn-exe" id="oh-det-exe-top">⬇ ' + T('Baixar executável (.exe)', 'Download .exe') + '</button>' : '') +
      (r.kind !== 'video' ? '<button type="button" class="oh-btn-sec" id="oh-det-zip">📦 ' + T('Baixar ZIP (código-fonte)', 'Download ZIP (source)') + '</button>' : '') +
      '<button type="button" class="oh-btn-sec" id="oh-det-share">' + T('Compartilhar link', 'Share link') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-rerun">' + T('Gerar nova versão', 'New version') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-arch">' + (r.archived ? T('Desarquivar', 'Unarchive') : T('Arquivar', 'Archive')) + '</button>' +
      '<button type="button" class="oh-btn-danger" id="oh-det-del">' + T('Excluir', 'Delete') + '</button>' +
      '</div></div>' +
      exeCardHtml + videoCardHtml + shareHtml +
      '<div class="oh-detail-grid" style="margin-top:12px;">' +
      '<div class="oh-card"><strong>' + (r.kind === 'video' ? T('Roteiro & Metadados', 'Script & Metadata') : T('Código-fonte & Arquivos', 'Source Code & Files')) + ' (' + files.length + '):</strong><div>' + filesHtml + '</div></div>' +
      '<div>' + previewHtml +
      (logsTxt ? '<div class="oh-card" style="margin-top:12px;"><strong>' + T('Logs de teste (exit ', 'Test logs (exit ') + esc(r.test_exit_code) + '):</strong><pre class="oh-code" style="max-height:180px;">' + esc(logsTxt) + '</pre></div>' : '') +
      '</div></div>' +
      '<div id="oh-det-msg" class="oh-muted" style="margin-top:8px;"></div>';

    document.getElementById('oh-back-list').addEventListener('click', function () { stopPoll(); state.selected = null; state.previewFile = null; state.videoData = null; state.videoPlayErr = ''; renderProjectList(); });
    var bExe = document.getElementById('oh-det-exe'); if (bExe) bExe.addEventListener('click', function () { downloadExe(r.run_id); });
    var bExeTop = document.getElementById('oh-det-exe-top'); if (bExeTop) bExeTop.addEventListener('click', function () { downloadExe(r.run_id); });
    var bSha = document.getElementById('oh-copy-sha'); if (bSha && ei) bSha.addEventListener('click', function () { copyText(ei.sha256 || '', bSha); });
    var bBld = document.getElementById('oh-build-exe-now');
    if (bBld) bBld.addEventListener('click', function () {
      bBld.disabled = true;
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'build_exe', run_id: r.run_id }).then(function (res) {
        if (res.ok && res.d.run) { state.selected = res.d.run; renderProjectList(); startDetailPoll(r.run_id); }
      });
    });
    var player = document.getElementById('oh-player');
    if (player) {
      player.addEventListener('error', function () {
        state.videoPlayErr = T('Prévia direta bloqueada pelo navegador ou link expirado. Use o botão "Baixar MP4" acima para assistir localmente.', 'Inline preview unavailable or link expired. Use "Download MP4" above to play locally.');
        var msg = document.getElementById('oh-det-msg');
        if (msg) msg.textContent = state.videoPlayErr;
      });
    }
    var bMp4 = document.getElementById('oh-dl-mp4'); if (bMp4) bMp4.addEventListener('click', function () { downloadVideoFile(r.run_id, false); });
    var bTh = document.getElementById('oh-dl-thumb'); if (bTh) bTh.addEventListener('click', function () { downloadVideoFile(r.run_id, true); });
    var bCpSc = document.getElementById('oh-copy-script');
    if (bCpSc) bCpSc.addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'file', run_id: r.run_id, path: 'roteiro.txt' }).then(function (fr) {
        if (fr.ok && fr.d.file) copyText(fr.d.file.content || r.prompt || '', bCpSc);
        else copyText(r.prompt || '', bCpSc);
      });
    });
    var bZip = document.getElementById('oh-det-zip'); if (bZip) bZip.addEventListener('click', function () { downloadZip(r.run_id); });
    document.getElementById('oh-det-rerun').addEventListener('click', function () { prepareRerun(r); });
    document.getElementById('oh-det-share').addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'share', run_id: r.run_id }).then(function (res) {
        if (res.ok && res.d.share) { state.selected.share_token = res.d.share.share_token; renderProjectList(); }
      });
    });
    var btnCopyShare = document.getElementById('oh-copy-share');
    if (btnCopyShare) btnCopyShare.addEventListener('click', function () { copyText('https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + r.share_token, btnCopyShare); });
    var btnUnshare = document.getElementById('oh-unshare-btn');
    if (btnUnshare) btnUnshare.addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'unshare', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected.share_token = null; renderProjectList(); }
      });
    });
    document.getElementById('oh-det-arch').addEventListener('click', function () {
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: r.archived ? 'unarchive' : 'archive', run_id: r.run_id }).then(function (res) {
        if (res.ok) { stopPoll(); state.selected = null; state.previewFile = null; loadRuns(); }
      });
    });
    document.getElementById('oh-det-del').addEventListener('click', function () {
      if (!confirm(T('Excluir este projeto e seus arquivos permanentemente?', 'Permanently delete this project and its files?'))) return;
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'delete', run_id: r.run_id }).then(function (res) {
        if (res.ok) { stopPoll(); state.selected = null; state.previewFile = null; loadRuns(); }
      });
    });
    box.querySelectorAll('[data-oh-prev]').forEach(function (el) { el.addEventListener('click', function () { loadFilePreview(r.run_id, el.getAttribute('data-oh-prev'), false); }); });
    box.querySelectorAll('[data-oh-dl]').forEach(function (el) { el.addEventListener('click', function () { loadFilePreview(r.run_id, el.getAttribute('data-oh-dl'), true); }); });
    var bCopy = document.getElementById('oh-copy-file'); if (bCopy && state.previewFile) bCopy.addEventListener('click', function () { copyText(state.previewFile.content || '', bCopy); });
    var bDl = document.getElementById('oh-dl-file'); if (bDl && state.previewFile) bDl.addEventListener('click', function () { triggerBlobDownload(state.previewFile.content || '', (state.previewFile.path || 'file.txt').split('/').pop(), 'text/plain;charset=utf-8'); });
  }

  function startDetailPoll(runId) {
    stopPoll();
    var tries = 0;
    state.pollTimer = setInterval(function () {
      tries += 1;
      if (tries > 60 || !state.selected || state.selected.run_id !== runId) { stopPoll(); return; }
      apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'detail', run_id: runId }).then(function (res) {
        if (!res.ok || !res.d.run) return;
        state.selected = res.d.run;
        var stExe = (res.d.run.exe_info || {}).status;
        var stVid = (res.d.run.video_info || {}).status;
        var stillRunning = (stExe === 'building') || (res.d.run.status === 'running') || (stVid === 'generating_script' || stVid === 'rendering');
        if (!stillRunning) {
          stopPoll();
          if (res.d.run.video_info && res.d.run.video_info.available) {
            apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'video', run_id: runId }).then(function (vr) {
              if (vr.ok) { state.videoData = vr.d; }
              renderProjectList();
            });
            var f0 = (res.d.run.files_changed || [])[0];
            if (f0) loadFilePreview(runId, f0, false);
            return;
          }
        }
        renderProjectList();
      });
    }, 3000);
  }

  function openDetail(runId) {
    stopPoll();
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'detail', run_id: runId }).then(function (res) {
      if (!res.ok) return;
      state.selected = res.d.run; state.previewFile = null; state.videoData = null; state.videoPlayErr = '';
      renderProjectList();
      var stExe = (state.selected.exe_info || {}).status;
      var stVid = (state.selected.video_info || {}).status;
      if (stExe === 'building' || state.selected.status === 'running' || stVid === 'generating_script' || stVid === 'rendering') {
        startDetailPoll(runId);
      }
      if (state.selected.video_info && state.selected.video_info.available) {
        apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'video', run_id: runId }).then(function (vr) {
          if (vr.ok && vr.d.video_url) { state.videoData = vr.d; renderProjectList(); }
        });
      }
      var first = (state.selected.files_changed || [])[0];
      if (first && !state.selected.expired) loadFilePreview(runId, first, false);
    });
  }

  function loadFilePreview(runId, relPath, doDownload) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'file', run_id: runId, path: relPath }).then(function (res) {
      if (!res.ok) return;
      state.previewFile = res.d.file;
      if (doDownload) triggerBlobDownload(state.previewFile.content || '', (state.previewFile.path || 'file.txt').split('/').pop(), 'text/plain;charset=utf-8');
      renderProjectList();
    });
  }

  function downloadZip(runId) {
    apiCall('/api/pandora-one/openhands/action', 'POST', { action: 'zip', run_id: runId }).then(function (res) {
      if (res.ok && res.d.zip_b64) triggerBlobDownload(b64ToBytes(res.d.zip_b64), res.d.filename || 'projeto.zip', 'application/zip');
    });
  }

  function prepareRerun(r) {
    stopPoll();
    state.selected = null; state.previewFile = null; state.videoData = null;
    if (r.kind === 'video') {
      var vp = document.getElementById('oh-vid-prompt');
      if (vp) vp.value = r.prompt || '';
      setTab('video');
      return;
    }
    var pIn = document.getElementById('oh-proj');
    var tIn = document.getElementById('oh-prompt');
    if (pIn) pIn.value = String(r.project || 'projeto').replace(/-v\d+$/, '') + '-v2';
    if (tIn) tIn.value = r.prompt || '';
    setTab('run');
  }

  function loadRuns() {
    var box = document.getElementById('oh-proj-content');
    if (box && !state.selected) box.innerHTML = '<div class="oh-muted">' + T('Carregando seus projetos...', 'Loading your projects...') + '</div>';
    apiCall('/api/pandora-one/openhands/runs', 'GET').then(function (res) {
      if (!res.ok) {
        if (box) box.innerHTML = '<div class="oh-empty"><div style="font-weight:700;margin-bottom:6px;">' + T('Entre na sua conta GAIA para acessar seus projetos OpenHands', 'Sign in to your GAIA account to access your OpenHands projects') + '</div><div class="oh-muted" style="margin-bottom:12px;">' + T('Seus projetos, executáveis .exe, vídeos com avatar e downloads ZIP ficam isolados na sua conta.', 'Your projects, .exe executables, avatar videos and ZIP downloads stay isolated in your account.') + '</div><a class="oh-btn" href="/cliente.html?lang=' + (isEn() ? 'en' : 'pt') + '">' + T('Ir para Área do Cliente', 'Go to Client Area') + '</a></div>';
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

  function readAvatarFile(file, labelEl) {
    if (!file) { state.customAvatarB64 = ''; if (labelEl) labelEl.textContent = ''; return; }
    var reader = new FileReader();
    reader.onload = function () {
      var img = new Image();
      img.onload = function () {
        var maxD = 512;
        var scale = Math.min(1, maxD / Math.max(img.width || 1, img.height || 1));
        var c = document.createElement('canvas');
        c.width = Math.max(64, Math.round(img.width * scale));
        c.height = Math.max(64, Math.round(img.height * scale));
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        state.customAvatarB64 = c.toDataURL('image/jpeg', 0.85).split(',')[1] || '';
        if (labelEl) labelEl.textContent = T('Avatar carregado: ', 'Avatar loaded: ') + file.name;
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  }

  function buildUI() {
    if (document.getElementById('oh-page-ready')) return;
    injectStyle();
    var page = document.getElementById('openhands-page');
    if (!page) {
      var ws = document.querySelector('main.workspace') || document.body;
      page = document.createElement('section');
      page.id = 'openhands-page'; page.className = 'openhands-page'; page.hidden = true;
      ws.insertBefore(page, ws.firstChild);
    }

    page.innerHTML =
      '<div id="oh-page-ready" class="oh-hero">' +
      '<div><div class="oh-hero-title"><h2>⚡ OpenHands Studio</h2><span class="oh-quota-pill" id="oh-quota-pill">' + T('Cota por plano', 'Plan quota') + '</span></div>' +
      '<div class="oh-hero-sub">' + T('Gere apps com executável Windows (.exe) e vídeos comerciais com Avatar, voz neural e legendas na Azure A10 24/7 — sincronizado com a Área do Cliente.', 'Build standalone Windows (.exe) apps and Avatar + neural-voice videos on Azure A10 24/7 — synced with Client Area.') + '</div></div>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-hero-new">' + T('+ Nova Tarefa (.exe)', '+ New Task (.exe)') + '</button>' +
      '<button type="button" class="oh-btn-vid" id="oh-hero-vid">🎬 ' + T('Novo Vídeo', 'New Video') + '</button>' +
      '<a class="oh-btn-sec" href="/cliente.html?lang=' + (isEn() ? 'en' : 'pt') + '#gaia-client-my-projects">' + T('Área do Cliente', 'Client Area') + '</a>' +
      '<button type="button" class="oh-btn-sec" id="oh-back-chat">← ' + T('Voltar ao Chat', 'Back to Chat') + '</button>' +
      '</div></div>' +
      '<div class="oh-tabs" role="tablist">' +
      '<button type="button" class="oh-tab is-active" id="oh-tab-projects" role="tab">' + T('Meus Projetos / Arquivos', 'My Projects / Files') + ' (<span id="oh-proj-count">0</span>)</button>' +
      '<button type="button" class="oh-tab" id="oh-tab-run" role="tab">' + T('+ Nova Tarefa (App + .exe)', '+ New Task (App + .exe)') + '</button>' +
      '<button type="button" class="oh-tab" id="oh-tab-video" role="tab">🎬 ' + T('Vídeo com Avatar (Azure A10)', 'Avatar Video (Azure A10)') + '</button>' +
      '</div>' +
      '<div id="oh-view-projects"><div id="oh-proj-content"></div></div>' +
      '<div id="oh-view-run" hidden><div class="oh-card" style="max-width:820px;">' +
      '<div class="oh-muted" style="margin-bottom:6px;">' + T('Descreva o programa, app desktop, calculadora, conversor ou automação. O OpenHands gera o código, executa testes e compila o executável Windows (.exe) portátil na Azure A10 com Windows Defender e SHA-256.', 'Describe the app, desktop tool, calculator, converter or automation. OpenHands generates code, runs tests and builds a portable Windows (.exe) on Azure A10 with Windows Defender & SHA-256.') + '</div>' +
      '<label class="oh-label" for="oh-proj">' + T('Nome do projeto', 'Project name') + '</label>' +
      '<input id="oh-proj" type="text" maxlength="48" placeholder="' + T('Ex.: calculadora-desktop', 'e.g. desktop-calculator') + '" value="calculadora">' +
      '<label class="oh-label" for="oh-prompt">' + T('Descrição da tarefa e funções esperadas', 'Task description and expected features') + '</label>' +
      '<textarea id="oh-prompt" rows="6" maxlength="2000" placeholder="' + T('Ex.: Calculadora desktop completa em Python Tkinter com soma, subtração, multiplicação, divisão e histórico...', 'e.g. Full desktop calculator in Python Tkinter with history...') + '"></textarea>' +
      '<label class="oh-check"><input type="checkbox" id="oh-build-exe" checked> <span>' + T('Compilar executável Windows portátil (.exe) na Azure A10 (abre com 2 cliques, sem precisar de Python)', 'Build portable Windows executable (.exe) on Azure A10 (double-click ready, no Python needed)') + '</span></label>' +
      '<div class="oh-row"><button type="button" class="oh-btn-exe" id="oh-run-btn">⚡ ' + T('Gerar Programa + .exe', 'Build Program + .exe') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-cancel-run">' + T('Ver Meus Projetos', 'View My Projects') + '</button></div>' +
      '<div id="oh-status"></div></div></div>' +
      '<div id="oh-view-video" hidden><div class="oh-card" style="max-width:920px;">' +
      '<div class="oh-muted">' + T('Produção completa na Azure A10 24/7: roteiro comercial, voz neural natural PT-BR/EN, apresentador com lip-sync sincronizado ao áudio, legendas palavra por palavra, capa JPG e MP4 H.264/AAC salvo automaticamente em Meus Projetos e na Área do Cliente.', 'Full Azure A10 24/7 production: commercial script, natural PT-BR/EN neural voice, audio-synced lip-sync presenter, word-by-word captions, JPG cover & H.264/AAC MP4 saved in My Projects & Client Area.') + '</div>' +
      '<label class="oh-label" for="oh-vid-prompt">' + T('Tema ou roteiro do vídeo', 'Video topic or script') + '</label>' +
      '<textarea id="oh-vid-prompt" rows="4" maxlength="900" placeholder="' + T('Ex.: Apresente o GAIA TAX para escritórios de contabilidade, destacando a auditoria automática de XML NF-e e a simulação CBS/IBS da Reforma Tributária.', 'e.g. Introduce GAIA Pandora One AI workspace with autonomous coding, video studio, and Azure A10 GPU acceleration.') + '"></textarea>' +
      '<div class="oh-form-grid">' +
      '<div><label class="oh-label" for="oh-vid-aspect">' + T('Formato / Resolução', 'Format / Resolution') + '</label>' +
      '<select id="oh-vid-aspect"><option value="9:16">9:16 · Vertical (Reels / Shorts / TikTok · 1080×1920)</option><option value="16:9">16:9 · Horizontal (YouTube / Web · 1920×1080)</option><option value="1:1">1:1 · Quadrado (Feed · 1080×1080)</option></select></div>' +
      '<div><label class="oh-label" for="oh-vid-avatar">' + T('Avatar / Apresentador', 'Avatar / Presenter') + '</label>' +
      '<select id="oh-vid-avatar"><option value="female">' + T('Apresentadora Profissional (Mulher)', 'Professional Female Presenter') + '</option><option value="male">' + T('Apresentador Profissional (Homem)', 'Professional Male Presenter') + '</option><option value="executive">' + T('Apresentador Executivo Corporativo', 'Corporate Executive Presenter') + '</option></select></div>' +
      '<div><label class="oh-label" for="oh-vid-voice">' + T('Voz Neural Natural', 'Natural Neural Voice') + '</label>' +
      '<select id="oh-vid-voice"><option value="pt">Português (Brasil) · Microsoft Neural</option><option value="en">English (US) · Microsoft Neural</option></select></div>' +
      '<div><label class="oh-label" for="oh-vid-style">' + T('Estilo Visual da Cena', 'Visual Scene Style') + '</label>' +
      '<select id="oh-vid-style"><option value="executive">' + T('Executivo Premium (Azul & Dourado)', 'Executive Premium (Navy & Gold)') + '</option><option value="tech">' + T('Tech Futurista (Ciano & Índigo)', 'Futuristic Tech (Cyan & Indigo)') + '</option><option value="editorial">' + T('Editorial Sofisticado (Esmeralda)', 'Sophisticated Editorial (Emerald)') + '</option></select></div>' +
      '<div><label class="oh-label" for="oh-vid-onscreen">' + T('Texto em destaque na tela (opcional)', 'On-screen headline (optional)') + '</label>' +
      '<input id="oh-vid-onscreen" type="text" maxlength="90" placeholder="' + T('Ex.: GAIA NEMISIS · IA CORPORATIVA', 'e.g. GAIA NEMISIS · ENTERPRISE AI') + '"></div>' +
      '<div><label class="oh-label" for="oh-vid-cta">' + T('Chamada final / CTA (opcional)', 'Closing call-to-action (optional)') + '</label>' +
      '<input id="oh-vid-cta" type="text" maxlength="90" placeholder="' + T('Ex.: Teste agora gratuitamente', 'e.g. Start free today') + '"></div>' +
      '<div><label class="oh-label" for="oh-vid-link">' + T('Link na tela final', 'Closing link') + '</label>' +
      '<input id="oh-vid-link" type="text" maxlength="80" value="gaia.lamayoai.com"></div>' +
      '<div><label class="oh-label" for="oh-vid-avatar-file">' + T('Enviar foto de avatar próprio (opcional)', 'Upload custom avatar photo (optional)') + '</label>' +
      '<input id="oh-vid-avatar-file" type="file" accept="image/png,image/jpeg,image/webp"><div id="oh-vid-avatar-lbl" class="oh-muted"></div></div>' +
      '</div>' +
      '<div class="oh-row" style="margin:6px 0 10px;">' +
      '<label class="oh-check"><input type="checkbox" id="oh-vid-captions" checked> <span>' + T('Legendas sincronizadas palavra por palavra', 'Word-by-word synced captions') + '</span></label>' +
      '<label class="oh-check"><input type="checkbox" id="oh-vid-music" checked> <span>' + T('Trilha sonora discreta', 'Subtle background music') + '</span></label>' +
      '<label class="oh-check"><input type="checkbox" id="oh-vid-autoscript" checked> <span>' + T('Roteirizar comercialmente com IA', 'AI commercial scriptwriting') + '</span></label>' +
      '</div>' +
      '<div class="oh-row"><button type="button" class="oh-btn-vid" id="oh-vid-btn">🎬 ' + T('Gerar Vídeo com Avatar na Azure A10', 'Generate Avatar Video on Azure A10') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-vid-projects">' + T('Ver Meus Projetos', 'View My Projects') + '</button></div>' +
      '<div id="oh-vid-status"></div></div></div>';

    var navBtn = document.getElementById('nav-openhands');
    if (navBtn) {
      var navChip = document.getElementById('nav-oh-chip');
      if (navChip) navChip.textContent = T('Projetos', 'Projects');
      navBtn.addEventListener('click', function () { openFullPage('projects'); });
    }
    var bar = document.querySelector('.composer-bottom');
    if (bar && !document.getElementById('oh-toggle-btn')) {
      var btn = document.createElement('button');
      btn.id = 'oh-toggle-btn'; btn.type = 'button'; btn.className = 'tool-button';
      btn.textContent = T('⚡ OpenHands · Projetos', '⚡ OpenHands · Projects');
      var voiceBtn = document.getElementById('open-voice-modal-btn');
      bar.insertBefore(btn, voiceBtn || bar.firstChild);
      btn.addEventListener('click', function () { openFullPage('projects'); });
    }
    document.querySelectorAll('.sidebar .nav-item[data-module], #new-conversation').forEach(function (el) {
      el.addEventListener('click', function () { if (state.open) closeFullPage(false); });
    });
    var convList = document.getElementById('conversation-list');
    if (convList) convList.addEventListener('click', function () { if (state.open) closeFullPage(false); });

    document.getElementById('oh-hero-new').addEventListener('click', function () { setTab('run'); });
    document.getElementById('oh-hero-vid').addEventListener('click', function () { setTab('video'); });
    document.getElementById('oh-back-chat').addEventListener('click', function () { closeFullPage(true); });
    document.getElementById('oh-tab-projects').addEventListener('click', function () { stopPoll(); state.selected = null; state.previewFile = null; setTab('projects'); });
    document.getElementById('oh-tab-run').addEventListener('click', function () { setTab('run'); });
    document.getElementById('oh-tab-video').addEventListener('click', function () { setTab('video'); });
    document.getElementById('oh-cancel-run').addEventListener('click', function () { setTab('projects'); });
    document.getElementById('oh-vid-projects').addEventListener('click', function () { setTab('projects'); });

    var avFile = document.getElementById('oh-vid-avatar-file');
    var avLbl = document.getElementById('oh-vid-avatar-lbl');
    if (avFile) avFile.addEventListener('change', function () { readAvatarFile(avFile.files && avFile.files[0], avLbl); });

    document.getElementById('oh-run-btn').addEventListener('click', function () {
      var proj = (document.getElementById('oh-proj').value || 'projeto').trim();
      var prompt = (document.getElementById('oh-prompt').value || '').trim();
      var buildExe = Boolean(document.getElementById('oh-build-exe').checked);
      var st = document.getElementById('oh-status');
      if (prompt.length < 10) { st.textContent = T('Descreva a tarefa com pelo menos 10 caracteres.', 'Describe the task with at least 10 characters.'); return; }
      st.textContent = T('1/3 Gerando código e executando testes automatizados...', '1/3 Generating code and running automated tests...');
      var runBtn = document.getElementById('oh-run-btn');
      runBtn.disabled = true;
      apiCall('/api/pandora-one/openhands/run', 'POST', { project: proj, prompt: prompt, build_exe: buildExe })
        .then(function (res) {
          runBtn.disabled = false;
          if (!res.ok) {
            st.textContent = (res.code === 429 ? T('Cota atingida: ', 'Quota reached: ') : T('Erro (', 'Error (') + res.code + '): ') + ((res.d && (res.d.message || res.d.error)) || 'falha');
            return;
          }
          var r = res.d.run || {};
          if (r.quota_after) { state.quota = r.quota_after; updateQuotaPill(); }
          st.textContent = buildExe ? T('Código pronto! Compilando executável (.exe) na Azure A10 e abrindo detalhes...', 'Code ready! Building Windows (.exe) on Azure A10 and opening details...') : T('Concluído! Abrindo arquivos...', 'Done! Opening files...');
          state.selected = r; state.previewFile = null;
          setTab('projects');
          if (r.run_id) openDetail(r.run_id);
        })
        .catch(function () { runBtn.disabled = false; st.textContent = T('Erro de conexão.', 'Connection error.'); });
    });

    document.getElementById('oh-vid-btn').addEventListener('click', function () {
      var vp = (document.getElementById('oh-vid-prompt').value || '').trim();
      var vst = document.getElementById('oh-vid-status');
      if (vp.length < 8) { vst.textContent = T('Informe o tema ou roteiro do vídeo (mínimo 8 caracteres).', 'Enter a video topic or script (min 8 chars).'); return; }
      vst.textContent = T('Enviando tarefa para a fila da Azure A10 (roteiro → voz neural → avatar/lip-sync → render MP4)...', 'Submitting job to Azure A10 queue (script → neural voice → avatar/lip-sync → MP4 render)...');
      var vb = document.getElementById('oh-vid-btn'); vb.disabled = true;
      var payload = {
        prompt: vp,
        aspect: document.getElementById('oh-vid-aspect').value,
        avatar: document.getElementById('oh-vid-avatar').value,
        avatar_b64: state.customAvatarB64 || '',
        voice_lang: document.getElementById('oh-vid-voice').value,
        style: document.getElementById('oh-vid-style').value,
        on_screen_text: (document.getElementById('oh-vid-onscreen').value || '').trim(),
        cta_text: (document.getElementById('oh-vid-cta').value || '').trim(),
        cta_link: (document.getElementById('oh-vid-link').value || 'gaia.lamayoai.com').trim(),
        captions: Boolean(document.getElementById('oh-vid-captions').checked),
        music_bed: Boolean(document.getElementById('oh-vid-music').checked),
        auto_script: Boolean(document.getElementById('oh-vid-autoscript').checked)
      };
      apiCall('/api/pandora-one/video/queue', 'POST', payload).then(function (res) {
        vb.disabled = false;
        if (!res.ok) {
          vst.textContent = (res.code === 429 ? T('Cota atingida: ', 'Quota reached: ') : T('Erro (', 'Error (') + res.code + '): ') + ((res.d && (res.d.message || res.d.error)) || 'falha');
          return;
        }
        var proj = res.d.project;
        if (proj && proj.quota_after) { state.quota = proj.quota_after; updateQuotaPill(); }
        vst.textContent = T('Vídeo na fila da Azure A10! Abrindo acompanhamento em tempo real em Meus Projetos...', 'Video queued on Azure A10! Opening live progress in My Projects...');
        if (proj && proj.run_id) { setTab('projects'); openDetail(proj.run_id); }
      }).catch(function () { vb.disabled = false; vst.textContent = T('Azure A10 indisponível no momento.', 'Azure A10 temporarily unreachable.'); });
    });

    apiCall('/api/pandora-one/openhands/runs', 'GET').then(function (res) {
      if (res.ok && res.d && res.d.quota) { state.quota = res.d.quota; updateQuotaPill(); }
    }).catch(function () {});

    if (location.hash === '#openhands' || /[?&]openhands=1/.test(location.search)) {
      openFullPage(/[?&]new=1/.test(location.search) ? 'run' : (/[?&]video=1/.test(location.search) ? 'video' : 'projects'));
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
      el.style.setProperty('background', isOn ? '#f59e0b' : 'transparent', 'important');
      el.style.setProperty('color', isOn ? '#0b1120' : ((document.documentElement.getAttribute('data-theme') === 'light') ? '#0f172a' : '#e2e8f0'), 'important');
      el.setAttribute('aria-pressed', isOn ? 'true' : 'false');
    });
  }

  function boot() { buildUI(); setTimeout(syncLangPill, 150); }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
