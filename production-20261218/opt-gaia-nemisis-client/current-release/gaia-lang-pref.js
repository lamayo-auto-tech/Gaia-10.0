/* GAIA-10.0 Canonical i18n & Inline Header Selector (Onda 2 - 2026-12-20) */
(function (global) {
  'use strict';
  if (global.__GAIA_CANONICAL_LOADED__) return;
  global.__GAIA_CANONICAL_LOADED__ = true;

  var ASSET_RE = /\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|webmanifest|json|xml|txt|pdf|zip|mp3|wav)$/i;

  function normalizeLang(v) {
    var s = String(v || '').trim().toLowerCase();
    return s.indexOf('en') === 0 ? 'en' : 'pt';
  }

  function readCookie(name) {
    try {
      var m = document.cookie.match(new RegExp('(?:^|;\s*)' + name + '=([^;]+)'));
      return m ? decodeURIComponent(m[1]) : '';
    } catch (_) { return ''; }
  }

  function detectLang() {
    try {
      var q = new URLSearchParams(global.location.search).get('lang');
      if (q === 'en' || q === 'pt') return q;
    } catch (_) {}
    var ck = readCookie('gaia_lang');
    if (ck === 'en' || ck === 'pt') return ck;
    try {
      var st = global.localStorage.getItem('gaia_lang') || global.localStorage.getItem('gaia-lang-v1') || global.localStorage.getItem('gaia-lang');
      if (st === 'en' || st === 'pt') return st;
    } catch (_) {}
    try {
      var nav = (navigator.language || '').toLowerCase();
      if (nav.indexOf('en') === 0) return 'en';
    } catch (_) {}
    return normalizeLang(document.documentElement.lang);
  }

  function persistLang(lang) {
    var norm = normalizeLang(lang);
    try {
      global.localStorage.setItem('gaia_lang', norm);
      global.localStorage.setItem('gaia-lang', norm);
      global.localStorage.setItem('gaia-lang-v1', norm);
    } catch (_) {}
    try { document.cookie = 'gaia_lang=' + norm + ';path=/;max-age=31536000;SameSite=Lax'; } catch (_) {}
    document.documentElement.lang = norm === 'en' ? 'en' : 'pt-BR';
    return norm;
  }

  function isAssetUrl(href) {
    if (!href) return false;
    try {
      var u = new URL(href, global.location.origin);
      if (u.pathname.indexOf('/api/') === 0) return true;
      return ASSET_RE.test(u.pathname);
    } catch (_) {
      return ASSET_RE.test(href.split('?')[0].split('#')[0]);
    }
  }

  function stripLangFromAsset(href) {
    if (!href) return href;
    try {
      var u = new URL(href, global.location.origin);
      if (!u.searchParams.has('lang')) return href;
      u.searchParams.delete('lang');
      return u.origin === global.location.origin ? (u.pathname + u.search + u.hash) : u.toString();
    } catch (_) { return href; }
  }

  function withLang(href, lang) {
    if (!href || /^(?:#|mailto:|tel:|javascript:)/i.test(href)) return href;
    if (isAssetUrl(href)) return stripLangFromAsset(href);
    try {
      var u = new URL(href, global.location.origin);
      if (u.origin !== global.location.origin && u.hostname !== 'gaia.lamayoai.com') return href;
      u.searchParams.set('lang', normalizeLang(lang));
      return u.origin === global.location.origin ? (u.pathname + u.search + u.hash) : u.toString();
    } catch (_) { return href; }
  }

  var activeLang = persistLang(detectLang());
  global.GAIA_CANONICAL = {
    version: '2026-12-20.2',
    withLang: withLang,
    isAssetUrl: isAssetUrl,
    getLang: function () { return activeLang; },
    setLang: function (next) {
      var l = persistLang(next);
      try {
        var u = new URL(global.location.href);
        u.searchParams.set('lang', l);
        global.location.assign(u.toString());
      } catch (_) {}
    }
  };

  function findHeaderSlot() {
    var selectors = [
      '.topbar-actions',
      '.topbar-right',
      'header .tx-nav',
      'header nav > div:last-child',
      'header nav',
      '.nx-topbar',
      'header'
    ];
    for (var i = 0; i < selectors.length; i++) {
      var el = document.querySelector(selectors[i]);
      if (el && el.offsetParent !== null) return el;
    }
    return null;
  }

  function removeDuplicates() {
    var dups = document.querySelectorAll('#gaia-seletor-unico, .gaia-lang-selector, #gaia-lang-toggle, #gaia-lang-links, #gaia-lang-fix17, #gaia-home-lang-toggle, .gx-lang-group');
    for (var i = 0; i < dups.length; i++) {
      dups[i].remove();
    }
  }

  function buildSelector() {
    var nav = document.createElement('div');
    nav.id = 'gaia-inline-lang';
    nav.className = 'gaia-topbar-lang';
    nav.setAttribute('role', 'navigation');
    nav.setAttribute('aria-label', activeLang === 'en' ? 'Language selector' : 'Seletor de idioma');
    nav.style.cssText = 'display:inline-flex;align-items:center;gap:2px;flex-shrink:0;white-space:nowrap;background:rgba(10,14,24,0.92);color:#f8fafc;border:1px solid rgba(255,255,255,0.24);border-radius:999px;padding:3px 4px;font:700 11px/1 system-ui,-apple-system,sans-serif;pointer-events:auto;box-sizing:border-box;min-height:30px;';

    var ptHref = withLang(global.location.pathname + global.location.search, 'pt');
    var enHref = withLang(global.location.pathname + global.location.search, 'en');
    var mk = function (code, href, active) {
      return '<a href="' + href + '" data-lang="' + code + '"' + (active ? ' aria-current="true"' : '') +
        ' style="display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:22px;padding:0 7px;border-radius:999px;text-decoration:none;font-weight:700;font-size:11px;line-height:1;transition:background .15s,color .15s;' +
        (active ? 'background:#f59e0b;color:#0f172a;' : 'background:transparent;color:#e2e8f0;') +
        '">' + code.toUpperCase() + '</a>';
    };
    nav.innerHTML = mk('pt', ptHref, activeLang === 'pt') + '<span aria-hidden="true" style="opacity:.45;padding:0 1px;">|</span>' + mk('en', enHref, activeLang === 'en');
    nav.querySelectorAll('a[data-lang]').forEach(function (a) {
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        global.GAIA_CANONICAL.setLang(this.getAttribute('data-lang'));
      });
    });
    return nav;
  }

  function mountSelector() {
    if (!document.body) return;
    if (document.getElementById('gaia-inline-lang')) {
      // Ensure no duplicate fixed selectors reappeared
      var fixed = document.querySelectorAll('#gaia-seletor-unico, .gaia-lang-selector');
      for (var k = 0; k < fixed.length; k++) fixed[k].remove();
      return;
    }
    removeDuplicates();
    var nav = buildSelector();
    var slot = findHeaderSlot();
    if (slot) {
      var cs = global.getComputedStyle(slot);
      if (cs.display.indexOf('flex') === -1) {
        slot.style.display = 'flex';
        slot.style.alignItems = 'center';
        slot.style.gap = '0.75rem';
        slot.style.flexWrap = 'wrap';
      }
      var menuBtn = slot.querySelector('#mobile-menu-btn, .hamburger-btn');
      if (menuBtn) slot.insertBefore(nav, menuBtn);
      else slot.appendChild(nav);
      document.body.classList.add('has-inline-lang');
    } else {
      // Fallback only for standalone pages without a header bar
      nav.style.position = 'fixed';
      nav.style.top = '12px';
      nav.style.right = '14px';
      nav.style.zIndex = '9999';
      document.body.appendChild(nav);
    }
  }

  function preservePageLinkLang() {
    var anchors = document.querySelectorAll('a[href]');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      if (a.closest('#gaia-inline-lang')) continue;
      var href = a.getAttribute('href');
      if (!href || isAssetUrl(href)) continue;
      if (/^\/(?:planos|assinaturas|contratar|checkout|tax|cliente|pandora-one|cadastro|login|admin|termos|privacidade|fontes-e-limites|recuperar|confirmar-email)/i.test(href) || href === '/') {
        a.setAttribute('href', withLang(href, activeLang));
      }
    }
  }

  function init() {
    mountSelector();
    preservePageLinkLang();
    // Re-check once after SPA/3D mount for .topbar-actions
    setTimeout(function () {
      var existing = document.getElementById('gaia-inline-lang');
      var slot = findHeaderSlot();
      if (slot && (!existing || existing.style.position === 'fixed')) {
        if (existing) existing.remove();
        mountSelector();
      }
    }, 600);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window);
