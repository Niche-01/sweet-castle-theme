/* predictive-search.js — Shopify's Predictive Search API behind an overlay.
 * Keyboard: / or the button opens it, arrows move, Enter follows, Escape closes.
 * Falls back to the real /search page if the API is unavailable. */

const DEBOUNCE = 220;

function overlayHTML() {
  return `
    <div class="psearch__scrim" data-search-close></div>
    <div class="psearch__panel" role="dialog" aria-modal="true" aria-label="Search">
      <form class="psearch__form" action="/search" method="get" role="search">
        <label class="visually-hidden" for="psearch-input">Search</label>
        <input class="psearch__input" id="psearch-input" type="search" name="q"
               placeholder="Croissants, macarons, gluten free..."
               autocomplete="off" autocorrect="off" spellcheck="false">
        <button class="hdr__btn" type="button" data-search-close aria-label="Close">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
               stroke-linecap="round" width="22" height="22" aria-hidden="true">
            <path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </form>
      <div class="psearch__results" data-search-results aria-live="polite"></div>
    </div>`;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (cents) =>
  `$${(cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

let overlay = null;
let lastFocus = null;
let controller = null;
let timer = 0;

function ensureOverlay() {
  if (overlay) return overlay;
  overlay = document.createElement('div');
  overlay.className = 'psearch';
  overlay.hidden = true;
  overlay.innerHTML = overlayHTML();
  document.body.append(overlay);

  const input = overlay.querySelector('.psearch__input');
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(() => query(input.value.trim()), DEBOUNCE);
  });

  overlay.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-search-close]')) close();
  });

  overlay.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { close(); return; }
    if (ev.key !== 'ArrowDown' && ev.key !== 'ArrowUp') return;
    const items = [...overlay.querySelectorAll('.psearch__item')];
    if (!items.length) return;
    ev.preventDefault();
    const at = items.indexOf(document.activeElement);
    const next = ev.key === 'ArrowDown'
      ? Math.min(at + 1, items.length - 1)
      : Math.max(at - 1, -1);
    (next === -1 ? input : items[next]).focus();
  });

  return overlay;
}

function renderResults(data, terms) {
  const box = overlay.querySelector('[data-search-results]');
  const r = data?.resources?.results || {};
  const products = r.products || [];
  const collections = r.collections || [];
  const articles = r.articles || [];

  if (!products.length && !collections.length && !articles.length) {
    box.innerHTML = `<p class="psearch__empty dim">Nothing matched
      "${esc(terms)}". Try a shorter word, or browse the categories.</p>`;
    return;
  }

  const group = (title, items, render) => items.length ? `
    <section class="psearch__group">
      <h2 class="psearch__group-title">${title}</h2>
      <ul role="list">${items.map(render).join('')}</ul>
    </section>` : '';

  box.innerHTML =
    group('Products', products.slice(0, 6), (p) => `
      <li><a class="psearch__item" href="${esc(p.url)}">
        ${p.featured_image?.url
          ? `<img src="${esc(p.featured_image.url)}" width="48" height="48" alt="" loading="lazy">`
          : '<span class="psearch__thumb"></span>'}
        <span class="psearch__meta">
          <span class="psearch__name">${esc(p.title)}</span>
          ${p.price ? `<span class="psearch__price tabular">${money(Number(p.price))}</span>` : ''}
        </span>
      </a></li>`) +
    group('Categories', collections.slice(0, 4), (c) => `
      <li><a class="psearch__item psearch__item--plain" href="${esc(c.url)}">
        <span class="psearch__name">${esc(c.title)}</span></a></li>`) +
    group('From the blog', articles.slice(0, 3), (a) => `
      <li><a class="psearch__item psearch__item--plain" href="${esc(a.url)}">
        <span class="psearch__name">${esc(a.title)}</span></a></li>`) +
    `<a class="psearch__all" href="/search?q=${encodeURIComponent(terms)}">
       See all results</a>`;
}

async function query(terms) {
  const box = overlay.querySelector('[data-search-results]');
  if (terms.length < 2) { box.innerHTML = ''; return; }

  controller?.abort();
  controller = new AbortController();
  box.innerHTML = `
    <div class="psearch__skeleton" aria-hidden="true">
      <span></span><span></span><span></span>
    </div>`;

  const params = new URLSearchParams({
    q: terms, 'resources[limit]': '6',
    'resources[type]': 'product,collection,article',
  });

  try {
    const res = await fetch(`/search/suggest.json?${params}`,
                            { signal: controller.signal, headers: { Accept: 'application/json' } });
    if (!res.ok) throw new Error(String(res.status));
    renderResults(await res.json(), terms);
  } catch (err) {
    if (err.name === 'AbortError') return;
    // The API is the upgrade; the search page is the product.
    box.innerHTML = `<a class="psearch__all" href="/search?q=${encodeURIComponent(terms)}">
      Search for "${esc(terms)}"</a>`;
  }
}

function open() {
  const el = ensureOverlay();
  lastFocus = document.activeElement;
  el.hidden = false;
  requestAnimationFrame(() => el.classList.add('is-open'));
  document.body.style.overflow = 'hidden';
  el.querySelector('.psearch__input')?.focus();
}

function close() {
  if (!overlay) return;
  overlay.classList.remove('is-open');
  document.body.style.overflow = '';
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = () => { overlay.hidden = true; };
  if (reduced) done(); else setTimeout(done, 240);
  lastFocus?.focus();
}

function boot() {
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-search-open]')) { ev.preventDefault(); open(); }
  });
  document.addEventListener('keydown', (ev) => {
    const typing = /^(INPUT|TEXTAREA|SELECT)$/.test(ev.target.tagName)
      || ev.target.isContentEditable;
    if (ev.key === '/' && !typing) { ev.preventDefault(); open(); }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else { boot(); }
