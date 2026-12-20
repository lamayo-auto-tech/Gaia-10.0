/* GAIA Onda 2.4 External UI/i18n/A11y Script (strict CSP 'self' compatible - 2026-12-20) */
(function () {
  'use strict';
  if (window.__GAIA_ONDA2_JS__) return;
  window.__GAIA_ONDA2_JS__ = true;

  function isEn() {
    try {
      var q = new URLSearchParams(location.search).get('lang');
      if (q === 'en') return true;
      if (q === 'pt') return false;
    } catch (_) {}
    return (document.documentElement.lang || '').toLowerCase().indexOf('en') === 0;
  }

  function applyTaxEnBanner() {
    if (!isEn()) return;
    var b = document.getElementById('tx-en-workspace-banner');
    if (b) b.style.display = 'block';
  }

  function applyFeaturedBadge() {
    document.querySelectorAll('article[data-sku="pro"], .grid.plans > article, .grid.plans > .card').forEach(function (card) {
      var nodes = card.querySelectorAll('span, div, p');
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (el.children.length > 0) continue;
        var t = (el.textContent || '').trim();
        if (/^(FEATURED PLAN|PLANO EM DESTAQUE)$/i.test(t)) {
          el.classList.add('gaia-featured-badge');
          card.style.position = 'relative';
          card.style.overflow = 'visible';
          card.style.boxShadow = '0 0 24px rgba(250, 204, 21, 0.14)';
        }
      }
    });
  }

  function applyServiceTabs() {
    var svcSec = document.getElementById('servicos');
    if (!svcSec || svcSec.querySelector('.gaia-svc-tabs')) return;
    var grid = svcSec.querySelector('.grid');
    if (!grid) return;
    var cards = Array.prototype.slice.call(grid.children).filter(function (c) {
      return c.tagName === 'ARTICLE' || c.classList.contains('card') || c.hasAttribute('data-sku');
    });
    if (cards.length < 6) return;
    var en = isEn();
    var tabs = [
      ['all', en ? 'All' : 'Todos'],
      ['marketing', en ? 'Marketing & Content' : 'Marketing & Conte\u00fado'],
      ['design', en ? 'Design & Docs' : 'Design & Docs'],
      ['web', en ? 'Web & Systems' : 'Web & Sistemas']
    ];
    function classify(el) {
      var t = (el.textContent || '').toLowerCase();
      if (/site|landing|loja|store|e-?commerce|sistema|web system|automa|workflow/.test(t)) return 'web';
      if (/design|identidade|visual|pdf|e-?book|planilha|spreadsheet|doc|docx/.test(t)) return 'design';
      return 'marketing';
    }
    var bar = document.createElement('div');
    bar.className = 'gaia-svc-tabs';
    bar.setAttribute('role', 'tablist');
    tabs.forEach(function (pair, idx) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'gaia-svc-tab' + (idx === 0 ? ' is-active' : '');
      b.textContent = pair[1];
      b.setAttribute('aria-selected', idx === 0 ? 'true' : 'false');
      b.addEventListener('click', function () {
        bar.querySelectorAll('.gaia-svc-tab').forEach(function (x) {
          x.classList.remove('is-active');
          x.setAttribute('aria-selected', 'false');
        });
        b.classList.add('is-active');
        b.setAttribute('aria-selected', 'true');
        cards.forEach(function (c) {
          c.style.display = (pair[0] === 'all' || classify(c) === pair[0]) ? '' : 'none';
        });
      });
      bar.appendChild(b);
    });
    grid.parentNode.insertBefore(bar, grid);
  }

  function clampNodeTags() {
    var vw = window.innerWidth || 1440;
    document.querySelectorAll('.node-micro-tag').forEach(function (el) {
      var r = el.getBoundingClientRect();
      if (r.right > vw - 12 && r.width > 0) {
        el.style.left = Math.max(12, vw - r.width - 14) + 'px';
      }
      if (r.left < 12 && r.width > 0) {
        el.style.left = '12px';
      }
    });
  }

  function bindHamburgerA11y() {
    var en = isEn();
    var btns = document.querySelectorAll('#mobile-menu-btn, .hamburger-btn, .nx-burger, .gpc2-burger');
    btns.forEach(function (btn) {
      if (!btn.hasAttribute('aria-expanded')) {
        btn.setAttribute('aria-expanded', 'false');
      }
      var syncLabel = function () {
        var expanded = btn.getAttribute('aria-expanded') === 'true';
        btn.setAttribute('aria-label', en ? (expanded ? 'Close menu' : 'Open menu') : (expanded ? 'Fechar menu' : 'Abrir menu'));
      };
      syncLabel();
      if (!btn.dataset.gaiaA11yBound) {
        btn.dataset.gaiaA11yBound = '1';
        btn.addEventListener('click', function () {
          setTimeout(function () {
            var drawer = document.getElementById('mobile-drawer') || document.querySelector('.mobile-drawer');
            if (drawer) {
              var isOpen = !drawer.hidden && drawer.style.display !== 'none';
              btn.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
            }
            syncLabel();
          }, 30);
        });
      }
    });
  }

  var EN_PAIRS = [
    // Home 3D Intro & 3D Node Cards
    ['ABRINDO CAIXA DE PANDORA', 'OPENING PANDORA BOX'],
    ['Pular introdu\u00e7\u00e3o', 'Skip intro'],
    ['[ 01 \u00b7 CBS/IBS ]', '[ 01 \u00b7 CBS/IBS ]'],
    ['[ 02 \u00b7 AUDITORIA XML ]', '[ 02 \u00b7 XML AUDIT ]'],
    ['[ 03 \u00b7 AGENTES IA ]', '[ 03 \u00b7 AI AGENTS ]'],
    ['[ 04 \u00b7 SIMPLES/REGULAR ]', '[ 04 \u00b7 SIMPLES/REGULAR ]'],
    ['MOTOR CBS/IBS', 'CBS/IBS ENGINE'],
    ['C\u00e1lculo automatizado da Reforma Tribut\u00e1ria (LC 214/2025).', 'Automated Brazilian Tax Reform calculation (LC 214/2025).'],
    ['AUDITORIA XML', 'XML AUDIT'],
    ['Valida\u00e7\u00e3o em lote de NF-e 55 e DANFSe em milissegundos.', 'Batch NF-e 55 and DANFSe validation in milliseconds.'],
    ['13 AGENTES IA', '13 AI AGENTS'],
    ['Orquestra\u00e7\u00e3o aut\u00f4noma via Pandora One em loopback.', 'Autonomous orchestration via Pandora One in isolated loopback.'],
    ['SIMPLES & REGULAR', 'SIMPLES & REGULAR'],
    ['Motores fiscais isolados com rastreabilidade jur\u00eddica.', 'Isolated tax engines with legal traceability.'],

    // Home 3D Section 01
    ['01 \u00b7 Ecossistema Aut\u00f4nomo em Escala Real', '01 \u00b7 Autonomous Ecosystem at Real Scale'],
    ['01 \u00b7 ECOSSISTEMA AUT\u00d4NOMO', '01 \u00b7 AUTONOMOUS ECOSYSTEM'],
    ['Intelig\u00eancia corporativa moldada em precis\u00e3o e execu\u00e7\u00e3o.', 'Corporate intelligence shaped by precision and execution.'],
    ['Intelig\u00eancia corporativa moldada em', 'Corporate intelligence shaped by'],
    ['precis\u00e3o e execu\u00e7\u00e3o.', 'precision and execution.'],
    ['GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tribut\u00e1ria', 'GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates the Tax Reform'],
    ['com motores oficiais RFB em tempo real e Pandora One unifica cria\u00e7\u00e3o, c\u00f3digo e opera\u00e7\u00e3o.', 'with official RFB open-source engines in real time and Pandora One unifies creation, code and operations.'],
    ['Agentes Operacionais', 'Operational Agents'],
    ['Motores Fiscais (Regular \u00b7 Simples \u00b7 DANFSe)', 'Tax Engines (Regular \u00b7 Simples \u00b7 DANFSe)'],
    ['Testar Pandora One (10 chamadas gr\u00e1tis)', 'Try Pandora One (10 free calls)'],
    ['Explorar Assinaturas', 'Explore Subscriptions'],
    ['Explorar Subscriptions', 'Explore Subscriptions'],
    ['Pandora One (Chat \u00b7 Dev \u00b7 Voz)', 'Pandora One (Chat \u00b7 Dev \u00b7 Voice)'],
    ['Baixar Aplicativo (PWA)', 'Download App (PWA)'],
    ['Menu de navega\u00e7\u00e3o m\u00f3vel', 'Mobile navigation menu'],
    ['Fechar', 'Close'],

    // Home 3D Section 02
    ['02 \u00b7 Tecnologia & Engenharia Fiscal', '02 \u00b7 Technology & Tax Engineering'],
    ['Motores CBS, IBS e IS audit\u00e1veis em loopback isolado.', 'Auditable CBS, IBS and IS engines in isolated loopback.'],
    ['Simule o Regime Regular 1.7.3, o Simples Nacional 1.0.2 e gere PDFs oficiais DANFSe 1.0.0', 'Simulate Regular Regime 1.7.3, Simples Nacional 1.0.2 and generate official DANFSe 1.0.0 PDFs'],
    ['em milissegundos, com valida\u00e7\u00e3o XXE, dossi\u00eas SHA-256 e base local sincronizada \u00e0 Receita Federal (Licen\u00e7a MIT).', 'in milliseconds, with XXE validation, SHA-256 dossiers and local reference data synced to RFB open-source repositories (MIT License).'],
    ['em lote', 'in batch'],
    ['300 req/dia Dev + Antigravity', '300 calls/day Dev + Antigravity'],
    ['Assinar GAIA TAX', 'Subscribe to GAIA TAX'],
    ['Abrir Workspace Tribut\u00e1rio', 'Open Tax Workspace'],

    // Home 3D Section 03
    ['03 \u00b7 Experi\u00eancia Interativa & Colabora\u00e7\u00e3o', '03 \u00b7 Interactive Experience & Collaboration'],
    ['WebGL, OffscreenCanvas e presen\u00e7a em tempo real no navegador.', 'WebGL, OffscreenCanvas and real-time presence in the browser.'],
    ['Desbloqueie Developer Core e Antigravity para seus projetos: visitantes come\u00e7am com 10 chamadas gratuitas', 'Unlock Developer Core and Antigravity for your projects: visitors start with 10 free calls'],
    ['e assinantes Studio ou GAIA TAX evoluem para fluxos robustos, maior contexto e 300 execu\u00e7\u00f5es di\u00e1rias.', 'and Studio or GAIA TAX subscribers scale to robust workflows, extended context and high daily quotas.'],
    ['Presen\u00e7a', 'Presence'],
    ['Sincronia instant\u00e2nea', 'Instant sync'],
    ['Isolamento', 'Isolation'],
    ['zero impacto na infra', 'zero impact on infrastructure'],
    ['Criar Conta e Testar Agora', 'Create Account & Try Now'],
    ['Create Account e Testar Agora', 'Create Account & Try Now'],
    ['e Testar Agora', '& Try Now'],

    // Home 3D Section 04
    ['04 \u00b7 Contato & Ativa\u00e7\u00e3o Imediata', '04 \u00b7 Contact & Instant Activation'],
    ['Pronto para operar do rascunho \u00e0 entrega assinada.', 'Ready to operate from draft to signed delivery.'],
    ['Assinatura sem fidelidade, ativa\u00e7\u00e3o imediata p\u00f3s-pagamento e suporte conversacional natural 24/7 em portugu\u00eas,', 'No lock-in subscription, instant activation after payment and natural 24/7 conversational support,'],
    ['com total transpar\u00eancia sob a LGPD, Marco Civil da Internet e C\u00f3digo de Defesa do Consumidor.', 'with full transparency under LGPD and digital consumer protection standards.'],
    ['Contratar Plano Agora', 'Subscribe to a Plan Now'],
    ['Comparar Benef\u00edcios', 'Compare Benefits'],
    ['Conformidade Legal Brasil:', 'Legal Compliance:'],
    ['Termos de Uso', 'Terms of Use'],
    ['Pol\u00edtica de Privacidade (LGPD)', 'Privacy Policy (LGPD)'],
    ['Pol\u00edtica de Privacy (LGPD)', 'Privacy Policy (LGPD)'],

    // Shared UI labels across pages
    ['Explorar livremente', 'Explore freely'],
    ['Voltar \u00e0 narrativa', 'Back to story'],
    ['Modo Claro', 'Light Mode'],
    ['Modo Escuro', 'Dark Mode'],
    ['Portal GAIA NEMISIS', 'GAIA NEMISIS Portal'],
    ['Inclui Pandora One (300 chamadas/dia)', 'Includes Pandora One (300 calls/day)'],
    ['Inclui Pandora One (300 calls/day)', 'Includes Pandora One (300 calls/day)'],
    ['Inclui Pandora One', 'Includes Pandora One'],
    ['Regime Regular \u00b7 Simples Nacional \u00b7 DANFSe', 'Regular Regime \u00b7 Simples Nacional \u00b7 DANFSe'],
    ['Entre com sua conta GAIA para concluir a assinatura e abrir o Workspace.', 'Sign in with your GAIA account to complete your subscription and open the Workspace.'],
    ['Entre na sua conta GAIA para assinar e acessar o Workspace', 'Sign in with your GAIA account to complete your subscription and open the Workspace'],
    ['Continuar com o Google', 'Continue with Google'],
    ['Continuar com Google', 'Continue with Google'],
    ['\u2014 ou \u2014', '\u2014 or \u2014'],
    ['Sua Gaia hoje', 'Your Gaia today'],
    ['Entre para ver plano, quota, pedidos e projetos reais da sua conta.', 'Sign in to view your real plan, quota, orders and projects.'],
    ['Portal digital cont\u00ednuo e auditado', 'Continuous audited digital portal'],
    ['Criar Conta', 'Create Account'],
    ['Criar conta gratuita', 'Create free account'],
    ['Criar conta', 'Create account'],
    ['+ Novo pedido', '+ New order'],
    ['Novo pedido', 'New order'],
    ['Assinaturas', 'Subscriptions'],
    ['Privacidade (LGPD)', 'Privacy (LGPD)'],
    ['Privacidade e LGPD', 'Privacy and LGPD'],
    ['Mais', 'More'],
    ['Planos', 'Plans'],
    ['Som desativado', 'Sound off'],
    ['Som ativo', 'Sound on'],
    ['Baixar App', 'Download App'],
    ['\u00c1rea do Cliente', 'Client Area'],
    ['\u00c1rea do cliente', 'Client Area'],
    ['Esqueci minha senha', 'Forgot my password'],
    ['Entrar na minha conta', 'Sign in to my account'],
    ['Cat\u00e1logo e contrata\u00e7\u00e3o', 'Catalog & plans'],
    ['Confirmar e-mail', 'Confirm email']
  ];

  function translateEnPass() {
    if (!isEn()) return;
    if (!document.body) return;
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) {
      var p = n.parentElement;
      if (!p || /SCRIPT|STYLE|TEXTAREA/.test(p.tagName) || p.closest('#gaia-inline-lang')) continue;
      var v = n.nodeValue;
      var orig = v;
      // Normalize internal whitespace only for lookup if exact phrase spans newlines
      var norm = v.replace(/\s+/g, ' ');
      var changed = false;
      for (var i = 0; i < EN_PAIRS.length; i++) {
        var src = EN_PAIRS[i][0];
        var dst = EN_PAIRS[i][1];
        if (v.indexOf(src) !== -1) {
          v = v.split(src).join(dst);
          changed = true;
        } else if (norm.indexOf(src) !== -1) {
          norm = norm.split(src).join(dst);
          v = norm;
          changed = true;
        }
      }
      if (changed && v !== orig) n.nodeValue = v;
    }
    document.querySelectorAll('.tx-auth-divider span, .gaia-auth-divider span').forEach(function (el) {
      if ((el.textContent || '').trim() === 'ou') el.textContent = 'or';
    });
    document.querySelectorAll('a[href*="lang=pt"]').forEach(function (a) {
      if (a.closest('#gaia-inline-lang')) return;
      a.setAttribute('href', a.getAttribute('href').replace('lang=pt', 'lang=en'));
    });
    var tBtn = document.getElementById('tx-theme-toggle');
    if (tBtn) {
      var tt = (tBtn.textContent || '').trim();
      if (tt === 'Modo Claro') tBtn.textContent = 'Light Mode';
      else if (tt === 'Modo Escuro') tBtn.textContent = 'Dark Mode';
    }
    var formGoogle = document.querySelector('#login .gaia-google-btn');
    if (formGoogle) {
      document.querySelectorAll('header.nx-intro a, header.nx-intro button, header.nx-intro [id*="google"], .g_id_signin').forEach(function (el) {
        if (el.closest('#login')) return;
        var txt = (el.textContent || '').trim();
        if (el.classList.contains('g_id_signin') || /google/i.test(txt) || /google/i.test(el.id || '')) {
          el.style.display = 'none';
        }
      });
    }
  }

  var _obsTimer = null;
  function startEnObserver() {
    var p = (location.pathname || '').toLowerCase();
    // Skip heavy MutationObserver on /assinaturas where server-side + inline scripts already translate EN
    if (p.indexOf('/assinaturas') === 0) return;
    if (!isEn() || !window.MutationObserver || !document.body || window.__GAIA_EN_OBS__) return;
    window.__GAIA_EN_OBS__ = true;
    var obs = new MutationObserver(function () {
      if (_obsTimer) return;
      _obsTimer = setTimeout(function () {
        _obsTimer = null;
        translateEnPass();
        clampNodeTags();
        bindHamburgerA11y();
      }, 150);
    });
    obs.observe(document.body, { childList: true, subtree: true });
  }

  function deduplicateLangSwitches() {
    var canonical = document.getElementById('gaia-inline-lang');
    if (!canonical) return;
    // Remove/hide any second PT|EN switcher rendered in header or fixed overlays
    document.querySelectorAll('#gaia-seletor-unico, .gaia-lang-selector, #gaia-lang-static, #gaia-lang-fix17, .gx-lang-group').forEach(function (el) {
      if (el !== canonical) el.remove();
    });
    var candidates = document.querySelectorAll('header div, header nav, header span, .topbar div, .topbar-right div');
    candidates.forEach(function (el) {
      if (el === canonical || el.contains(canonical) || canonical.contains(el)) return;
      var txt = (el.textContent || '').replace(/\s+/g, ' ').trim().toUpperCase();
      if (txt === 'PT EN' || txt === 'PT | EN' || txt === 'PT|EN') {
        var btns = el.querySelectorAll('a, button');
        if (btns.length === 2) {
          el.style.display = 'none';
          el.setAttribute('data-gaia-dup-lang-hidden', '1');
        }
      }
    });
  }

  function ensureAssinaturasCtas() {
    var p = (location.pathname || '').toLowerCase();
    if (p.indexOf('/assinaturas') !== 0) return;
    var en = isEn();
    var cards = document.querySelectorAll('article.card[data-sku]');
    cards.forEach(function (card) {
      var sku = (card.getAttribute('data-sku') || '').toLowerCase();
      if (!sku) return;
      // Do NOT touch cards that already have a form, submit button, Stripe CTA, or our CTA
      if (card.querySelector('form, button, a.gaia-stripe-cta, a.gaia-buy, a.gaia-mp-cta, a.cta')) return;
      var isPlan = (sku === 'free' || sku === 'starter' || sku === 'pro' || sku === 'studio');
      var a = document.createElement('a');
      if (sku === 'free') {
        a.className = 'cta gaia-mp-cta';
        a.href = en ? '/cadastro.html?lang=en' : '/cadastro.html?lang=pt';
        a.textContent = en ? 'Start Free →' : 'Começar grátis →';
      } else if (en) {
        a.className = 'cta gaia-stripe-cta gaia-mp-cta';
        a.href = isPlan ? '/planos?lang=en#planos' : '/planos?lang=en#servicos';
        a.textContent = isPlan ? 'Subscribe with Stripe →' : 'Order with Stripe →';
      } else {
        a.className = 'cta gaia-mp-cta';
        a.href = isPlan ? '/planos?lang=pt#planos' : '/planos?lang=pt#servicos';
        a.textContent = isPlan ? 'Assinar via Mercado Pago →' : 'Contratar via Mercado Pago →';
      }
      a.style.marginTop = 'auto';
      a.style.width = '100%';
      card.appendChild(a);
    });
  }

  function run() {
    applyTaxEnBanner();
    applyFeaturedBadge();
    applyServiceTabs();
    deduplicateLangSwitches();
    ensureAssinaturasCtas();
    translateEnPass();
    clampNodeTags();
    bindHamburgerA11y();
    startEnObserver();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
  setTimeout(run, 400);
  setTimeout(run, 1100);
  setTimeout(run, 2200);
  window.addEventListener('resize', clampNodeTags);
})();
