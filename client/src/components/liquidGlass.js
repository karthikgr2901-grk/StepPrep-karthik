/**
 * Global liquid-glass interactions, attached once (delegated, so every button gets them):
 *  - cursor-following highlight via --mx / --my (fine pointers only)
 *  - press ripple that expands from the exact press point
 * Animations are CSS-only (transform/opacity). Nothing here triggers actions; clicks stay native.
 */
const TARGETS = '.sp-btn, .sp-chip-btn, .sp-tab, .sp-sidebar-link';
let started = false;

export function initLiquidGlass() {
  if (started || typeof document === 'undefined') return;
  started = true;
  const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let raf = 0;
  let pending = null;
  document.addEventListener(
    'pointermove',
    (e) => {
      if (e.pointerType !== 'mouse') return;
      const el = e.target instanceof Element ? e.target.closest(TARGETS) : null;
      if (!el) return;
      pending = { el, x: e.clientX, y: e.clientY };
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        if (!pending) return;
        const r = pending.el.getBoundingClientRect();
        pending.el.style.setProperty('--mx', `${pending.x - r.left}px`);
        pending.el.style.setProperty('--my', `${pending.y - r.top}px`);
        pending = null;
      });
    },
    { passive: true }
  );

  document.addEventListener(
    'pointerdown',
    (e) => {
      if (e.button > 0 || reduced()) return;
      const el = e.target instanceof Element ? e.target.closest(TARGETS) : null;
      if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
      const r = el.getBoundingClientRect();
      const dot = document.createElement('span');
      dot.className = 'sp-ripple';
      dot.style.left = `${e.clientX - r.left}px`;
      dot.style.top = `${e.clientY - r.top}px`;
      // Scale so the ripple reaches the farthest corner.
      const far = Math.max(
        Math.hypot(e.clientX - r.left, e.clientY - r.top),
        Math.hypot(r.right - e.clientX, e.clientY - r.top),
        Math.hypot(e.clientX - r.left, r.bottom - e.clientY),
        Math.hypot(r.right - e.clientX, r.bottom - e.clientY)
      );
      dot.style.setProperty('--ripple-scale', String(Math.ceil((far * 2) / 20) + 1));
      el.appendChild(dot);
      dot.addEventListener('animationend', () => dot.remove(), { once: true });
      setTimeout(() => dot.remove(), 700);
    },
    { passive: true }
  );
}
