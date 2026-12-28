/* motion.js — the one orchestration layer. No ad-hoc animation in sections.
 *
 * Primitives: scroll reveal, staggered siblings, word-by-word headings,
 * cursor depth on cards, ambient pause. Everything is IntersectionObserver or
 * pointer driven; there is no scroll listener anywhere in this file.
 */

const root = document.documentElement;
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
const coarse = window.matchMedia('(pointer: coarse)');

/** Merchant switch from the theme customiser, read off the body class. */
const motionOff = () => root.classList.contains('motion-off') || reduced.matches;

/* ----------------------------------------------------------- reveal ----- */
/** Index siblings so animations.css can stagger them without hand-placed delays. */
function indexSiblings() {
  const groups = new Map();
  for (const el of document.querySelectorAll('[data-reveal]')) {
    if (el.style.getPropertyValue('--i')) continue;
    const parent = el.parentElement;
    if (!parent) continue;
    const n = groups.get(parent) ?? 0;
    el.style.setProperty('--i', String(n));
    groups.set(parent, n + 1);
  }
  /* Sets that stagger inside themselves rather than against their siblings:
     each needs its own index, under its own name, so the two delays add up
     instead of overwriting each other. */
  for (const [sel, prop] of [['.review__star', '--star-i'],
                             ['.visit__rows > *', '--row-i']]) {
    const inner = new Map();
    for (const el of document.querySelectorAll(sel)) {
      const parent = el.parentElement;
      if (!parent) continue;
      const n = inner.get(parent) ?? 0;
      el.style.setProperty(prop, String(n));
      inner.set(parent, n + 1);
    }
  }
}

/** Split a plain-text heading into word spans. Skips headings with elements in them. */
function splitWords() {
  for (const el of document.querySelectorAll('[data-reveal-words]')) {
    if (el.dataset.split === 'done') continue;
    if (el.children.length) { el.dataset.split = 'skip'; continue; }
    const words = el.textContent.trim().split(/\s+/);
    el.textContent = '';
    words.forEach((w, i) => {
      const clip = document.createElement('span');
      clip.className = 'word';
      clip.style.setProperty('--word-i', String(i));
      const mover = document.createElement('i');   // the part that travels
      mover.textContent = w;
      clip.append(mover);
      el.append(clip, i < words.length - 1 ? document.createTextNode(' ') : '');
    });
    el.dataset.split = 'done';
  }
}

const revealObserver = new IntersectionObserver((entries, obs) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target;
    if (el.hasAttribute('data-reveal-words')) {
      el.querySelectorAll('.word').forEach((w) => w.classList.add('is-visible'));
    }
    // Marked on the element either way, so a heading's own decoration (the rule
    // drawn under it) has something to hang off besides its word spans.
    el.classList.add('is-visible');
    obs.unobserve(el);
  }
}, { threshold: 0.2, rootMargin: '0px 0px -8% 0px' });

/* A rail scrolls sideways, so a card parked off the right edge has no
   intersection at all and never meets the threshold above: on a phone, where
   one card fills the viewport, every card after the first stayed invisible
   until it had been dragged most of the way in. A rail therefore reveals as a
   group -- once the rail itself is on screen, every card in it is painted, and
   the per-card --i delay still staggers them. */
const railObserver = new IntersectionObserver((entries, obs) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    revealAll(e.target);
    obs.unobserve(e.target);
  }
}, { threshold: 0.05 });

function revealAll(root) {
  for (const el of root.querySelectorAll('[data-reveal], [data-reveal-words]')) {
    el.classList.add('is-visible');
    el.querySelectorAll?.('.word').forEach((w) => w.classList.add('is-visible'));
  }
}

function observeRails() {
  for (const rail of document.querySelectorAll('[data-rail]')) {
    if (rail.dataset.railObserved === '1') continue;
    rail.dataset.railObserved = '1';
    /* Claim the cards so the per-element observer below leaves them alone. */
    for (const item of rail.querySelectorAll('[data-reveal], [data-reveal-words]')) {
      item.dataset.observed = '1';
    }
    if (motionOff()) revealAll(rail);
    else railObserver.observe(rail);
  }
}

function observeReveals() {
  observeRails();
  for (const el of document.querySelectorAll('[data-reveal], [data-reveal-words]')) {
    if (el.dataset.observed === '1') continue;
    el.dataset.observed = '1';
    if (motionOff()) {
      el.classList.add('is-visible');
      el.querySelectorAll?.('.word').forEach((w) => w.classList.add('is-visible'));
    } else {
      revealObserver.observe(el);
    }
  }
}

/* ------------------------------------------------------- depth cards ----- */
/* Cursor-driven tilt. Values are written straight to style on a rAF, never into
 * component state, so a fast pointer cannot queue re-renders. */
function initDepth() {
  if (coarse.matches || motionOff()) return;
  const MAX = 7;                                   // degrees
  for (const card of document.querySelectorAll('[data-depth]')) {
    if (card.dataset.depthReady === '1') continue;
    card.dataset.depthReady = '1';
    let frame = 0, px = 0, py = 0;

    const apply = () => {
      frame = 0;
      card.style.transform =
        `perspective(900px) rotateX(${(0.5 - py) * MAX}deg) ` +
        `rotateY(${(px - 0.5) * MAX}deg) translateY(-6px) scale(1.015)`;
      card.style.setProperty('--mx', `${px * 100}%`);
      card.style.setProperty('--my', `${py * 100}%`);
    };

    card.addEventListener('pointermove', (ev) => {
      const r = card.getBoundingClientRect();       // read
      px = (ev.clientX - r.left) / r.width;
      py = (ev.clientY - r.top) / r.height;
      if (!frame) frame = requestAnimationFrame(apply);   // write, batched
    });

    card.addEventListener('pointerleave', () => {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      card.style.transform = '';
    });
  }
}

/* ------------------------------------------------------------ magnetic --- */
/* The control leans towards the cursor and springs back on leave. Values are
   written to custom properties inside a rAF, never into state. */
function initMagnetic() {
  if (coarse.matches || motionOff()) return;
  const PULL = 0.32;      // fraction of the offset the element follows
  const MAX = 10;         // pixels

  for (const el of document.querySelectorAll('[data-magnetic]')) {
    if (el.dataset.magReady === '1') continue;
    el.dataset.magReady = '1';
    let frame = 0, dx = 0, dy = 0;

    const apply = () => {
      frame = 0;
      el.style.setProperty('--mag-x', `${dx.toFixed(2)}px`);
      el.style.setProperty('--mag-y', `${dy.toFixed(2)}px`);
    };

    el.addEventListener('pointermove', (ev) => {
      const r = el.getBoundingClientRect();                 // read
      dx = Math.max(-MAX, Math.min(MAX, (ev.clientX - (r.left + r.width / 2)) * PULL));
      dy = Math.max(-MAX, Math.min(MAX, (ev.clientY - (r.top + r.height / 2)) * PULL));
      el.classList.add('is-pulling');
      if (!frame) frame = requestAnimationFrame(apply);     // write, batched
    });

    el.addEventListener('pointerleave', () => {
      if (frame) { cancelAnimationFrame(frame); frame = 0; }
      el.classList.remove('is-pulling');
      el.style.setProperty('--mag-x', '0px');
      el.style.setProperty('--mag-y', '0px');
    });
  }
}

/* ------------------------------------------------- ambient pause gates --- */
/** Stop ambient loops while a section is off-screen. */
const ambientObserver = new IntersectionObserver((entries) => {
  for (const e of entries) e.target.classList.toggle('motion-paused', !e.isIntersecting);
}, { rootMargin: '15% 0px' });

function observeAmbient() {
  // The hero carries its own ambient layers (blooms, motes, ring) without the
  // .wash gradient, so it is observed alongside the washed sections. Every
  // section is observed as well: the cards' travelling edge, the ribbon stars
  // and the icon breath all loop forever, and an off-screen section should not
  // be repainting them.
  for (const el of document.querySelectorAll('.wash, [data-hero], [data-section]')) {
    if (el.dataset.ambient === '1') continue;
    el.dataset.ambient = '1';
    ambientObserver.observe(el);
  }
}

/** And while the tab is hidden. */
document.addEventListener('visibilitychange', () => {
  document.body.classList.toggle('motion-paused', document.hidden);
});

/* ------------------------------------------------------ mobile menu ------ */
function initMenu() {
  const menu = document.querySelector('[data-mobile-menu]');
  const openBtn = document.querySelector('[data-menu-open]');
  const closeBtn = document.querySelector('[data-menu-close]');
  if (!menu || !openBtn) return;

  menu.querySelectorAll('.mobile-menu__nav > ul > li')
      .forEach((li, i) => li.style.setProperty('--i', String(i)));

  let lastFocus = null;

  const focusables = () => menu.querySelectorAll(
    'a[href], button:not([disabled]), [tabindex]:not([tabindex="-1"])');

  const onKey = (ev) => {
    if (ev.key === 'Escape') { close(); return; }
    if (ev.key !== 'Tab') return;
    const items = focusables();
    if (!items.length) return;
    const first = items[0], last = items[items.length - 1];
    if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
    else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
  };

  function open() {
    lastFocus = document.activeElement;
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add('is-open'));
    openBtn.setAttribute('aria-expanded', 'true');
    document.body.style.overflow = 'hidden';
    menu.addEventListener('keydown', onKey);
    focusables()[0]?.focus();
  }

  function close() {
    menu.classList.remove('is-open');
    openBtn.setAttribute('aria-expanded', 'false');
    document.body.style.overflow = '';
    menu.removeEventListener('keydown', onKey);
    const done = () => { menu.hidden = true; };
    if (motionOff()) done(); else setTimeout(done, 260);
    lastFocus?.focus();
  }

  openBtn.addEventListener('click', open);
  closeBtn?.addEventListener('click', close);
}

/* --------------------------------------------------------- counters ----- */
/* Count up once, on entry. Eased with 1-(1-p)^3 so it decelerates into the
 * final figure rather than stopping dead. */
const counterObserver = new IntersectionObserver((entries, obs) => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    const el = e.target;
    obs.unobserve(el);

    const target = parseFloat(el.dataset.countTo);
    if (!Number.isFinite(target)) continue;
    const suffix = el.dataset.countSuffix || '';
    const decimals = (String(el.dataset.countTo).split('.')[1] || '').length;

    if (motionOff()) { el.textContent = target.toFixed(decimals) + suffix; continue; }

    const DURATION = 1400;
    const t0 = performance.now();
    const tick = (now) => {
      const p = Math.min((now - t0) / DURATION, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      el.textContent = (target * eased).toFixed(decimals) + suffix;
      if (p < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }
}, { threshold: 0.4 });

function observeCounters() {
  for (const el of document.querySelectorAll('[data-count-to]')) {
    if (el.dataset.counted === '1') continue;
    el.dataset.counted = '1';
    counterObserver.observe(el);
  }
}

/* ---------------------------------------------------------------- boot --- */
function boot() {
  const level = document.body.dataset.motion;
  if (level === 'off') root.classList.add('motion-off');
  if (level === 'reduced') root.classList.add('motion-reduced');
  splitWords();
  indexSiblings();
  observeReveals();
  observeAmbient();
  observeCounters();
  initDepth();
  initMagnetic();
  initMenu();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else {
  boot();
}

/* Re-run after Shopify section rendering swaps markup in the customiser. */
document.addEventListener('shopify:section:load', boot);
/* Markup injected by the wishlist page or a filter change needs the same pass. */
document.addEventListener('castle:content-added', boot);

export { boot };

