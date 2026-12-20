/* GAIA Onda 2.2 External UI/i18n/A11y Script (strict CSP 'self' compatible) */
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
      ['marketing', en ? 'Marketing & Content' : 'Marketing & Conteúdo'],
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

  function translateEnPass() {
    if (!isEn()) return;
    var D = [
      ['ABRINDO CAIXA DE PANDORA', 'OPENING PANDORA BOX'],
      ['Pular introdução', 'Skip intro'],
      ['01 · ECOSSISTEMA AUTÔNOMO', '01 · AUTONOMOUS ECOSYSTEM'],
      ['02 · AUDITORIA XML', '02 · XML AUDIT'],
      ['AUDITORIA XML', 'XML AUDIT'],
      ['03 · AGENTES IA', '03 · AI AGENTS'],
      ['AGENTES IA', 'AI AGENTS'],
      ['Inteligência corporativa moldada em precisão e execução.', 'Corporate intelligence shaped by precision and execution.'],
      ['Inteligência corporativa moldada em', 'Corporate intelligence shaped by'],
      ['precisão e execução.', 'precision and execution.'],
      ['Assinar GAIA TAX', 'Subscribe to GAIA TAX'],
      ['Create Account e Testar Agora', 'Create Account & Try Now'],
      ['e Testar Agora', '& Try Now'],
      ['Política de Privacy (LGPD)', 'Privacy Policy (LGPD)'],
      ['Política de Privacidade (LGPD)', 'Privacy Policy (LGPD)'],
      ['Criar Conta', 'Create Account'],
      ['Criar conta gratuita', 'Create free account'],
      ['Criar conta', 'Create account'],
      ['+ Novo pedido', '+ New order'],
      ['Novo pedido', 'New order'],
      ['Explorar Assinaturas', 'Explore Subscriptions'],
      ['Explorar livremente', 'Explore freely'],
      ['Voltar à narrativa', 'Back to story'],
      ['Testar Pandora One (10 chamadas grátis)', 'Try Pandora One (10 free calls)'],
      ['Modo Claro', 'Light Mode'],
      ['Modo Escuro', 'Dark Mode'],
      ['Portal GAIA NEMISIS', 'GAIA NEMISIS Portal'],
      ['Inclui Pandora One (300 chamadas/dia)', 'Includes Pandora One (300 calls/day)'],
      ['Inclui Pandora One (300 calls/day)', 'Includes Pandora One (300 calls/day)'],
      ['Inclui Pandora One', 'Includes Pandora One'],
      ['Regime Regular · Simples Nacional · DANFSe', 'Regular Regime · Simples Nacional · DANFSe'],
      ['Entre com sua conta GAIA para concluir a assinatura e abrir o Workspace.', 'Sign in with your GAIA account to complete your subscription and open the Workspace.'],
      ['Entre na sua conta GAIA para assinar e acessar o Workspace', 'Sign in with your GAIA account to complete your subscription and open the Workspace'],
      ['Continuar com o Google', 'Continue with Google'],
      ['Continuar com Google', 'Continue with Google'],
      ['— ou —', '— or —'],
      ['Sua Gaia hoje', 'Your Gaia today'],
      ['Entre para ver plano, quota, pedidos e projetos reais da sua conta.', 'Sign in to view your real plan, quota, orders and projects.'],
      ['Portal digital contínuo e auditado', 'Continuous audited digital portal'],
      ['Assinaturas', 'Subscriptions'],
      ['Privacidade (LGPD)', 'Privacy (LGPD)'],
      ['Privacidade e LGPD', 'Privacy and LGPD'],
      ['Mais', 'More'],
      ['Planos', 'Plans'],
      ['Som desativado', 'Sound off'],
      ['Som ativo', 'Sound on'],
      ['Baixar App', 'Download App'],
      ['Área do Cliente', 'Client Area'],
      ['Área do cliente', 'Client Area'],
      ['Esqueci minha senha', 'Forgot my password'],
      ['Entrar na minha conta', 'Sign in to my account'],
      ['Catálogo e contratação', 'Catalog & plans'],
      ['Confirmar e-mail', 'Confirm email']
    ];
    var walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = walker.nextNode())) {
      var p = n.parentElement;
      if (!p || /SCRIPT|STYLE|TEXTAREA/.test(p.tagName) || p.closest('#gaia-inline-lang')) continue;
      var v = n.nodeValue;
      for (var i = 0; i < D.length; i++) {
        if (v.indexOf(D[i][0]) !== -1) v = v.split(D[i][0]).join(D[i][1]);
      }
      if (v !== n.nodeValue) n.nodeValue = v;
    }
    // Single 'ou' inside divider span
    document.querySelectorAll('.tx-auth-divider span, .gaia-auth-divider span').forEach(function (el) {
      if ((el.textContent || '').trim() === 'ou') el.textContent = 'or';
    });
    // Rewrite stray ?lang=pt links
    document.querySelectorAll('a[href*="lang=pt"]').forEach(function (a) {
      if (a.closest('#gaia-inline-lang')) return;
      a.setAttribute('href', a.getAttribute('href').replace('lang=pt', 'lang=en'));
    });
    // Force light/dark toggle text on /tax/app
    var tBtn = document.getElementById('tx-theme-toggle');
    if (tBtn) {
      var tt = (tBtn.textContent || '').trim();
      if (tt === 'Modo Claro') tBtn.textContent = 'Light Mode';
      else if (tt === 'Modo Escuro') tBtn.textContent = 'Dark Mode';
    }
    // Deduplicate left-column Google button on cliente.html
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

  function run() {
    applyFeaturedBadge();
    applyServiceTabs();
    translateEnPass();
    clampNodeTags();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', run, { once: true });
  else run();
  setTimeout(run, 400);
  setTimeout(run, 1000);
  setTimeout(run, 2000);
  window.addEventListener('resize', clampNodeTags);
})();
