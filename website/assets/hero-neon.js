/* GAIA hero: responsive pointer illumination, zero dependencies, no tracking. */
(() => {
  'use strict';
  const hero = document.querySelector('.hero');
  const visual = hero?.querySelector('.hero-visual');
  if (!hero || !visual || !window.matchMedia) return;
  const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let frame = 0;
  let pointer = null;
  const reset = () => {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
    pointer = null;
    hero.style.removeProperty('--hero-x');
    hero.style.removeProperty('--hero-y');
    visual.style.removeProperty('--hero-tilt-x');
    visual.style.removeProperty('--hero-tilt-y');
  };
  const schedule = (event) => {
    if (reducedMotion.matches || !finePointer.matches) return;
    pointer = { x: event.clientX, y: event.clientY };
    if (frame) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      if (!pointer) return;
      const r = hero.getBoundingClientRect();
      if (r.width <= 0 || r.height <= 0) return;
      const x = Math.max(0, Math.min(1, (pointer.x - r.left) / r.width));
      const y = Math.max(0, Math.min(1, (pointer.y - r.top) / r.height));
      hero.style.setProperty('--hero-x', (x * 100).toFixed(1) + '%');
      hero.style.setProperty('--hero-y', (y * 100).toFixed(1) + '%');
      visual.style.setProperty('--hero-tilt-x', ((0.5 - y) * 2).toFixed(2) + 'deg');
      visual.style.setProperty('--hero-tilt-y', ((x - 0.5) * 2.5).toFixed(2) + 'deg');
    });
  };
  hero.addEventListener('pointermove', schedule, { passive: true });
  hero.addEventListener('pointerleave', reset);
  window.addEventListener('blur', reset);
  reducedMotion.addEventListener?.('change', reset);
  finePointer.addEventListener?.('change', reset);
})();
