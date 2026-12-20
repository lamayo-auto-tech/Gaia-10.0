/* Pandora One — OpenHands Dev Agent & "Meus Projetos / Arquivos Gerados" (Frente 1 - 2026-12-20)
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
      '#oh-panel{position:fixed;right:16px;bottom:80px;width:min(680px,calc(100vw - 24px));max-height:82vh;display:flex;flex-direction:column;overflow:hidden;z-index:9990;' +
      'background:#0f172a;color:#f1f5f9;border:1px solid rgba(56,189,248,.48);border-radius:16px;' +
      'box-shadow:0 20px 56px rgba(0,0,0,.55);font:13px/1.45 system-ui,-apple-system,sans-serif;}' +
      'html[data-theme="light"] #oh-panel,html[data-gaia-theme="light"] #oh-panel{background:#ffffff;color:#0f172a;border-color:#94a3b8;box-shadow:0 18px 48px rgba(15,23,42,.18);}' +
      '#oh-panel[hidden]{display:none!important;}' +
      '@media(max-width:640px){#oh-panel{right:8px;left:8px;bottom:68px;width:auto;max-height:84vh;border-radius:12px;}}' +
      '.oh-head{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:12px 16px;border-bottom:1px solid rgba(148,163,184,.25);flex-shrink:0;}' +
      '.oh-head h3{margin:0;font-size:14.5px;font-weight:700;display:flex;align-items:center;gap:8px;color:inherit;}' +
      '.oh-quota-pill{font-size:11px;padding:3px 9px;border-radius:999px;background:rgba(245,158,11,.18);color:#fbbf24;border:1px solid rgba(245,158,11,.45);white-space:nowrap;}' +
      'html[data-theme="light"] .oh-quota-pill,html[data-gaia-theme="light"] .oh-quota-pill{background:#fef3c7;color:#92400e;border-color:#f59e0b;}' +
      '.oh-tabs{display:flex;gap:6px;padding:8px 16px 0;border-bottom:1px solid rgba(148,163,184,.2);flex-shrink:0;flex-wrap:wrap;}' +
      '.oh-tab{background:transparent;color:inherit;border:0;border-bottom:2px solid transparent;padding:7px 12px;cursor:pointer;font:600 12.5px system-ui;opacity:.75;}' +
      '.oh-tab.is-active{border-bottom-color:#f59e0b;opacity:1;color:#fbbf24;}' +
      'html[data-theme="light"] .oh-tab.is-active,html[data-gaia-theme="light"] .oh-tab.is-active{color:#b45309;border-bottom-color:#d97706;}' +
      '.oh-body{padding:14px 16px;overflow-y:auto;flex:1 1 auto;}' +
      '#oh-panel textarea,#oh-panel input{width:100%;box-sizing:border-box;border-radius:8px;padding:8px 10px;border:1px solid rgba(148,163,184,.4);background:#1e293b;color:#f8fafc;margin-bottom:8px;font:12.5px system-ui;}' +
      'html[data-theme="light"] #oh-panel textarea,html[data-gaia-theme="light"] #oh-panel textarea,html[data-theme="light"] #oh-panel input,html[data-gaia-theme="light"] #oh-panel input{background:#f8fafc;color:#0f172a;border-color:#cbd5e1;}' +
      '.oh-btn{background:#f59e0b;color:#0b1120!important;border:0;border-radius:8px;padding:7px 13px;cursor:pointer;font-weight:700;font-size:12.5px;}' +
      '.oh-btn:disabled{opacity:.55;cursor:not-allowed;}' +
      '.oh-btn-sec{background:transparent;color:inherit;border:1px solid rgba(148,163,184,.45);border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px;font-weight:600;}' +
      '.oh-btn-danger{background:transparent;color:#f87171;border:1px solid rgba(248,113,113,.45);border-radius:8px;padding:6px 10px;cursor:pointer;font-size:12px;font-weight:600;}' +
      'html[data-theme="light"] .oh-btn-danger,html[data-gaia-theme="light"] .oh-btn-danger{color:#b91c1c;border-color:#dc2626;}' +
      '.oh-card{border:1px solid rgba(148,163,184,.28);border-radius:10px;padding:10px 12px;margin-bottom:8px;background:rgba(30,41,59,.55);}' +
      'html[data-theme="light"] .oh-card,html[data-gaia-theme="light"] .oh-card{background:#f8fafc;border-color:#cbd5e1;}' +
      '.oh-badge{display:inline-block;padding:2px 7px;border-radius:999px;font-size:11px;font-weight:700;text-transform:uppercase;}' +
      '.oh-b-ok{background:rgba(34,197,94,.2);color:#4ade80;border:1px solid rgba(34,197,94,.4);}' +
      '.oh-b-fail{background:rgba(239,68,68,.2);color:#f87171;border:1px solid rgba(239,68,68,.4);}' +
      'html[data-theme="light"] .oh-b-ok,html[data-gaia-theme="light"] .oh-b-ok{background:#dcfce7;color:#166534;border-color:#86efac;}' +
      'html[data-theme="light"] .oh-b-fail,html[data-gaia-theme="light"] .oh-b-fail{background:#fee2e2;color:#991b1b;border-color:#fca5a5;}' +
      '.oh-code{background:#020617;color:#e2e8f0;border:1px solid rgba(148,163,184,.3);border-radius:8px;padding:10px;overflow:auto;max-height:260px;font:12px/1.45 ui-monospace,SFMono-Regular,Consolas,monospace;white-space:pre;margin:8px 0;}' +
      'html[data-theme="light"] .oh-code,html[data-gaia-theme="light"] .oh-code{background:#f1f5f9;color:#0f172a;border-color:#cbd5e1;}' +
      '.oh-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center;}' +
      '.oh-muted{font-size:11.5px;opacity:.78;}' +
      '.oh-empty{text-align:center;padding:22px 12px;border:1px dashed rgba(148,163,184,.38);border-radius:10px;opacity:.85;}' +
      '#oh-status{margin-top:8px;font-size:12px;white-space:pre-wrap;}';
    document.head.appendChild(st);
  }

  var state = { tab: 'projects', runs: [], quota: null, selected: null, previewFile: null, includeArchived: false };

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
    if (!pill) return;
    var q = state.quota;
    if (!q) { pill.textContent = T('Cota por plano', 'Plan quota'); return; }
    var per = q.period === 'total' ? T('total', 'total') : T('/dia', '/day');
    pill.textContent = String(q.plan || 'free').toUpperCase() + ' · ' + q.used + '/' + q.limit + ' ' + per + ' (' + T('restam ', 'left ') + q.remaining + ')';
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

    var hdr = '<div class="oh-row" style="justify-content:space-between;margin-bottom:10px;">' +
      '<strong style="font-size:13px;">' + T('Meus Projetos / Arquivos Gerados', 'My Projects / Generated Files') + '</strong>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn-sec" id="oh-toggle-arch">' + (state.includeArchived ? T('Ocultar arquivados', 'Hide archived') : T('Ver arquivados', 'Show archived')) + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-list-refresh">' + T('Atualizar', 'Refresh') + '</button>' +
      '</div></div>';

    if (!state.runs.length) {
      box.innerHTML = hdr +
        '<div class="oh-empty">' +
        '<div style="font-weight:700;margin-bottom:4px;">' + T('Nenhum projeto gerado ainda', 'No projects generated yet') + '</div>' +
        '<div class="oh-muted" style="margin-bottom:10px;">' + T('Crie sua primeira tarefa na aba "Nova Tarefa" para gerar arquivos, testar e baixar aqui.', 'Create your first task in "New Task" to generate, test, and download files here.') + '</div>' +
        '<button type="button" class="oh-btn" id="oh-empty-new">' + T('Criar primeira tarefa', 'Create first task') + '</button>' +
        '</div>';
      var bNew = document.getElementById('oh-empty-new');
      if (bNew) bNew.addEventListener('click', function () { setTab('run'); });
    } else {
      box.innerHTML = hdr + state.runs.map(function (r) {
        var bCls = r.status === 'passed' ? 'oh-b-ok' : 'oh-b-fail';
        var fCnt = (r.files_changed || []).length;
        var qTxt = r.quota_after ? (r.quota_after.used + '/' + r.quota_after.limit + ' · ' + T('restam ', 'left ') + r.quota_after.remaining) : '—';
        return '<div class="oh-card">' +
          '<div class="oh-row" style="justify-content:space-between;">' +
          '<div><strong>' + esc(r.project || 'projeto') + '</strong> <span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span>' +
          (r.archived ? ' <span class="oh-muted">[' + T('arquivado', 'archived') + ']</span>' : '') +
          (r.expired ? ' <span class="oh-muted">[' + T('expirado', 'expired') + ']</span>' : '') + '</div>' +
          '<span class="oh-muted">' + esc(fmtDate(r.at)) + '</span>' +
          '</div>' +
          '<div class="oh-muted" style="margin:4px 0 6px;">' +
          T('Modelo', 'Model') + ': <code>' + esc(r.model || '—') + '</code> · ' +
          esc(r.tokens || 0) + ' tok · ' + T('Cota', 'Quota') + ': ' + esc(qTxt) + ' · ' +
          'commit <code>' + esc(r.git_commit || '—') + '</code> · ' + fCnt + ' ' + T('arquivo(s)', 'file(s)') +
          '</div>' +
          '<div class="oh-row">' +
          '<button type="button" class="oh-btn" data-oh-open="' + esc(r.run_id) + '">' + T('Abrir arquivos', 'Open files') + '</button>' +
          '<button type="button" class="oh-btn-sec" data-oh-zip="' + esc(r.run_id) + '">' + T('Baixar ZIP', 'Download ZIP') + '</button>' +
          '<button type="button" class="oh-btn-sec" data-oh-rerun="' + esc(r.run_id) + '">' + T('Nova versão', 'Re-run') + '</button>' +
          '</div></div>';
      }).join('');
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
      ? '<div class="oh-card" style="margin-top:8px;"><strong>' + T('Link seguro (somente leitura):', 'Secure read-only link:') + '</strong><div class="oh-row" style="margin-top:4px;">' +
        '<code style="word-break:break-all;font-size:11px;">https://gaia.lamayoai.com/api/pandora-one/openhands/share?token=' + esc(r.share_token) + '</code>' +
        '<button type="button" class="oh-btn-sec" id="oh-copy-share">' + T('Copiar link', 'Copy link') + '</button>' +
        '<button type="button" class="oh-btn-danger" id="oh-unshare-btn">' + T('Revogar', 'Revoke') + '</button>' +
        '</div></div>'
      : '';

    var previewHtml = '';
    if (state.previewFile) {
      previewHtml = '<div class="oh-card" style="margin-top:10px;">' +
        '<div class="oh-row" style="justify-content:space-between;">' +
        '<strong>' + esc(state.previewFile.path) + ' <span class="oh-muted">(' + fmtBytes(state.previewFile.size_bytes) + ')</span></strong>' +
        '<div class="oh-row">' +
        '<button type="button" class="oh-btn-sec" id="oh-copy-file">' + T('Copiar código', 'Copy code') + '</button>' +
        '<button type="button" class="oh-btn" id="oh-dl-file">' + T('Baixar arquivo', 'Download file') + '</button>' +
        '</div></div>' +
        '<pre class="oh-code"><code>' + esc(state.previewFile.content || '') + '</code></pre>' +
        '</div>';
    }

    var logsTxt = ((r.test_stdout || '') + (r.test_stderr ? '\n' + r.test_stderr : '')).trim();
    var filesHtml = r.expired
      ? '<div class="oh-empty">' + T('Arquivos expirados conforme retenção do plano.', 'Files expired per plan retention policy.') + '</div>'
      : (files.length
        ? files.map(function (f) {
            return '<div class="oh-row" style="justify-content:space-between;padding:5px 0;border-bottom:1px solid rgba(148,163,184,.18);">' +
              '<span><code>' + esc(f.path) + '</code> <span class="oh-muted">' + (f.size_bytes ? '(' + fmtBytes(f.size_bytes) + ')' : '') + '</span></span>' +
              '<div class="oh-row">' +
              '<button type="button" class="oh-btn-sec" data-oh-prev="' + esc(f.path) + '">' + T('Prévia', 'Preview') + '</button>' +
              '<button type="button" class="oh-btn-sec" data-oh-dl="' + esc(f.path) + '">' + T('Baixar', 'Download') + '</button>' +
              '</div></div>';
          }).join('')
        : '<div class="oh-muted">' + T('Nenhum arquivo gerado nesta execução.', 'No files generated in this run.') + '</div>');

    box.innerHTML =
      '<div class="oh-row" style="justify-content:space-between;margin-bottom:10px;">' +
      '<button type="button" class="oh-btn-sec" id="oh-back-list">← ' + T('Voltar para Meus Projetos', 'Back to My Projects') + '</button>' +
      '<span class="oh-badge ' + bCls + '">' + esc(r.status || '?') + '</span>' +
      '</div>' +
      '<div class="oh-card">' +
      '<div style="font-weight:700;font-size:14px;">' + esc(r.project) + '</div>' +
      '<div class="oh-muted" style="margin:3px 0 8px;">' + esc(fmtDate(r.at)) + ' · ' + esc(r.model || '—') + ' · ' + esc(r.tokens || 0) + ' tok · commit <code>' + esc(r.git_commit || '—') + '</code></div>' +
      '<div style="margin-bottom:8px;"><strong>' + T('Tarefa:', 'Task:') + '</strong> ' + esc(r.prompt || '—') + '</div>' +
      (r.plan_summary ? '<div class="oh-muted" style="margin-bottom:8px;"><strong>' + T('Plano:', 'Plan:') + '</strong> ' + esc(r.plan_summary) + '</div>' : '') +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-det-zip">' + T('Baixar ZIP', 'Download ZIP') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-share">' + T('Compartilhar link', 'Share link') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-rerun">' + T('Rodar novamente', 'Re-run / New version') + '</button>' +
      '<button type="button" class="oh-btn-sec" id="oh-det-arch">' + (r.archived ? T('Desarquivar', 'Unarchive') : T('Arquivar', 'Archive')) + '</button>' +
      '<button type="button" class="oh-btn-danger" id="oh-det-del">' + T('Excluir', 'Delete') + '</button>' +
      '</div></div>' +
      shareHtml +
      '<div class="oh-card"><strong>' + T('Arquivos gerados', 'Generated files') + ' (' + files.length + '):</strong><div style="margin-top:6px;">' + filesHtml + '</div></div>' +
      previewHtml +
      (logsTxt ? '<div class="oh-card"><strong>' + T('Logs de teste (exit ', 'Test logs (exit ') + esc(r.test_exit_code) + '):</strong><pre class="oh-code" style="max-height:140px;">' + esc(logsTxt) + '</pre></div>' : '') +
      '<div id="oh-det-msg" class="oh-muted" style="margin-top:6px;"></div>';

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
    var url = '/api/pandora-one/openhands/runs' + (state.includeArchived ? '' : '');
    apiCall(url, 'GET').then(function (res) {
      if (!res.ok) {
        if (box) box.innerHTML = '<div class="oh-empty">' + T('Entre na sua conta GAIA para ver e baixar seus projetos do OpenHands.', 'Sign in to your GAIA account to view and download your OpenHands projects.') + '</div>';
        return;
      }
      state.runs = (res.d && res.d.runs) || [];
      state.quota = (res.d && res.d.quota) || state.quota;
      updateQuotaPill();
      renderProjectList();
    }).catch(function () {
      if (box) box.innerHTML = '<div class="oh-empty">' + T('Serviço temporariamente indisponível.', 'Service temporarily unavailable.') + '</div>';
    });
  }

  function buildUI() {
    if (document.getElementById('oh-toggle-btn')) return;
    injectStyle();
    var bar = document.querySelector('.composer-bottom') || document.body;
    var btn = document.createElement('button');
    btn.id = 'oh-toggle-btn';
    btn.type = 'button';
    btn.className = 'tool-button';
    btn.title = T('OpenHands · Meus Projetos e Arquivos Gerados (cota por plano)', 'OpenHands · My Projects & Generated Files (plan quota)');
    btn.textContent = T('⚡ OpenHands · Projetos', '⚡ OpenHands · Projects');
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
      '<div class="oh-head">' +
      '<h3><span>⚡ OpenHands</span><span class="oh-quota-pill" id="oh-quota-pill">' + T('Cota por plano', 'Plan quota') + '</span></h3>' +
      '<button type="button" class="oh-btn-sec" id="oh-close-btn" aria-label="' + T('Fechar', 'Close') + '">✕</button>' +
      '</div>' +
      '<div class="oh-tabs" role="tablist">' +
      '<button type="button" class="oh-tab is-active" id="oh-tab-projects" role="tab">' + T('Meus Projetos / Arquivos', 'My Projects / Files') + ' (<span id="oh-proj-count">0</span>)</button>' +
      '<button type="button" class="oh-tab" id="oh-tab-run" role="tab">' + T('+ Nova Tarefa', '+ New Task') + '</button>' +
      '</div>' +
      '<div class="oh-body">' +
      '<div id="oh-view-projects"><div id="oh-proj-content"></div></div>' +
      '<div id="oh-view-run" hidden>' +
      '<div class="oh-muted" style="margin-bottom:8px;">' + T('Gere código, testes e arquivos em workspace isolado por usuário. Depois abra, copie ou baixe em ZIP na aba Meus Projetos.', 'Generate code, tests and files in an isolated per-user workspace. Preview, copy or download as ZIP in My Projects.') + '</div>' +
      '<input id="oh-proj" type="text" maxlength="48" placeholder="' + T('Nome do projeto (ex: calculadora)', 'Project name (e.g. calculator)') + '" value="calculadora">' +
      '<textarea id="oh-prompt" rows="4" maxlength="2000" placeholder="' + T('Descreva os arquivos e testes unittest que o OpenHands deve criar...', 'Describe the files and unittest tests OpenHands should build...') + '"></textarea>' +
      '<div class="oh-row">' +
      '<button type="button" class="oh-btn" id="oh-run-btn">' + T('Executar Tarefa', 'Run Task') + '</button>' +
      '</div>' +
      '<div id="oh-status"></div>' +
      '</div></div>';
    document.body.appendChild(panel);

    btn.addEventListener('click', function () {
      panel.hidden = !panel.hidden;
      if (!panel.hidden) { state.selected = null; state.previewFile = null; loadRuns(); }
    });
    document.getElementById('oh-close-btn').addEventListener('click', function () { panel.hidden = true; });
    document.getElementById('oh-tab-projects').addEventListener('click', function () { state.selected = null; state.previewFile = null; setTab('projects'); });
    document.getElementById('oh-tab-run').addEventListener('click', function () { setTab('run'); });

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
      'html, body { overflow-x: hidden !important; max-width: 100vw !important; }' +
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
