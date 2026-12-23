/* GAIA Live Ambient Background for Internal Pages (2026-12-20)
 * - NEVER touches Home 3D (location.pathname === '/')
 * - Lightweight 2D Canvas + CSS fallback, Dark & Light adaptive, prefers-reduced-motion safe
 * - Mobile GPU-reduced, lazy-initialized after first paint, zero interference with clicks/scroll/readability */
(function () {
  'use strict';
  if (window.__GAIA_LIVE_BG_LOADED__) return;
  var p = (location.pathname || '/').replace(/\/+$/, '') || '/';
  if (p === '/') return; // Preserve Home 3D 100% untouched!
  window.__GAIA_LIVE_BG_LOADED__ = true;

  function isLight() {
    var html = document.documentElement;
    return html.getAttribute('data-theme') === 'light' || html.getAttribute('data-gaia-theme') === 'light';
  }

  function injectCss() {
    if (document.getElementById('gaia-live-bg-css')) return;
    var st = document.createElement('style');
    st.id = 'gaia-live-bg-css';
    st.textContent =
      '#gaia-live-bg-wrap{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;' +
      'background:radial-gradient(ellipse 80% 60% at 18% 12%,rgba(56,189,248,.11),transparent 62%),' +
      'radial-gradient(ellipse 70% 55% at 82% 84%,rgba(245,158,11,.09),transparent 60%),' +
      'radial-gradient(ellipse 60% 50% at 55% 40%,rgba(99,102,241,.07),transparent 65%);' +
      'transition:opacity .25s ease;}' +
      'html[data-theme="light"] #gaia-live-bg-wrap,html[data-gaia-theme="light"] #gaia-live-bg-wrap{' +
      'background:radial-gradient(ellipse 80% 60% at 15% 10%,rgba(29,78,216,.07),transparent 62%),' +
      'radial-gradient(ellipse 70% 55% at 86% 85%,rgba(245,158,11,.09),transparent 60%),' +
      'radial-gradient(ellipse 60% 50% at 50% 45%,rgba(14,165,233,.06),transparent 65%);}' +
      '#gaia-live-bg-canvas{display:block;width:100%;height:100%;opacity:.75;}' +
      'html[data-theme="light"] #gaia-live-bg-canvas,html[data-gaia-theme="light"] #gaia-live-bg-canvas{opacity:.65;}' +
      'body > *:not(#gaia-live-bg-wrap):not(script):not(style):not(link):not(.sidebar):not(.sidebar-backdrop){position:relative;z-index:1;}' +
      'header,.topbar,.tx-header,.nx-topbar,.sidebar,.app-shell{z-index:2;}';
    document.head.appendChild(st);
  }

  function start() {
    if (!document.body || document.getElementById('gaia-live-bg-wrap')) return;
    injectCss();
    var wrap = document.createElement('div');
    wrap.id = 'gaia-live-bg-wrap';
    wrap.setAttribute('aria-hidden', 'true');
    document.body.insertBefore(wrap, document.body.firstChild);

    var reduced = false;
    try { reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch (_) {}
    if (reduced) return; // Static elegant gradient fallback for reduced motion

    var canvas = document.createElement('canvas');
    canvas.id = 'gaia-live-bg-canvas';
    wrap.appendChild(canvas);
    var ctx = null;
    try { ctx = canvas.getContext('2d'); } catch (_) {}
    if (!ctx) return; // Safe CSS gradient fallback if canvas unavailable

    var isMob = (window.innerWidth || 1280) < 768;
    var count = isMob ? 16 : 34;
    var nodes = [];
    var w = 0, h = 0, dpr = Math.min(window.devicePixelRatio || 1, isMob ? 1.25 : 1.5);

    function resize() {
      w = window.innerWidth || 1280;
      h = window.innerHeight || 720;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener('resize', resize, { passive: true });

    for (var i = 0; i < count; i++) {
      nodes.push({
        x: Math.random() * w,
        y: Math.random() * h,
        vx: (Math.random() - 0.5) * (isMob ? 0.16 : 0.24),
        vy: (Math.random() - 0.5) * (isMob ? 0.16 : 0.24),
        r: 1.2 + Math.random() * 1.8,
        gold: (i % 4 === 0)
      });
    }

    var lastTs = 0;
    var frameMs = isMob ? 50 : 34; // ~20fps mobile / ~30fps desktop -> ultra low CPU/GPU
    function tick(ts) {
      if (document.hidden) { requestAnimationFrame(tick); return; }
      if (ts - lastTs < frameMs) { requestAnimationFrame(tick); return; }
      lastTs = ts;
      ctx.clearRect(0, 0, w, h);
      var light = isLight();
      var linkDist = isMob ? 105 : 145;
      for (var i = 0; i < nodes.length; i++) {
        var a = nodes[i];
        a.x += a.vx; a.y += a.vy;
        if (a.x < -10) a.x = w + 10;
        if (a.x > w + 10) a.x = -10;
        if (a.y < -10) a.y = h + 10;
        if (a.y > h + 10) a.y = -10;
        ctx.beginPath();
        ctx.arc(a.x, a.y, a.r, 0, Math.PI * 2);
        ctx.fillStyle = a.gold
          ? (light ? 'rgba(217,119,6,0.34)' : 'rgba(245,158,11,0.42)')
          : (light ? 'rgba(29,78,216,0.22)' : 'rgba(56,189,248,0.32)');
        ctx.fill();
        for (var j = i + 1; j < nodes.length; j++) {
          var b = nodes[j];
          var dx = a.x - b.x, dy = a.y - b.y;
          var dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < linkDist) {
            var alpha = (1 - dist / linkDist) * (light ? 0.11 : 0.14);
            ctx.strokeStyle = a.gold
              ? ('rgba(245,158,11,' + alpha.toFixed(3) + ')')
              : (light ? ('rgba(29,78,216,' + alpha.toFixed(3) + ')') : ('rgba(56,189,248,' + alpha.toFixed(3) + ')'));
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }
      requestAnimationFrame(tick);
    }
    requestAnimationFrame(tick);
  }

  function schedule() {
    if (window.requestIdleCallback) window.requestIdleCallback(start, { timeout: 900 });
    else setTimeout(start, 220);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', schedule, { once: true });
  else schedule();
})();
