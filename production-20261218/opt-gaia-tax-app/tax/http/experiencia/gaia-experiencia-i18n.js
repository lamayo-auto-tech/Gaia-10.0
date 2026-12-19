/* gaia-experiencia-i18n-v1: tradução da experiência 3D dinâmica */
(function () {
  'use strict';
  try {
    var path = location.pathname.replace(/\/+$/, '') || '/';
    if (path !== '/tax/experiencia' && path !== '/tax/experiencia/index.html') return;
    var q = new URLSearchParams(location.search).get('lang');
    var lang = (q === 'pt' || q === 'en') ? q : null;
    if (!lang) {
      try {
        var saved = localStorage.getItem('gaia_lang') || localStorage.getItem('gaia-lang-v1') || localStorage.getItem('gaia-lang');
        if (saved === 'pt' || saved === 'en') lang = saved;
      } catch (_) {}
    }
    lang = lang || 'pt';
    document.documentElement.lang = lang === 'en' ? 'en' : 'pt-BR';
    document.documentElement.setAttribute('data-gaia-lang', lang);
    function markLanguageSelector() {
      try {
        document.querySelectorAll('#gaia-seletor-unico a').forEach(function (a) {
          var label = (a.textContent || '').trim().toLowerCase();
          a.classList.toggle('gaia-lang-active', label === lang);
        });
      } catch (_) {}
    }
    if (lang !== 'en') {
      markLanguageSelector();
      try {
        if (document.body) new MutationObserver(markLanguageSelector).observe(document.body, { childList: true, subtree: true });
      } catch (_) {}
      return;
    }
    var pairs = [
      ['ABRINDO CAIXA DE PANDORA', "OPENING PANDORA'S BOX"],
      ['Pular introdução →', 'Skip intro →'],
      ['01 · Ecossistema Autônomo em Escala Real', '01 · Autonomous Ecosystem at Real Scale'],
      ['Inteligência corporativa moldada em', 'Corporate intelligence shaped by'],
      ['precisão e execução.', 'precision and execution.'],
      ['02 · Tecnologia & Engenharia Fiscal', '02 · Tax Technology & Engineering'],
      ['Motores CBS, IBS e IS auditáveis em loopback isolado.', 'Auditable CBS, IBS, and IS engines in an isolated loopback environment.'],
      ['03 · Experiência Interativa & Colaboração', '03 · Interactive Experience & Collaboration'],
      ['04 · Contato & Ativação Imediata', '04 · Contact & Instant Activation'],
      ['Pronto para operar do rascunho à entrega assinada.', 'Ready to go from first draft to signed delivery.'],

      ['GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária', "GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates Brazil's Tax Reform"],
      ['com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.', 'with official RFB engines in real time and Pandora One unifies creation, code, and operations.'],
      ['Simule o Regime Regular 1.7.3, o Simples Nacional 1.0.2 e gere PDFs oficiais DANFSe 1.0.0', 'Simulate Regular Regime 1.7.3 and Simples Nacional 1.0.2, and generate official DANFSe 1.0.0 PDFs'],
      ['em milissegundos, com validação XXE, dossiês SHA-256 e base local sincronizada à Receita Federal (Licença MIT).', "in milliseconds, with XXE validation, SHA-256 audit dossiers, and a local database synchronized with Brazil's Federal Revenue Service (MIT License)."],
      ['Desbloqueie Developer Core e Antigravity para seus projetos: visitantes começam com 10 chamadas gratuitas', 'Unlock Developer Core and Antigravity for your projects: visitors start with 10 free calls'],
      ['e assinantes Studio ou GAIA TAX evoluem para fluxos robustos, maior contexto e 300 execuções diárias.', 'while Studio and GAIA TAX subscribers get robust workflows, larger context, and 300 daily executions.'],
      ['Assinatura sem fidelidade, ativação imediata pós-pagamento e suporte conversacional natural 24/7 em português,', 'No long-term commitment, instant activation after payment, and natural 24/7 conversational support in Portuguese,'],
      ['com total transparência sob a LGPD, Marco Civil da Internet e Código de Defesa do Consumidor.', "with full transparency under Brazil's LGPD, Internet Civil Framework, and Consumer Protection Code."],
      ['Testar Pandora One (10 chamadas grátis)', 'Try Pandora One (10 free calls)'],
      ['Explorar Assinaturas', 'Explore Subscriptions'],
      ['Studio & TAX 300 req/dia Dev + Antigravity', 'Studio & TAX 300 req/day Dev + Antigravity'],
      ['Assinar GAIA TAX', 'Subscribe to GAIA TAX'],
      ['Abrir Workspace Tributário', 'Open Tax Workspace'],
      ['Criar Conta e Testar Agora', 'Create Account & Try Now'],
      ['Baixar Aplicativo GAIA NEMISIS', 'Download GAIA NEMISIS App'],
      ['GAIA-NEMISIS orquestra 13 agentes especializados, GAIA TAX calcula a Reforma Tributária com motores oficiais RFB em tempo real e Pandora One unifica criação, código e operação.', "GAIA-NEMISIS orchestrates 13 specialized agents, GAIA TAX calculates Brazil's Tax Reform with official RFB engines in real time, and Pandora One unifies creation, code, and operations."],
      ['Simule o Regime Regular 1.7.3, o Simples Nacional 1.0.2 e gere PDFs oficiais DANFSe 1.0.0 em milissegundos, com validação XXE, dossiês SHA-256 e base local sincronizada à Receita Federal (Licença MIT).', "Simulate Regular Regime 1.7.3 and Simples Nacional 1.0.2, and generate official DANFSe 1.0.0 PDFs in milliseconds, with XXE validation, SHA-256 audit dossiers, and a local database synchronized with Brazil's Federal Revenue Service (MIT License)."],
      ['Desbloqueie Developer Core e Antigravity para seus projetos: visitantes começam com 10 chamadas gratuitas e assinantes Studio ou GAIA TAX evoluem para fluxos robustos, maior contexto e 300 execuções diárias.', 'Unlock Developer Core and Antigravity for your projects: visitors start with 10 free calls, while Studio and GAIA TAX subscribers get robust workflows, larger context, and 300 daily executions.'],
      ['Assinatura sem fidelidade, ativação imediata pós-pagamento e suporte conversacional natural 24/7 em português, com total transparência sob a LGPD, Marco Civil da Internet e Código de Defesa do Consumidor.', "No long-term commitment, instant activation after payment, and natural 24/7 conversational support in Portuguese, with full transparency under Brazil's LGPD, Internet Civil Framework, and Consumer Protection Code."],
      ['13 Agentes Operacionais', '13 Operational Agents'],
      ['3 Motores Fiscais (Regular · Simples · DANFSe)', '3 Tax Engines (Regular · Simples · DANFSe)'],
      ['Worker OffscreenCanvas P2P', 'OffscreenCanvas P2P Worker'],
      ['Presença Sincronia instantânea', 'Presence · Instant synchronization'],
      ['Isolamento zero impacto na infra', 'Isolation · Zero infrastructure impact'],
      ['Contratar Plano Agora', 'Choose a Plan Now'],
      ['Comparar Benefícios', 'Compare Benefits'],

      ['Criar Conta', 'Create Account'], ['Baixar App', 'Download App'],
      ['Som ativo', 'Sound on'], ['Área do Cliente', 'Customer Area'],
      ['Explorar livremente', 'Explore freely'], ['Pular introdução', 'Skip intro'],
      ['ECOSSISTEMA AUTÔNOMO EM ESCALA REAL', 'AUTONOMOUS ECOSYSTEM AT REAL SCALE'],
      ['TECNOLOGIA & ENGENHARIA FISCAL', 'TAX TECHNOLOGY & ENGINEERING'],
      ['EXPERIÊNCIA INTERATIVA & COLABORAÇÃO', 'INTERACTIVE EXPERIENCE & COLLABORATION'],
      ['CONTATO & ATIVAÇÃO IMEDIATA', 'CONTACT & INSTANT ACTIVATION'],
      ['WebGL, OffscreenCanvas e presença em tempo real no navegador.', 'WebGL, OffscreenCanvas, and real-time presence in your browser.'],
      ['Conformidade Legal Brasil:', 'Brazilian Legal Compliance:'],
      ['Termos de Uso', 'Terms of Use'], ['Política de Privacidade (LGPD)', 'Privacy Policy (LGPD)']
    ];
    function translate(root) {
      if (!root) return;
      var walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      var node;
      while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        var next = node.nodeValue;
        for (var i = 0; i < pairs.length; i++) next = next.split(pairs[i][0]).join(pairs[i][1]);
        if (next !== node.nodeValue) node.nodeValue = next;
      }
      if (root.querySelectorAll) root.querySelectorAll('[aria-label],[title],[placeholder]').forEach(function (el) {
        ['aria-label','title','placeholder'].forEach(function (attr) {
          var value = el.getAttribute(attr); if (!value) return;
          for (var i = 0; i < pairs.length; i++) value = value.split(pairs[i][0]).join(pairs[i][1]);
          el.setAttribute(attr, value);
        });
      });
    }
    function start() {
      if (!document.body) return;
      translate(document.body);
      markLanguageSelector();
      try { new MutationObserver(function (records) {
        records.forEach(function (record) {
          record.addedNodes.forEach(function (node) {
            if (node.nodeType === 1) translate(node);
            else if (node.nodeType === 3 && node.nodeValue) {
              var value = node.nodeValue;
              for (var i = 0; i < pairs.length; i++) value = value.split(pairs[i][0]).join(pairs[i][1]);
              if (value !== node.nodeValue) node.nodeValue = value;
            }
          });
        });
        markLanguageSelector();
      }).observe(document.body, { childList: true, subtree: true, characterData: true }); } catch (_) {}
    }
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
    else start();
  } catch (_) {}
})();
