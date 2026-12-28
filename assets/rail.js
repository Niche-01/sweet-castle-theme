/* rail.js — scroll-snap rails: arrows, drag-to-pan, optional auto-advance.
 *
 * Deliberately not a scroll hijack. The rail is a real overflow container, so
 * touch scrolling, keyboard and the scrollbar all work without our help; this
 * only adds the pointer drag and the arrow buttons on top. */

const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const motionOff = () => document.documentElement.classList.contains('motion-off');

function step(rail) {
  const item = rail.querySelector('.rail__item');
  if (!item) return rail.clientWidth * 0.8;
  const gap = parseFloat(getComputedStyle(rail).columnGap || '0') || 0;
  return item.getBoundingClientRect().width + gap;
}

function syncButtons(rail, prev, next) {
  const max = rail.scrollWidth - rail.clientWidth - 2;
  if (prev) prev.disabled = rail.scrollLeft <= 2;
  if (next) next.disabled = rail.scrollLeft >= max;
}

function initRail(rail) {
  if (rail.dataset.railReady === '1') return;
  rail.dataset.railReady = '1';

  const section = rail.closest('section') || document;
  const prev = section.querySelector('[data-rail-prev]');
  const next = section.querySelector('[data-rail-next]');
  const behavior = () => (reduced.matches || motionOff() ? 'auto' : 'smooth');

  prev?.addEventListener('click', () =>
    rail.scrollBy({ left: -step(rail), behavior: behavior() }));
  next?.addEventListener('click', () =>
    rail.scrollBy({ left: step(rail), behavior: behavior() }));

  // scroll is the right event here: it reports the rail's own position and only
  // toggles two disabled flags. It never drives an animation frame.
  rail.addEventListener('scroll', () => syncButtons(rail, prev, next), { passive: true });
  new ResizeObserver(() => syncButtons(rail, prev, next)).observe(rail);
  syncButtons(rail, prev, next);

  /* ------------------------------------------------------------ drag ---- */
  let down = false, startX = 0, startLeft = 0, moved = 0;

  rail.addEventListener('pointerdown', (ev) => {
    if (ev.pointerType === 'touch') return;      // native touch scrolling is better
    down = true; moved = 0;
    startX = ev.clientX;
    startLeft = rail.scrollLeft;
  });

  rail.addEventListener('pointermove', (ev) => {
    if (!down) return;
    const dx = ev.clientX - startX;
    if (Math.abs(dx) > 4 && !rail.classList.contains('is-dragging')) {
      rail.classList.add('is-dragging');
      rail.setPointerCapture(ev.pointerId);
    }
    if (rail.classList.contains('is-dragging')) {
      moved = Math.abs(dx);
      rail.scrollLeft = startLeft - dx;
    }
  });

  const release = (ev) => {
    if (!down) return;
    down = false;
    if (rail.classList.contains('is-dragging')) {
      rail.classList.remove('is-dragging');
      try { rail.releasePointerCapture(ev.pointerId); } catch { /* already gone */ }
      // Swallow the click that ends a real drag, so it does not open a product.
      if (moved > 6) {
        const kill = (c) => { c.preventDefault(); c.stopPropagation(); };
        rail.addEventListener('click', kill, { capture: true, once: true });
        setTimeout(() => rail.removeEventListener('click', kill, { capture: true }), 60);
      }
    }
  };
  rail.addEventListener('pointerup', release);
  rail.addEventListener('pointercancel', release);

  /* ------------------------------------------------------- autoplay ----- */
  const every = Number(rail.dataset.railAuto || 0);
  if (!every || reduced.matches || motionOff()) return;

  let timer = 0;
  const tick = () => {
    const max = rail.scrollWidth - rail.clientWidth - 2;
    if (rail.scrollLeft >= max) rail.scrollTo({ left: 0, behavior: behavior() });
    else rail.scrollBy({ left: step(rail), behavior: behavior() });
  };
  const start = () => { if (!timer) timer = setInterval(tick, every); };
  const stop = () => { clearInterval(timer); timer = 0; };

  rail.addEventListener('pointerenter', stop);
  rail.addEventListener('pointerleave', start);
  rail.addEventListener('focusin', stop);
  rail.addEventListener('pointerdown', stop);

  // Only run while the rail is actually on screen.
  new IntersectionObserver(([e]) => (e.isIntersecting ? start() : stop()),
                           { threshold: 0.25 }).observe(rail);
  document.addEventListener('visibilitychange', () => (document.hidden ? stop() : start()));
}

export function initRails(scope = document) {
  for (const rail of scope.querySelectorAll('[data-rail]')) initRail(rail);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => initRails(), { once: true });
} else { initRails(); }

document.addEventListener('shopify:section:load', (e) => initRails(e.target));
