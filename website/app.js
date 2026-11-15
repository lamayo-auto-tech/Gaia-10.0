'use strict';
(() => {
  const toggle = document.getElementById('menu-toggle');
  const nav = document.getElementById('menu-links');
  if (toggle && nav) {
    toggle.addEventListener('click', () => {
      const expanded = toggle.getAttribute('aria-expanded') === 'true';
      toggle.setAttribute('aria-expanded', String(!expanded));
      toggle.setAttribute('aria-label', expanded ? 'Abrir menu' : 'Fechar menu');
      nav.classList.toggle('is-open', !expanded);
    });
    for (const link of nav.querySelectorAll('a')) {
      link.addEventListener('click', () => {
        nav.classList.remove('is-open');
        toggle.setAttribute('aria-expanded', 'false');
        toggle.setAttribute('aria-label', 'Abrir menu');
      });
    }
  }

  const planText = Object.freeze({
    free: { name: 'Free', body: 'Proposta sem pagamento para conhecer a organização de rascunhos. Os limites ainda não são aplicados no desktop 1.4.0.' },
    starter: { name: 'Starter', body: 'Proposta de R$ 39,90/mês para operação individual. Recursos, quotas e cobrança aguardam validação comercial e técnica.' },
    pro: { name: 'Pro', body: 'Proposta de R$ 79,90/mês para múltiplas frentes. Não há checkout, ativação de licença ou direito adquirido nesta prévia.' },
    studio: { name: 'Studio', body: 'Proposta de R$ 159,90/mês para equipes. Suporte prioritário, políticas e quotas ainda precisam de aprovação.' }
  });
  const info = document.getElementById('plan-info');
  const actions = document.querySelectorAll('[data-plan-select]');
  actions.forEach(button => button.addEventListener('click', () => {
    const key = button.getAttribute('data-plan-select');
    const plan = Object.prototype.hasOwnProperty.call(planText, key) ? planText[key] : null;
    if (!info || !plan) return;
    info.replaceChildren();
    const heading = document.createElement('strong');
    heading.textContent = `${plan.name} · plano proposto`;
    const description = document.createElement('p');
    description.textContent = plan.body;
    info.append(heading, description);
    actions.forEach(item => {
      const selected = item === button;
      item.setAttribute('aria-pressed', String(selected));
      item.closest('.plan')?.classList.toggle('is-selected', selected);
    });
    info.scrollIntoView({behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'nearest'});
  }));

  const year = document.getElementById('year');
  if (year) year.textContent = String(new Date().getFullYear());
  const copy = document.getElementById('copy-hash');
  const value = document.getElementById('checksum');
  const result = document.getElementById('copy-result');
  if (copy && value && result) copy.addEventListener('click', async () => {
    try {
      if (!navigator.clipboard || !window.isSecureContext) throw new Error('clipboard-unavailable');
      await navigator.clipboard.writeText(value.textContent.trim());
      result.textContent = 'SHA-256 copiado.';
    } catch {
      result.textContent = 'Selecione e copie o SHA-256 exibido acima.';
      const selection = window.getSelection();
      if (selection) {
        const range = document.createRange();
        range.selectNodeContents(value);
        selection.removeAllRanges();
        selection.addRange(range);
      }
    }
  });
})();
