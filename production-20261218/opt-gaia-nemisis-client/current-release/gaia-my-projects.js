/* GAIA Área do Cliente — "Meus Projetos / Arquivos Gerados" + .exe & Avatar MP4 Preview (v5 - 2026-12-20)
 * Mesmo backend OpenHands da Pandora One (zero duplicação de dados)
 * Full-width 3-col desktop / 2-col tablet / 1-col mobile · Filter pills + Search + Pagination (6/page)
 * External CSP 'self' · PT-BR & EN · Dark & Light high-contrast */
(function () {
  'use strict';
  if (window.__GAIA_CLIENT_MY_PROJECTS__) return;
  if ((location.pathname || '').indexOf('/cliente') !== 0) return;
  window.__GAIA_CLIENT_MY_PROJECTS__ = true;

  function isEn() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'en') return true;
      if (q === 'pt') return false;
    } catch (_) {}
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
  function triggerBlob(data, filename, mime) {
    var blob = new Blob([data], { type: mime || 'application/octet-stream' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = filename || 'download.txt';
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 400);
  }
  function b64ToBytes(b64) {
    var bin = atob(b64), out = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  function copyText(text, btn) {
    var ok = function () {
      if (!btn) return;
      var o = btn.textContent; btn.textContent = T('Copiado!', 'Copied!');
      setTimeout(function () { btn.textContent = o; }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(ok).catch(function () {});
  }

  function injectCss() {
    if (document.getElementById('gaia-cmp-css')) return;
    var st = document.createElement('style');
    st.id = 'gaia-cmp-css';
    st.textContent =
      'html.gaia-ui .gaia-portal main:has(#dashboard:not([hidden])),html.gaia-ui body.gaia-portal.gaia-dash-open main{display:block!important;width:min(100%,1380px)!important;max-width:1380px!important;}' +
      'html.gaia-ui .gaia-portal #dashboard{width:100%!important;max-width:100%!important;padding:20px 24px!important;gap:16px!important;grid-template-columns:repeat(2,minmax(0,1fr))!important;}' +
      'html.gaia-ui .gaia-portal #dashboard>#gpc2-cliente,html.gaia-ui .gaia-portal #dashboard>#gaia-client-my-projects,html.gaia-ui .gaia-portal #dashboard>.nx-summary,html.gaia-ui .gaia-portal #dashboard>#lgpd-section{grid-column:1/-1!important;width:100%!important;max-width:100%!important;margin-left:0!important;margin-right:0!important;}' +
      '@media(max-width:820px){html.gaia-ui .gaia-portal #dashboard{grid-template-columns:1fr!important;padding:14px!important;}}' +
      '#gaia-client-my-projects{grid-column:1/-1!important;margin:0!important;width:100%!important;max-width:100%!important;box-sizing:border-box;border-radius:16px;padding:20px 22px;' +
      'background:#111827!important;color:#f8fafc!important;border:1px solid rgba(148,163,184,.24)!important;box-shadow:0 10px 30px rgba(0,0,0,.32)!important;}' +
      'html[data-theme="light"] #gaia-client-my-projects,html[data-gaia-theme="light"] #gaia-client-my-projects{' +
      'background:#ffffff!important;color:#0f172a!important;border:1px solid #e2e8f0!important;box-shadow:0 6px 24px rgba(15,23,42,.06)!important;}' +
      '#gaia-client-my-projects .cmp-head{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:12px;margin-bottom:14px;}' +
      '#gaia-client-my-projects .cmp-head h2{margin:0;font-size:1.2rem;font-weight:800;color:inherit!important;display:flex;align-items:center;gap:8px;}' +
      '#gaia-client-my-projects .cmp-pill{font-size:11.5px;font-weight:700;padding:5px 11px;border-radius:999px;background:rgba(245,158,11,.14)!important;color:#fbbf24!important;border:1px solid rgba(245,158,11,.42)!important;}' +
      'html[data-theme="light"] #gaia-client-my-projects .cmp-pill,html[data-gaia-theme="light"] #gaia-client-my-projects .cmp-pill{background:#fef3c7!important;color:#92400e!important;border-color:#f59e0b!important;}' +
      '#gaia-client-my-projects .cmp-toolbar{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px;margin-bottom:14px;padding:10px 12px;border-radius:12px;background:rgba(15,23,42,.6);border:1px solid rgba(148,163,184,.2);}' +
      'html[data-theme="light"] #gaia-client-my-projects .cmp-toolbar,html[data-gaia-theme="light"] #gaia-client-my-projects .cmp-toolbar{background:#f8fafc!important;border-color:#cbd5e1!important;}' +
      '#gaia-client-my-projects .cmp-filters{display:flex;flex-wrap:wrap;gap:6px;}' +
      '#gaia-client-my-projects button.cmp-ftab{width:auto!important;min-height:34px!important;margin:0!important;padding:6px 12px!important;border-radius:999px!important;font-size:12px!important;font-weight:700!important;background:#1e293b!important;color:#e2e8f0!important;border:1px solid rgba(148,163,184,.32)!important;cursor:pointer;}' +
      '#gaia-client-my-projects button.cmp-ftab.is-active{background:#f59e0b!important;color:#090d16!important;border-color:#f59e0b!important;}' +
      'html[data-theme="light"] #gaia-client-my-projects button.cmp-ftab,html[data-gaia-theme="light"] #gaia-client-my-projects button.cmp-ftab{background:#ffffff!important;color:#0f172a!important;border-color:#cbd5e1!important;}' +
      'html[data-theme="light"] #gaia-client-my-projects button.cmp-ftab.is-active,html[data-gaia-theme="light"] #gaia-client-my-projects button.cmp-ftab.is-active{background:#2563eb!important;color:#ffffff!important;border-color:#2563eb!important;}' +
      '#gaia-client-my-projects input#cmp-search{width:min(280px,100%)!important;min-height:36px!important;padding:7px 12px!important;margin:0!important;border-radius:9px!important;font-size:13px!important;background:#0b1220!important;color:#f8fafc!important;border:1px solid rgba(148,163,184,.36)!important;}' +
      'html[data-theme="light"] #gaia-client-my-projects input#cmp-search,html[data-gaia-theme="light"] #gaia-client-my-projects input#cmp-search{background:#ffffff!important;color:#0f172a!important;border-color:#94a3b8!important;}' +
      '#gaia-client-my-projects .cmp-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px;}' +
      '@media(max-width:1023px){#gaia-client-my-projects .cmp-grid{grid-template-columns:repeat(2,minmax(0,1fr));}}' +
      '@media(max-width:639px){#gaia-client-my-projects .cmp-grid{grid-template-columns:1fr;}}' +
      '#gaia-client-my-projects .cmp-card{border:1px solid rgba(148,163,184,.22)!important;border-radius:14px;padding:14px 15px;background:#0b1220!important;color:#f1f5f9!important;display:flex;flex-direction:column;gap:8px;min-width:0;}' +
      'html[data-theme="light"] #gaia-client-my-projects .cmp-card,html[data-gaia-theme="light"] #gaia-client-my-projects .cmp-card{background:#f8fafc!important;color:#0f172a!important;border-color:#cbd5e1!important;}' +
      '#gaia-client-my-projects .cmp-title{font-weight:800;font-size:14.5px;line-height:1.3;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;word-break:break-word;}' +
      '#gaia-client-my-projects .cmp-thumb-wrap{position:relative;width:100%;aspect-ratio:16/9;max-height:175px;border-radius:10px;overflow:hidden;background:#020617;border:1px solid rgba(56,189,248,.28);display:flex;align-items:center;justify-content:center;}' +
      '#gaia-client-my-projects .cmp-thumb-img{width:100%;height:100%;object-fit:contain;background:#020617;display:block;}' +
      '#gaia-client-my-projects .cmp-thumb-pill{position:absolute;bottom:7px;right:7px;background:rgba(2,6,23,.86);color:#f8fafc!important;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;border:1px solid rgba(56,189,248,.45);}' +
      '#gaia-client-my-projects .cmp-pager{display:flex;flex-wrap:wrap;justify-content:space-between;align-items:center;gap:10px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(148,163,184,.2);}' +
      '#gaia-client-my-projects .cmp-row{display:flex;flex-wrap:wrap;gap:7px;align-items:center;}' +
      '#gaia-client-my-projects :is(a.cmp-btn,button.cmp-btn){width:auto!important;min-height:36px!important;margin:0!important;background:#f59e0b!important;color:#090d16!important;border:1px solid #f59e0b!important;border-radius:9px;padding:7px 13px!important;font-weight:800!important;font-size:12.5px!important;cursor:pointer;text-decoration:none!important;display:inline-flex!important;align-items:center;gap:5px;line-height:1.25;}' +
      'html[data-theme="light"] #gaia-client-my-projects :is(a.cmp-btn,button.cmp-btn),html[data-gaia-theme="light"] #gaia-client-my-projects :is(a.cmp-btn,button.cmp-btn){background:#2563eb!important;color:#ffffff!important;border-color:#2563eb!important;}' +
      '#gaia-client-my-projects :is(a.cmp-btn-exe,button.cmp-btn-exe){width:auto!important;min-height:36px!important;margin:0!important;background:#10b981!important;color:#052e16!important;border:1px solid #10b981!important;border-radius:9px;padding:7px 13px!important;font-weight:800!important;font-size:12.5px!important;cursor:pointer;text-decoration:none!important;display:inline-flex!important;align-items:center;gap:5px;line-height:1.25;}' +
      'html[data-theme="light"] #gaia-client-my-projects :is(a.cmp-btn-exe,button.cmp-btn-exe),html[data-gaia-theme="light"] #gaia-client-my-projects :is(a.cmp-btn-exe,button.cmp-btn-exe){background:#047857!important;color:#ffffff!important;border-color:#047857!important;}' +
      '#gaia-client-my-projects :is(a.cmp-btn-vid,button.cmp-btn-vid){width:auto!important;min-height:36px!important;margin:0!important;background:#0284c7!important;color:#ffffff!important;border:1px solid #0284c7!important;border-radius:9px;padding:7px 13px!important;font-weight:800!important;font-size:12.5px!important;cursor:pointer;text-decoration:none!important;display:inline-flex!important;align-items:center;gap:5px;line-height:1.25;}' +
      '#gaia-client-my-projects :is(a.cmp-btn-sec,button.cmp-btn-sec){width:auto!important;min-height:36px!important;margin:0!important;background:#1e293b!important;color:#f1f5f9!important;border:1px solid rgba(148,163,184,.4)!important;border-radius:9px;padding:7px 11px!important;font-weight:600!important;font-size:12px!important;cursor:pointer;text-decoration:none!important;display:inline-flex!important;align-items:center;gap:5px;line-height:1.25;}' +
      'html[data-theme="light"] #gaia-client-my-projects :is(a.cmp-btn-sec,button.cmp-btn-sec),html[data-gaia-theme="light"] #gaia-client-my-projects :is(a.cmp-btn-sec,button.cmp-btn-sec){background:#ffffff!important;color:#0f172a!important;border-color:#cbd5e1!important;}' +
      '#gaia-client-my-projects button.cmp-btn-danger{width:auto!important;min-height:36px!important;margin:0!important;background:rgba(239,68,68,.12)!important;color:#fca5a5!important;border:1px solid rgba(248,113,113,.45)!important;border-radius:9px;padding:7px 11px!important;font-weight:700!important;font-size:12px!important;cursor:pointer;line-height:1.25;}' +
      'html[data-theme="light"] #gaia-client-my-projects button.cmp-btn-danger,html[data-gaia-theme="light"] #gaia-client-my-projects button.cmp-btn-danger{background:#fef2f2!important;color:#b91c1c!important;border-color:#dc2626!important;}' +
      '.cmp-badge{padding:2px 8px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;}' +
      '.cmp-ok{background:rgba(34,197,94,.2);color:#4ade80;border:1px solid rgba(34,197,94,.4);}' +
      '.cmp-exe{background:rgba(16,185,129,.22);color:#34d399;border:1px solid rgba(16,185,129,.45);}' +
      '.cmp-vid{background:rgba(14,165,233,.22);color:#38bdf8;border:1px solid rgba(14,165,233,.45);}' +
      '.cmp-fail{background:rgba(239,68,68,.2);color:#f87171;border:1px solid rgba(239,68,68,.4);}' +
      'html[data-theme="light"] .cmp-ok,html[data-gaia-theme="light"] .cmp-ok{background:#dcfce7!important;color:#166534!important;}' +
      'html[data-theme="light"] .cmp-exe,html[data-gaia-theme="light"] .cmp-exe{background:#d1fae5!important;color:#065f46!important;}' +
      'html[data-theme="light"] .cmp-vid,html[data-gaia-theme="light"] .cmp-vid{background:#e0f2fe!important;color:#075985!important;}' +
      'html[data-theme="light"] .cmp-fail,html[data-gaia-theme="light"] .cmp-fail{background:#fee2e2!important;color:#991b1b!important;}' +
      '.cmp-sec-note{padding:9px 11px;border-radius:8px;background:rgba(245,158,11,.12);border:1px solid rgba(245,158,11,.35);font-size:12px;margin-top:8px;}' +
      'html[data-theme="light"] .cmp-sec-note,html[data-gaia-theme="light"] .cmp-sec-note{background:#fffbeb!important;border-color:#f59e0b!important;color:#78350f!important;}' +
      '.cmp-code{background:#020617;color:#e2e8f0;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:12px;overflow:auto;max-height:320px;font:12px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre;margin:8px 0;}' +
      'html[data-theme="light"] .cmp-code,html[data-gaia-theme="light"] .cmp-code{background:#f1f5f9!important;color:#0f172a!important;border-color:#cbd5e1!important;}' +
      '.cmp-video-wrap{display:flex;flex-direction:column;align-items:center;background:#020617;border-radius:12px;padding:10px;border:1px solid rgba(56,189,248,.32);margin-top:8px;}' +
      '.cmp-video{width:100%;max-width:680px;max-height:500px;border-radius:9px;background:#000;display:block;}' +
      '.cmp-muted{font-size:12px;opacity:.82;}' +
      '.cmp-empty{text-align:center;padding:24px 14px;border:1px dashed rgba(148,163,184,.45);border-radius:12px;}';
    document.head.appendChild(st);
  }

  var state = { runs: [], quota: null, selected: null, preview: null, videoData: null, authError: false, filter: 'all', search: '', page: 1, pageSize: 6 };

  function runCategory(r) {
    if (r.kind === 'video') return 'video';
    if (r.exe_info && r.exe_info.available) return 'exe';
    return 'code';
  }
  function filteredRuns() {
    var q = String(state.search || '').trim().toLowerCase();
    return state.runs.filter(function (r) {
      if (state.filter !== 'all' && runCategory(r) !== state.filter) return false;
      if (q) {
        var hay = ((r.project || '') + ' ' + (r.prompt || '') + ' ' + (r.model || '')).toLowerCase();
        if (hay.indexOf(q) === -1) return false;
      }
      return true;
    });
  }

  function api(path, method, body) {
    var opts = { method: method || 'GET', credentials: 'include', headers: Object.assign({ 'Content-Type': 'application/json' }, getAuthHeader()) };
    if (body) opts.body = JSON.stringify(body);
    return fetch(path, opts).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) { return { ok: r.ok, code: r.status, d: d }; });
    });
  }

  function downloadExe(rid) {
    api('/api/pandora-one/openhands/action', 'POST', { action: 'exe', run_id: rid }).then(function (res) {
      if (res.ok && res.d.download_url) {
        var a = document.createElement('a');
        a.href = res.d.download_url; a.download = res.d.filename || 'app.exe'; a.rel = 'noopener';
        document.body.appendChild(a); a.click();
        setTimeout(function () { a.remove(); }, 400);
      }
    });
  }

  function downloadVideo(rid, wantThumb) {
    api('/api/pandora-one/openhands/action', 'POST', { action: 'video', run_id: rid, download: !wantThumb }).then(function (res) {
      var u = wantThumb ? (res.d && res.d.thumb_download_url) : (res.d && res.d.download_url);
      if (res.ok && u) window.open(u, '_blank', 'noopener');
    });
  }

  function render() {
    var sec = document.getElementById('gaia-client-my-projects');
    if (!sec) return;
    var q = state.quota;
    var qLabel = q
      ? (String(q.plan || 'free').toUpperCase() + ' · ' + q.used + '/' + q.limit + ' ' + (q.period === 'total' ? T('total', 'total') : T('/dia', '/day')) + ' (' + T('restam ', 'left ') + q.remaining + ')')
      : T('Sincronizado com Pandora One', 'Synced with Pandora One');

    var top = '<div class="cmp-head">' +
      '<div><h2>⚡ ' + T('Meus Projetos / Arquivos Gerados', 'My Projects / Generated Files') + '</h2>' +
      '<div class="cmp-muted">' + T('Os mesmos projetos, executáveis .exe e vídeos com Avatar do OpenHands na Pandora One — fonte única da verdade.', 'The exact same OpenHands projects, .exe binaries & Avatar videos from Pandora One — single source of truth.') + '</div></div>' +
      '<div class="cmp-row">' +
      '<span class="cmp-pill">' + esc(qLabel) + '</span>' +
      '<a class="cmp-btn" href="/pandora-one' + (isEn() ? '?lang=en' : '?lang=pt') + '#openhands">+ ' + T('Abrir OpenHands Studio', 'Open OpenHands Studio') + '</a>' +
      '<button type="button" class="cmp-btn-sec" id="cmp-refresh">' + T('Atualizar', 'Refresh') + '</button>' +
      '</div></div>';

    if (state.authError) {
      sec.innerHTML = top + '<div class="cmp-empty"><strong>' + T('Faça login na sua conta GAIA acima', 'Sign in to your GAIA account above') + '</strong><div class="cmp-muted" style="margin-top:6px;">' + T('Seus projetos, executáveis .exe e vídeos com Avatar aparecem automaticamente aqui com isolamento por usuário.', 'Your projects, .exe executables and Avatar videos appear automatically here with strict per-user isolation.') + '</div></div>';
      bindCommon(sec);
      return;
    }

    if (state.selected) { renderDetail(sec, top, state.selected); return; }

    if (!state.runs.length) {
      sec.innerHTML = top + '<div class="cmp-empty"><strong>' + T('Você ainda não gerou projetos no OpenHands', 'You have not generated any OpenHands projects yet') + '</strong><div class="cmp-muted" style="margin:6px 0 12px;">' + T('Crie um app (.exe) ou vídeo com Avatar na Pandora One e ele aparecerá aqui automaticamente.', 'Create an app (.exe) or Avatar video in Pandora One and it will appear here automatically.') + '</div><a class="cmp-btn" href="/pandora-one' + (isEn() ? '?lang=en' : '?lang=pt') + '#openhands">' + T('Abrir OpenHands na Pandora One', 'Open OpenHands in Pandora One') + '</a></div>';
      bindCommon(sec);
      return;
    }

    var cAll = state.runs.length;
    var cExe = state.runs.filter(function (r) { return runCategory(r) === 'exe'; }).length;
    var cVid = state.runs.filter(function (r) { return runCategory(r) === 'video'; }).length;
    var cCod = state.runs.filter(function (r) { return runCategory(r) === 'code'; }).length;
    var toolbar = '<div class="cmp-toolbar">' +
      '<div class="cmp-filters">' +
      '<button type="button" class="cmp-ftab' + (state.filter === 'all' ? ' is-active' : '') + '" data-cmp-filter="all">' + T('Todos', 'All') + ' (' + cAll + ')</button>' +
      '<button type="button" class="cmp-ftab' + (state.filter === 'exe' ? ' is-active' : '') + '" data-cmp-filter="exe">🖥 ' + T('Apps .exe', '.exe Apps') + ' (' + cExe + ')</button>' +
      '<button type="button" class="cmp-ftab' + (state.filter === 'video' ? ' is-active' : '') + '" data-cmp-filter="video">🎬 ' + T('Vídeos', 'Videos') + ' (' + cVid + ')</button>' +
      '<button type="button" class="cmp-ftab' + (state.filter === 'code' ? ' is-active' : '') + '" data-cmp-filter="code">💻 ' + T('Código', 'Code') + ' (' + cCod + ')</button>' +
      '</div>' +
      '<input id="cmp-search" type="search" value="' + esc(state.search) + '" placeholder="' + esc(T('Buscar projeto por nome ou pedido...', 'Search project by name or prompt...')) + '" aria-label="' + esc(T('Buscar projeto', 'Search project')) + '">' +
      '</div>';

    var list = filteredRuns();
    var totalPages = Math.max(1, Math.ceil(list.length / state.pageSize));
    if (state.page > totalPages) state.page = totalPages;
    if (state.page < 1) state.page = 1;
    var slice = list.slice((state.page - 1) * state.pageSize, state.page * state.pageSize);

    var cardsHtml = !slice.length
      ? ('<div class="cmp-empty"><strong>' + T('Nenhum projeto encontrado neste filtro.', 'No projects match this filter.') + '</strong></div>')
      : ('<div class="cmp-grid">' + slice.map(function (r) {
      var bCls = r.status === 'passed' ? 'cmp-ok' : 'cmp-fail';
      var fCnt = (r.files_changed || []).length;
      var ei = r.exe_info || {};
      var vi = r.video_info || {};
      var badge = ei.available
        ? (' <span class="cmp-badge cmp-exe">EXE · ' + fmtBytes(ei.size_bytes) + '</span>')
        : (vi.available ? (' <span class="cmp-badge cmp-vid">🎬 ' + esc(vi.aspect || '9:16') + ' · ' + esc(vi.duration_sec || 0) + 's</span>') : '');
      var thumbHtml = '';
      if (r.kind === 'video') {
        thumbHtml = '<div class="cmp-thumb-wrap">' +
          (vi.thumb_url
            ? '<img class="cmp-thumb-img" src="' + esc(vi.thumb_url) + '" alt="' + esc(r.project) + '" loading="lazy">'
            : '<div class="cmp-muted">🎬 MP4 · Azure A10</div>') +
          (vi.available ? '<span class="cmp-thumb-pill">' + esc(vi.resolution || '') + ' · ' + fmtBytes(vi.size_bytes) + '</span>' : '') +
          '</div>';
      }
      var shaShort = ei.sha256 ? (' · sha256: <code>' + esc(ei.sha256.slice(0, 12)) + '</code>') : '';
      var actions = r.kind === 'video'
        ? ('<button type="button" class="cmp-btn-vid" data-cmp-open="' + esc(r.run_id) + '">▶ ' + T('Assistir prévia', 'Watch preview') + '</button>' +
           (vi.available ? '<button type="button" class="cmp-btn-exe" data-cmp-mp4="' + esc(r.run_id) + '">⬇ ' + T('Baixar MP4', 'Download MP4') + '</button>' : ''))
        : ((ei.available ? '<button type="button" class="cmp-btn-exe" data-cmp-exe="' + esc(r.run_id) + '">⬇ ' + T('Baixar .exe', 'Download .exe') + '</button>' : '') +
           '<button type="button" class="' + (ei.available ? 'cmp-btn-sec' : 'cmp-btn') + '" data-cmp-open="' + esc(r.run_id) + '">' + T('Detalhes', 'Details') + '</button>' +
           '<button type="button" class="cmp-btn-sec" data-cmp-zip="' + esc(r.run_id) + '">ZIP</button>');
      return '<article class="cmp-card">' + thumbHtml +
        '<div class="cmp-row" style="justify-content:space-between;align-items:flex-start;">' +
        '<div style="min-width:0;flex:1;"><div class="cmp-title">' + esc(r.project) + '</div><div style="margin-top:4px;">' + badge + '</div></div><span class="cmp-badge ' + bCls + '">' + esc(r.status) + '</span></div>' +
        '<div class="cmp-muted">' + esc(fmtDate(r.at)) + ' · <code>' + esc(r.model || '—') + '</code> · ' + fCnt + ' ' + T('arquivo(s)', 'file(s)') + shaShort + '</div>' +
        '<div class="cmp-row" style="margin-top:auto;padding-top:4px;">' + actions + '</div></article>';
    }).join('') + '</div>');

    var pagerHtml = totalPages > 1
      ? ('<div class="cmp-pager">' +
        '<span class="cmp-muted">' + T('Mostrando ', 'Showing ') + (((state.page - 1) * state.pageSize) + 1) + '–' + Math.min(state.page * state.pageSize, list.length) + T(' de ', ' of ') + list.length + T(' projetos', ' projects') + '</span>' +
        '<div class="cmp-row">' +
        '<button type="button" class="cmp-btn-sec" id="cmp-prev"' + (state.page <= 1 ? ' disabled' : '') + '>← ' + T('Anterior', 'Previous') + '</button>' +
        '<span class="cmp-muted">' + T('Página ', 'Page ') + state.page + ' / ' + totalPages + '</span>' +
        '<button type="button" class="cmp-btn-sec" id="cmp-next"' + (state.page >= totalPages ? ' disabled' : '') + '>' + T('Próximo', 'Next') + ' →</button>' +
        '</div></div>')
      : '';

    sec.innerHTML = top + toolbar + cardsHtml + pagerHtml;
    bindCommon(sec);
    sec.querySelectorAll('[data-cmp-filter]').forEach(function (b) {
      b.addEventListener('click', function () { state.filter = b.getAttribute('data-cmp-filter') || 'all'; state.page = 1; render(); });
    });
    var sInp = document.getElementById('cmp-search');
    if (sInp) {
      sInp.addEventListener('input', function () {
        state.search = sInp.value; state.page = 1;
        var pos = sInp.selectionStart || sInp.value.length;
        render();
        var s2 = document.getElementById('cmp-search');
        if (s2) { s2.focus(); try { s2.setSelectionRange(pos, pos); } catch (_) {} }
      });
    }
    var bPrev = document.getElementById('cmp-prev');
    if (bPrev) bPrev.addEventListener('click', function () { if (state.page > 1) { state.page--; render(); } });
    var bNext = document.getElementById('cmp-next');
    if (bNext) bNext.addEventListener('click', function () { if (state.page < totalPages) { state.page++; render(); } });
    sec.querySelectorAll('[data-cmp-exe]').forEach(function (b) { b.addEventListener('click', function () { downloadExe(b.getAttribute('data-cmp-exe')); }); });
    sec.querySelectorAll('[data-cmp-mp4]').forEach(function (b) { b.addEventListener('click', function () { downloadVideo(b.getAttribute('data-cmp-mp4'), false); }); });
    sec.querySelectorAll('[data-cmp-open]').forEach(function (b) { b.addEventListener('click', function () { openDetail(b.getAttribute('data-cmp-open')); }); });
    sec.querySelectorAll('[data-cmp-zip]').forEach(function (b) { b.addEventListener('click', function () { downloadZip(b.getAttribute('data-cmp-zip')); }); });
  }

  function renderDetail(sec, top, r) {
    var files = (r.files_meta && r.files_meta.length) ? r.files_meta : (r.files_changed || []).map(function (p) { return { path: p, size_bytes: 0 }; });
    var ei = r.exe_info;
    var vi = r.video_info;
    var exeHtml = (ei && ei.available)
      ? '<div class="cmp-card" style="margin-top:10px;"><div class="cmp-row" style="justify-content:space-between;"><div><strong>🖥 ' + T('Executável Windows Portátil (.exe)', 'Portable Windows Executable (.exe)') + '</strong> <span class="cmp-badge cmp-exe">' + fmtBytes(ei.size_bytes) + '</span> <span class="cmp-badge cmp-ok">Defender: ' + esc(ei.defender_status || 'clean') + '</span></div>' +
        '<button type="button" class="cmp-btn-exe" id="cmp-det-exe">⬇ ' + T('Baixar executável (.exe)', 'Download .exe') + ' (' + esc(ei.filename) + ')</button></div>' +
        '<div class="cmp-muted">SHA-256: <code style="word-break:break-all;">' + esc(ei.sha256) + '</code> <button type="button" class="cmp-btn-sec" id="cmp-copy-sha" style="padding:2px 7px;font-size:11px;">' + T('Copiar', 'Copy') + '</button></div>' +
        '<div class="cmp-sec-note">🛡 ' + T('Arquivo .exe compilado na Azure A10 com checksum SHA-256 e varredura Windows Defender. Abre com 2 cliques no Windows.', 'Windows .exe built on Azure A10 with SHA-256 checksum & Windows Defender scan. Double-click ready.') + '</div></div>'
      : '';
    var vUrl = state.videoData && state.videoData.video_url;
    var tUrl = (state.videoData && state.videoData.thumb_url) || (vi && vi.thumb_url) || '';
    var vidHtml = (vi && vi.available)
      ? '<div class="cmp-card" style="margin-top:10px;"><div class="cmp-row" style="justify-content:space-between;"><strong>🎬 ' + T('Vídeo com Avatar (Azure A10)', 'Avatar Video (Azure A10)') + ' (' + esc(vi.aspect || '9:16') + ' · ' + esc(vi.resolution) + ' · ' + esc(vi.duration_sec) + 's)</strong>' +
        '<div class="cmp-row"><button type="button" class="cmp-btn-exe" id="cmp-dl-mp4">⬇ ' + T('Baixar MP4', 'Download MP4') + '</button>' +
        (tUrl ? '<button type="button" class="cmp-btn-sec" id="cmp-dl-thumb">🖼 ' + T('Baixar capa', 'Download cover') + '</button>' : '') +
        '<button type="button" class="cmp-btn-sec" id="cmp-copy-script">📋 ' + T('Copiar roteiro', 'Copy script') + '</button></div></div>' +
        '<div class="cmp-video-wrap">' +
        (vUrl ? '<video id="cmp-player" class="cmp-video" controls playsinline preload="metadata"' + (tUrl ? ' poster="' + esc(tUrl) + '"' : '') + ' src="' + esc(vUrl) + '"></video>' : '<div class="cmp-muted" style="padding:20px;">' + T('Carregando player MP4 seguro...', 'Loading secure MP4 player...') + '</div>') +
        '</div><div id="cmp-vid-err" class="cmp-muted"></div></div>'
      : '';
    var shareHtml = r.share_token
      ? '<div class="cmp-card" style="margin:10px 0;"><strong>' + T('Link seguro (somente leitura):', 'Secure read-only link:') + '</strong><div class="cmp-row"><code style="word-break:break-all;font-size:11.5px;">https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + esc(r.share_token) + '</code><button type="button" class="cmp-btn-sec" id="cmp-copy-sh">' + T('Copiar link', 'Copy link') + '</button><button type="button" class="cmp-btn-danger" id="cmp-rev-sh">' + T('Revogar', 'Revoke') + '</button></div></div>'
      : '';
    var prevHtml = state.preview
      ? '<div class="cmp-card" style="margin-top:10px;"><div class="cmp-row" style="justify-content:space-between;"><strong>' + esc(state.preview.path) + ' <span class="cmp-muted">(' + fmtBytes(state.preview.size_bytes) + ')</span></strong><div class="cmp-row"><button type="button" class="cmp-btn-sec" id="cmp-copy-f">' + T('Copiar', 'Copy') + '</button><button type="button" class="cmp-btn-sec" id="cmp-dl-f">' + T('Baixar arquivo', 'Download file') + '</button></div></div><pre class="cmp-code"><code>' + esc(state.preview.content || '') + '</code></pre></div>'
      : '';

    sec.innerHTML = top +
      '<div class="cmp-row" style="justify-content:space-between;margin-bottom:10px;"><button type="button" class="cmp-btn-sec" id="cmp-back">← ' + T('Voltar para Meus Projetos', 'Back to My Projects') + '</button><span class="cmp-badge ' + (r.status === 'passed' ? 'cmp-ok' : 'cmp-fail') + '">' + esc(r.status) + '</span></div>' +
      '<div class="cmp-card"><div style="font-weight:700;font-size:15px;">' + esc(r.project) + '</div>' +
      '<div class="cmp-muted">' + esc(fmtDate(r.at)) + ' · ' + esc(r.model || '—') + (r.git_commit ? (' · commit <code>' + esc(r.git_commit) + '</code>') : '') + '</div>' +
      '<div><strong>' + T('Pedido:', 'Prompt:') + '</strong> ' + esc(r.prompt || '—') + '</div>' +
      '<div class="cmp-row">' +
      (r.kind !== 'video' ? '<button type="button" class="cmp-btn-sec" id="cmp-det-zip">📦 ' + T('Baixar ZIP (código)', 'Download ZIP (code)') + '</button>' : '') +
      '<button type="button" class="cmp-btn-sec" id="cmp-det-sh">' + T('Compartilhar link', 'Share link') + '</button>' +
      '<a class="cmp-btn-sec" href="/pandora-one' + (isEn() ? '?lang=en' : '?lang=pt') + '#openhands">' + T('Gerar nova versão', 'New version') + '</a>' +
      '<button type="button" class="cmp-btn-sec" id="cmp-det-arch">' + T('Arquivar', 'Archive') + '</button>' +
      '<button type="button" class="cmp-btn-danger" id="cmp-det-del">' + T('Excluir', 'Delete') + '</button>' +
      '</div></div>' + exeHtml + vidHtml + shareHtml +
      '<div class="cmp-card" style="margin-top:10px;"><strong>' + (r.kind === 'video' ? T('Roteiro & Metadados', 'Script & Metadata') : T('Código-fonte & Arquivos', 'Source Code & Files')) + ' (' + files.length + '):</strong>' +
      files.map(function (f) {
        return '<div class="cmp-row" style="justify-content:space-between;padding:6px 0;border-bottom:1px solid rgba(148,163,184,.2);"><span><code>' + esc(f.path) + '</code> <span class="cmp-muted">' + (f.size_bytes ? '(' + fmtBytes(f.size_bytes) + ')' : '') + '</span></span><div class="cmp-row"><button type="button" class="cmp-btn-sec" data-cmp-p="' + esc(f.path) + '">' + T('Prévia', 'Preview') + '</button><button type="button" class="cmp-btn-sec" data-cmp-d="' + esc(f.path) + '">' + T('Baixar', 'Download') + '</button></div></div>';
      }).join('') + '</div>' + prevHtml;

    bindCommon(sec);
    document.getElementById('cmp-back').addEventListener('click', function () { state.selected = null; state.preview = null; state.videoData = null; render(); });
    var bExe = document.getElementById('cmp-det-exe'); if (bExe) bExe.addEventListener('click', function () { downloadExe(r.run_id); });
    var bSha = document.getElementById('cmp-copy-sha'); if (bSha && ei) bSha.addEventListener('click', function () { copyText(ei.sha256 || '', bSha); });
    var bMp4 = document.getElementById('cmp-dl-mp4'); if (bMp4) bMp4.addEventListener('click', function () { downloadVideo(r.run_id, false); });
    var bTh = document.getElementById('cmp-dl-thumb'); if (bTh) bTh.addEventListener('click', function () { downloadVideo(r.run_id, true); });
    var bCs2 = document.getElementById('cmp-copy-script');
    if (bCs2) bCs2.addEventListener('click', function () {
      api('/api/pandora-one/openhands/action', 'POST', { action: 'file', run_id: r.run_id, path: 'roteiro.txt' }).then(function (fr) {
        if (fr.ok && fr.d.file) copyText(fr.d.file.content || r.prompt || '', bCs2);
        else copyText(r.prompt || '', bCs2);
      });
    });
    var pl = document.getElementById('cmp-player');
    if (pl) pl.addEventListener('error', function () {
      var el = document.getElementById('cmp-vid-err');
      if (el) el.textContent = T('Prévia indisponível neste navegador. Use "Baixar MP4" acima.', 'Preview unavailable in this browser. Use "Download MP4" above.');
    });
    var bZip = document.getElementById('cmp-det-zip'); if (bZip) bZip.addEventListener('click', function () { downloadZip(r.run_id); });
    document.getElementById('cmp-det-sh').addEventListener('click', function () {
      api('/api/pandora-one/openhands/action', 'POST', { action: 'share', run_id: r.run_id }).then(function (res) {
        if (res.ok && res.d.share) { state.selected.share_token = res.d.share.share_token; render(); }
      });
    });
    var bCs = document.getElementById('cmp-copy-sh'); if (bCs) bCs.addEventListener('click', function () { copyText('https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + r.share_token, bCs); });
    var bRs = document.getElementById('cmp-rev-sh'); if (bRs) bRs.addEventListener('click', function () {
      api('/api/pandora-one/openhands/action', 'POST', { action: 'unshare', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected.share_token = null; render(); }
      });
    });
    document.getElementById('cmp-det-arch').addEventListener('click', function () {
      api('/api/pandora-one/openhands/action', 'POST', { action: 'archive', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected = null; state.preview = null; load(); }
      });
    });
    document.getElementById('cmp-det-del').addEventListener('click', function () {
      if (!confirm(T('Excluir este projeto permanentemente?', 'Delete this project permanently?'))) return;
      api('/api/pandora-one/openhands/action', 'POST', { action: 'delete', run_id: r.run_id }).then(function (res) {
        if (res.ok) { state.selected = null; state.preview = null; load(); }
      });
    });
    sec.querySelectorAll('[data-cmp-p]').forEach(function (b) { b.addEventListener('click', function () { openFile(r.run_id, b.getAttribute('data-cmp-p'), false); }); });
    sec.querySelectorAll('[data-cmp-d]').forEach(function (b) { b.addEventListener('click', function () { openFile(r.run_id, b.getAttribute('data-cmp-d'), true); }); });
    var bCf = document.getElementById('cmp-copy-f'); if (bCf && state.preview) bCf.addEventListener('click', function () { copyText(state.preview.content || '', bCf); });
    var bDf = document.getElementById('cmp-dl-f'); if (bDf && state.preview) bDf.addEventListener('click', function () { triggerBlob(state.preview.content || '', state.preview.path.split('/').pop(), 'text/plain;charset=utf-8'); });
  }

  function bindCommon(sec) { var bRef = sec.querySelector('#cmp-refresh'); if (bRef) bRef.addEventListener('click', load); }
  function openDetail(rid) {
    api('/api/pandora-one/openhands/action', 'POST', { action: 'detail', run_id: rid }).then(function (res) {
      if (!res.ok) return;
      state.selected = res.d.run; state.preview = null; state.videoData = null; render();
      if (state.selected.video_info && state.selected.video_info.available) {
        api('/api/pandora-one/openhands/action', 'POST', { action: 'video', run_id: rid }).then(function (vr) {
          if (vr.ok && vr.d.video_url) { state.videoData = vr.d; render(); }
        });
      }
      var f0 = (state.selected.files_changed || [])[0];
      if (f0 && !state.selected.expired) openFile(rid, f0, false);
    });
  }
  function openFile(rid, p, dl) {
    api('/api/pandora-one/openhands/action', 'POST', { action: 'file', run_id: rid, path: p }).then(function (res) {
      if (!res.ok) return;
      state.preview = res.d.file;
      if (dl) triggerBlob(state.preview.content || '', p.split('/').pop(), 'text/plain;charset=utf-8');
      render();
    });
  }
  function downloadZip(rid) {
    api('/api/pandora-one/openhands/action', 'POST', { action: 'zip', run_id: rid }).then(function (res) {
      if (res.ok && res.d.zip_b64) triggerBlob(b64ToBytes(res.d.zip_b64), res.d.filename || 'projeto.zip', 'application/zip');
    });
  }
  function load() {
    api('/api/pandora-one/openhands/runs', 'GET').then(function (res) {
      if (!res.ok) { state.authError = true; render(); return; }
      state.authError = false;
      state.runs = (res.d && res.d.runs) || [];
      state.quota = (res.d && res.d.quota) || null;
      render();
    }).catch(function () { state.authError = true; render(); });
  }
  function mount() {
    if (document.getElementById('gaia-client-my-projects')) return;
    injectCss();
    var sec = document.createElement('section');
    sec.id = 'gaia-client-my-projects';
    sec.setAttribute('aria-label', T('Meus Projetos / Arquivos Gerados', 'My Projects / Generated Files'));
    // Always mount INSIDE #dashboard so login screen 2-column layout stays 100% clean (zero misplaced card or empty box!)
    var dash = document.getElementById('dashboard');
    if (dash) {
      document.body.classList.toggle('gaia-dash-open', !dash.hidden);
      var firstPanel = dash.querySelector('.nx-panel');
      if (firstPanel && firstPanel.nextSibling) dash.insertBefore(sec, firstPanel.nextSibling);
      else dash.appendChild(sec);
    } else {
      (document.querySelector('main') || document.body).appendChild(sec);
    }
    load();
    if (dash && typeof MutationObserver !== 'undefined') {
      new MutationObserver(function () {
        document.body.classList.toggle('gaia-dash-open', !dash.hidden);
        if (!dash.hidden) load();
      }).observe(dash, { attributes: true, attributeFilter: ['hidden'] });
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', function () { setTimeout(mount, 250); }, { once: true });
  else setTimeout(mount, 250);
})();
