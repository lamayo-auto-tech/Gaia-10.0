/* GAIA-10.0 Canonical i18n, Price/Provider Single Source & Selector (Single-pass DOM init) */
(function (global) {
  'use strict';
  if (global.__GAIA_CANONICAL_LOADED__) return;
  global.__GAIA_CANONICAL_LOADED__ = true;

  var ASSET_RE = /\.(?:css|js|mjs|map|png|jpe?g|webp|gif|svg|ico|woff2?|ttf|eot|webmanifest|json|xml|txt|pdf|zip|mp3|wav)$/i;

  function normalizeLang(v) {
    var s = String(v || '').trim().toLowerCase();
    return s.indexOf('en') === 0 ? 'en' : 'pt';
  }

  function detectLang() {
    try {
      var q = new URLSearchParams(global.location.search).get('lang');
      if (q === 'en' || q === 'pt') return q;
    } catch (_) {}
    try {
      var st = global.localStorage.getItem('gaia_lang');
      if (st === 'en' || st === 'pt') return st;
    } catch (_) {}
    return normalizeLang(document.documentElement.lang);
  }

  function persistLang(lang) {
    var norm = normalizeLang(lang);
    try { global.localStorage.setItem('gaia_lang', norm); } catch (_) {}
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
    } catch (_) {
      return href;
    }
  }

  function withLang(href, lang) {
    if (!href || /^(?:#|mailto:|tel:|javascript:)/i.test(href)) return href;
    if (isAssetUrl(href)) return stripLangFromAsset(href);
    try {
      var u = new URL(href, global.location.origin);
      if (u.origin !== global.location.origin && u.hostname !== 'gaia.lamayoai.com') return href;
      u.searchParams.set('lang', normalizeLang(lang));
      return u.origin === global.location.origin ? (u.pathname + u.search + u.hash) : u.toString();
    } catch (_) {
      return href;
    }
  }

  var CANONICAL = {
    version: '2026-12-18.1',
    providers: {
      pt: { currency: 'BRL', symbol: 'R$', provider: 'mercadopago', label: 'Mercado Pago' },
      en: { currency: 'USD', symbol: 'US$', provider: 'stripe', label: 'Stripe' }
    },
    nemesis: {
      free:    { brl: 0.00,   usd: 0.00,  quota_pt: '10 chamadas no total', quota_en: '10 total calls' },
      starter: { brl: 39.90,  usd: 9.90,  quota_pt: '50 chamadas/dia',      quota_en: '50 calls/day',  stripe: 'https://buy.stripe.com/fZu7sN4Oa8iNbNN22EgnK0N' },
      pro:     { brl: 79.90,  usd: 29.90, quota_pt: '150 chamadas/dia',     quota_en: '150 calls/day', stripe: 'https://buy.stripe.com/9B6dRb3K66aF0555eQgnK0O' },
      studio:  { brl: 149.90, usd: 79.90, quota_pt: '400 chamadas/dia',     quota_en: '400 calls/day', stripe: 'https://buy.stripe.com/00w9AV4OaeHb199cHignK0P' }
    },
    tax: {
      'tax-individual':  { brl: 49.90,  usd: 9.90,   quota_pt: '300 chamadas/dia', quota_en: '300 calls/day', stripe: 'https://buy.stripe.com/bJe6oJa8u8iN6ttePqgnK0U' },
      'tax-contador':    { brl: 99.90,  usd: 19.90,  quota_pt: '300 chamadas/dia', quota_en: '300 calls/day', stripe: 'https://buy.stripe.com/28EcN7bcy9mR6tt22EgnK0V' },
      'tax-advocacia':   { brl: 149.90, usd: 29.90,  quota_pt: '300 chamadas/dia', quota_en: '300 calls/day', stripe: 'https://buy.stripe.com/3cI5kF94qbuZ3hh6iUgnK0W' },
      'tax-escritorio':  { brl: 299.90, usd: 59.90,  quota_pt: '300 chamadas/dia', quota_en: '300 calls/day', stripe: 'https://buy.stripe.com/dRm7sN6Wi56B8BB36IgnK0X' },
      'tax-empresarial': { brl: 599.90, usd: 119.90, quota_pt: '300 chamadas/dia', quota_en: '300 calls/day', stripe: 'https://buy.stripe.com/dRm7sNbcy7eJcRRbDegnK0Y' }
    },
    withLang: withLang,
    isAssetUrl: isAssetUrl,
    stripLangFromAsset: stripLangFromAsset,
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

  var activeLang = persistLang(detectLang());
  global.GAIA_CANONICAL = CANONICAL;

  function renderSingleSelector() {
    if (!document.body) return;
    // Remove legacy duplicate selectors if any exist in static templates
    var legacy = document.querySelectorAll('#gaia-lang-toggle, #gaia-lang-links, #gaia-lang-fix17, #gaia-home-lang-toggle');
    for (var i = 0; i < legacy.length; i++) {
      if (legacy[i].id !== 'gaia-seletor-unico') legacy[i].remove();
    }

    var el = document.getElementById('gaia-seletor-unico');
    if (!el) {
      el = document.createElement('nav');
      el.id = 'gaia-seletor-unico';
      document.body.appendChild(el);
    }
    el.setAttribute('aria-label', activeLang === 'en' ? 'Language selector' : 'Seletor de idioma');
    el.style.cssText =
      'position:fixed;top:12px;right:12px;z-index:2147483000;display:inline-flex;align-items:center;gap:2px;' +
      'background:rgba(10,14,24,0.96);color:#f8fafc;border:1px solid rgba(255,255,255,0.38);' +
      'border-radius:999px;padding:2px 4px;font:600 11px/1 system-ui,-apple-system,sans-serif;' +
      'white-space:nowrap;min-width:76px;min-height:30px;box-sizing:border-box;justify-content:center;';

    var ptHref = withLang(global.location.pathname + global.location.search, 'pt');
    var enHref = withLang(global.location.pathname + global.location.search, 'en');
    var ptActive = activeLang === 'pt';
    var enActive = activeLang === 'en';

    el.innerHTML =
      '<a href="' + ptHref + '" data-lang="pt"' + (ptActive ? ' aria-current="true"' : '') +
      ' style="display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:26px;padding:0 4px;border-radius:999px;text-decoration:none;' +
      (ptActive ? 'background:#ffffff;color:#0f172a;font-weight:800;' : 'background:transparent;color:#f8fafc;') +
      '">PT</a><span aria-hidden="true" style="opacity:.5">|</span>' +
      '<a href="' + enHref + '" data-lang="en"' + (enActive ? ' aria-current="true"' : '') +
      ' style="display:inline-flex;align-items:center;justify-content:center;min-width:28px;min-height:26px;padding:0 4px;border-radius:999px;text-decoration:none;' +
      (enActive ? 'background:#ffffff;color:#0f172a;font-weight:800;' : 'background:transparent;color:#f8fafc;') +
      '">EN</a>';

    var links = el.querySelectorAll('a[data-lang]');
    for (var j = 0; j < links.length; j++) {
      links[j].addEventListener('click', function (ev) {
        ev.preventDefault();
        CANONICAL.setLang(this.getAttribute('data-lang'));
      });
    }
  }

  function preservePageLinkLang() {
    var anchors = document.querySelectorAll('a[href]');
    for (var i = 0; i < anchors.length; i++) {
      var a = anchors[i];
      if (a.closest('#gaia-seletor-unico')) continue;
      var href = a.getAttribute('href');
      if (!href || isAssetUrl(href)) continue;
      if (/^\/(?:planos|assinaturas|contratar|checkout|tax|cliente|pandora-one|cadastro|login|admin|termos|privacidade|fontes-e-limites|recuperar|confirmar-email)/i.test(href) || href === '/') {
        a.setAttribute('href', withLang(href, activeLang));
      }
    }
  }

  // Home 3D EN translation: isolated to the public root, never rewrites prices/providers.
  var HOME_EN_PAIRS = [
    ["GAIA · NEMISIS & TAX", "GAIA · NEMISIS & TAX"],
    ["Planos Studio", "Studio Plans"],
    ["Criar Conta", "Create Account"],
    ["Baixar App", "Download App"],
    ["Som ativo", "Sound on"],
    ["01 · ECOSSISTEMA AUTÔNOMO EM ESCALA REAL", "01 · AUTONOMOUS ECOSYSTEM AT REAL SCALE"],
    ["Inteligência corporativa moldada em", "Corporate intelligence shaped by"],
    ["precisão e execução.", "precision and execution."],
    ["GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.", "GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates Brazil's Tax Reform with official RFB engines in real time, and Pandora One unifies creation, code, and operations."],
    ["13 Agentes Operacionais", "13 Operational Agents"],
    ["3 Motores Fiscais (Regular · Simples · DANFSe)", "3 Tax Engines (Regular · Simples · DANFSe)"],
    ["Pandora One Developer & Antigravity", "Pandora One Developer & Antigravity"],
    ["Testar Pandora One (10 chamadas grátis)", "Try Pandora One (10 free calls)"],
    ["Explorar Assinaturas", "Explore Plans"],
    ["02 · TECNOLOGIA & ENGENHARIA FISCAL", "02 · TAX TECHNOLOGY & ENGINEERING"],
    ["Motores CBS, IBS e IS auditáveis em loopback isolado.", "Auditable CBS, IBS, and IS engines in an isolated loopback environment."],
    ["Simule o Regime Regular 1.7.3, o Simples Nacional 1.0.2 e gere PDFs oficiais DANFSe 1.0.0 em milissegundos, com validação XXE, dossiês SHA-256 e base local sincronizada à Receita Federal (Licença MIT).", "Simulate Regular Regime 1.7.3 and Simples Nacional 1.0.2, and generate official DANFSe 1.0.0 PDFs in milliseconds, with XXE validation, SHA-256 audit dossiers, and a local database synchronized with Brazil's Federal Revenue Service (MIT License)."],
    ["XML NF-e 55 em lote", "Batch NF-e 55 XML"],
    ["DANFSe 1.0.0 Go PDF", "DANFSe 1.0.0 Go PDF"],
    ["Studio & TAX 300 req/dia Dev + Antigravity", "Studio & TAX 300 req/day Dev + Antigravity"],
    ["Assinar GAIA TAX", "Subscribe to GAIA TAX"],
    ["Abrir Workspace Tributário", "Open Tax Workspace"],
    ["03 · EXPERIÊNCIA INTERATIVA & COLABORAÇÃO", "03 · INTERACTIVE EXPERIENCE & COLLABORATION"],
    ["WebGL, OffscreenCanvas e presença em tempo real no navegador.", "WebGL, OffscreenCanvas, and real-time presence in your browser."],
    ["Desbloqueie Developer Core e Antigravity para seus projetos: visitantes começam com 10 chamadas gratuitas e assinantes Studio ou GAIA TAX evoluem para fluxos robustos, maior contexto e 300 execuções diárias.", "Unlock Developer Core and Antigravity for your projects: visitors start with 10 free calls, while Studio and GAIA TAX subscribers get robust workflows, larger context, and 300 daily executions."],
    ["Worker OffscreenCanvas P2P", "OffscreenCanvas P2P Worker"],
    ["Presença Sincronia instantânea", "Presence · Instant synchronization"],
    ["Isolamento zero impacto na infra", "Isolation · Zero infrastructure impact"],
    ["Criar Conta e Testar Agora", "Create an Account and Try It Now"],
    ["Área do Cliente", "Customer Area"],
    ["04 · CONTATO & ATIVAÇÃO IMEDIATA", "04 · CONTACT & INSTANT ACTIVATION"],
    ["Pronto para operar do rascunho à entrega assinada.", "Ready to go from first draft to signed delivery."],
    ["Assinatura sem fidelidade, ativação imediata pós-pagamento e suporte conversacional natural 24/7 em português, com total transparência sob a LGPD, Marco Civil da Internet e Código de Defesa do Consumidor.", "No long-term commitment, instant activation after payment, and natural 24/7 conversational support in Portuguese, with full transparency under Brazil's LGPD, Internet Civil Framework, and Consumer Protection Code."],
    ["Contratar Plano Agora", "Choose a Plan Now"],
    ["Comparar Benefícios", "Compare Benefits"],
    ["Conformidade Legal Brasil:", "Brazilian Legal Compliance:"],
    ["Termos de Uso", "Terms of Use"],
    ["Política de Privacidade (LGPD)", "Privacy Policy (LGPD)"],
    ["Explorar livremente", "Explore freely"],
    ["ABRINDO CAIXA DE PANDORA", "OPENING PANDORA'S BOX"],
    ["Pular introdução →", "Skip intro →"],
    ["Pular introdução", "Skip intro"],
    ["Área", "Area"],
    ["chamadas gratuitas", "free calls"],
    ["Explorar", "Explore"],
    ["CONTATO & ATIVAÇÃO IMEDIATA", "CONTACT & INSTANT ACTIVATION"],
    ["EXPERIÊNCIA INTERATIVA & COLABORAÇÃO", "INTERACTIVE EXPERIENCE & COLLABORATION"],
    ["TECNOLOGIA & ENGENHARIA FISCAL", "TAX TECHNOLOGY & ENGINEERING"],
    ["ECOSSISTEMA AUTÔNOMO EM ESCALA REAL", "AUTONOMOUS ECOSYSTEM AT REAL SCALE"],
  ];

  function translateHomeText(root) {
    if (activeLang !== 'en' || !root) return;
    var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    var node;
    while ((node = walker.nextNode())) {
      var value = node.nodeValue;
      if (!value || !value.trim()) continue;
      var translated = value;
      for (var i = 0; i < HOME_EN_PAIRS.length; i++) {
        translated = translated.split(HOME_EN_PAIRS[i][0]).join(HOME_EN_PAIRS[i][1]);
      }
      if (translated !== value) node.nodeValue = translated;
    }
    var title = document.querySelector('title');
    if (title) {
      var t = title.textContent;
      for (var j = 0; j < HOME_EN_PAIRS.length; j++) {
        t = t.split(HOME_EN_PAIRS[j][0]).join(HOME_EN_PAIRS[j][1]);
      }
      title.textContent = t;
    }
    var description = document.querySelector('meta[name="description"]');
    if (description) {
      var d = description.getAttribute('content') || '';
      for (var k = 0; k < HOME_EN_PAIRS.length; k++) {
        d = d.split(HOME_EN_PAIRS[k][0]).join(HOME_EN_PAIRS[k][1]);
      }
      if (d) description.setAttribute('content', d);
    }
  }

  function initHomeI18n() {
    if (activeLang !== 'en') return;
    var path = global.location.pathname || '/';
    if (path !== '/' && path !== '/index.html') return;
    if (!document.body) return;
    translateHomeText(document.body);
    try {
      var observer = new MutationObserver(function (records) {
        for (var i = 0; i < records.length; i++) {
          for (var j = 0; j < records[i].addedNodes.length; j++) {
            var added = records[i].addedNodes[j];
            if (added.nodeType === 3) {
              var v = added.nodeValue;
              for (var k = 0; k < HOME_EN_PAIRS.length; k++) {
                v = v.split(HOME_EN_PAIRS[k][0]).join(HOME_EN_PAIRS[k][1]);
              }
              if (v !== added.nodeValue) added.nodeValue = v;
            } else if (added.nodeType === 1) {
              translateHomeText(added);
            }
          }
        }
      });
      observer.observe(document.body, { childList: true, subtree: true });
    } catch (_) {}
  }

  function init() {
    renderSingleSelector();
    preservePageLinkLang();
    initHomeI18n();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})(window);
