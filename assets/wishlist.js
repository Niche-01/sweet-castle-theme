/* wishlist.js — saved items in localStorage, no app dependency.
 * Storage can throw (private windows, blocked site data), so every access is guarded
 * and the page renders correctly when it comes back empty. */

const KEY = 'sweet-castle:wishlist';

function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || '[]'); }
  catch { return []; }
}

function write(list) {
  try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* ignore */ }
}

export function has(handle) { return read().includes(handle); }

export function toggle(handle) {
  const list = read();
  const i = list.indexOf(handle);
  if (i === -1) list.push(handle); else list.splice(i, 1);
  write(list);
  paint();
  return i === -1;
}

function paint() {
  const list = read();
  for (const el of document.querySelectorAll('[data-wishlist-count]')) {
    el.textContent = String(list.length);
    el.hidden = list.length === 0;
  }
  for (const btn of document.querySelectorAll('[data-wishlist-toggle]')) {
    const on = list.includes(btn.dataset.wishlistToggle);
    btn.setAttribute('aria-pressed', String(on));
    btn.classList.toggle('is-saved', on);
  }
}

/* ---------------------------------------------------- wishlist page ---- */
const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (cents) =>
  `$${(cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

async function renderPage() {
  const grid = document.querySelector('[data-wishlist-grid]');
  const empty = document.querySelector('[data-wishlist-empty]');
  if (!grid) return;

  const handles = read();
  if (!handles.length) { grid.hidden = true; if (empty) empty.hidden = false; return; }

  // Skeletons matching the card shape, not a spinner.
  grid.hidden = false;
  if (empty) empty.hidden = true;
  grid.innerHTML = handles.map(() =>
    '<li class="pcard-skeleton" aria-hidden="true"></li>').join('');

  const products = await Promise.all(handles.map(async (h) => {
    try {
      const res = await fetch(`/products/${encodeURIComponent(h)}.js`,
                              { headers: { Accept: 'application/json' } });
      return res.ok ? await res.json() : null;
    } catch { return null; }
  }));

  const found = products.filter(Boolean);
  if (!found.length) {
    grid.hidden = true;
    if (empty) empty.hidden = false;
    return;
  }

  grid.innerHTML = found.map((p) => {
    const img = p.featured_image
      ? `<img src="${esc(p.featured_image)}&width=800" width="800" height="800"
             loading="lazy" decoding="async" alt="${esc(p.title)}">`
      : '';
    return `
      <li>
        <article class="pcard depth-card" data-depth>
          <a class="pcard__link" href="/products/${esc(p.handle)}">
            <span class="depth-card__media pcard__media pcard__media--square">
              ${img}<span class="depth-card__sheen" aria-hidden="true"></span>
            </span>
          </a>
          <button class="pcard__heart is-saved" type="button"
                  data-wishlist-toggle="${esc(p.handle)}" aria-pressed="true"
                  aria-label="Remove from saved">
            <svg viewBox="0 0 24 24" fill="currentColor" stroke="currentColor"
                 stroke-width="1.5" width="18" height="18" aria-hidden="true">
              <path d="M12 20s-7-4.6-7-9.3A4 4 0 0 1 12 8a4 4 0 0 1 7 2.7C19 15.4 12 20 12 20Z"/>
            </svg>
          </button>
          <div class="pcard__body">
            <h3 class="pcard__title"><a href="/products/${esc(p.handle)}">${esc(p.title)}</a></h3>
            <p class="pcard__price tabular">${p.price > 0 ? money(p.price) : 'See the details'}</p>
          </div>
        </article>
      </li>`;
  }).join('');

  // The new cards need the motion layer applied to them.
  document.dispatchEvent(new CustomEvent('castle:content-added'));
}

function boot() {
  paint();
  renderPage();
  document.addEventListener('click', (ev) => {
    const btn = ev.target.closest('[data-wishlist-toggle]');
    if (!btn) return;
    ev.preventDefault();
    toggle(btn.dataset.wishlistToggle);
    if (document.querySelector('[data-wishlist-grid]')) renderPage();
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else { boot(); }
