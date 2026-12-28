/* cart-drawer.js — open/close plus focus management.
 * Line-item rendering and quantity updates land in Phase 6 via the
 * Section Rendering API; this file owns the shell and its accessibility. */

const drawer = () => document.querySelector('[data-cart-drawer]');
let lastFocus = null;

function focusables(el) {
  return el.querySelectorAll('a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])');
}

function onKey(ev) {
  const el = drawer();
  if (!el) return;
  if (ev.key === 'Escape') { close(); return; }
  if (ev.key !== 'Tab') return;
  const items = focusables(el);
  if (!items.length) return;
  const first = items[0], last = items[items.length - 1];
  if (ev.shiftKey && document.activeElement === first) { ev.preventDefault(); last.focus(); }
  else if (!ev.shiftKey && document.activeElement === last) { ev.preventDefault(); first.focus(); }
}

export function open() {
  const el = drawer();
  if (!el) return;
  lastFocus = document.activeElement;
  el.hidden = false;
  el.setAttribute('aria-hidden', 'false');
  requestAnimationFrame(() => el.classList.add('is-open'));
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  focusables(el)[0]?.focus();
}

export function close() {
  const el = drawer();
  if (!el) return;
  el.classList.remove('is-open');
  el.setAttribute('aria-hidden', 'true');
  document.body.style.overflow = '';
  document.removeEventListener('keydown', onKey);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = () => { el.hidden = true; };
  if (reduced) done(); else setTimeout(done, 300);
  lastFocus?.focus();
}

/* ------------------------------------------------------------ contents -- */
const money = (cents) =>
  `$${(cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;

const esc = (s) => String(s ?? '').replace(/[&<>"']/g,
  (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

function lineHTML(item) {
  const variant = item.variant_title && item.variant_title !== 'Default'
    ? `<p class="cart-line__variant dim">${esc(item.variant_title)}</p>` : '';
  const img = item.image
    ? `<img src="${esc(item.image)}" width="92" height="92" loading="lazy" alt="">` : '';
  return `
    <li class="cart-line" data-line-key="${esc(item.key)}">
      <a class="cart-line__media" href="${esc(item.url)}">${img}</a>
      <div class="cart-line__body">
        <h3 class="cart-line__title"><a href="${esc(item.url)}">${esc(item.product_title)}</a></h3>
        ${variant}
        <div class="cart-line__controls">
          <div class="qty qty--sm" role="group" aria-label="Quantity">
            <button class="qty__btn" type="button" data-line-qty="-1"
                    data-key="${esc(item.key)}" aria-label="Remove one">&minus;</button>
            <input class="qty__input tabular" type="number" value="${item.quantity}" min="0"
                   data-line-input data-key="${esc(item.key)}" aria-label="Quantity">
            <button class="qty__btn" type="button" data-line-qty="1"
                    data-key="${esc(item.key)}" aria-label="Add one">+</button>
          </div>
          <button class="cart-line__remove" type="button" data-line-remove
                  data-key="${esc(item.key)}">Remove</button>
        </div>
      </div>
      <p class="cart-line__price tabular">${money(item.final_line_price)}</p>
    </li>`;
}

function progressHTML(total) {
  const threshold = Number(document.body.dataset.freeShipping || 0) * 100;
  if (!threshold) return '';
  const pct = Math.min(100, Math.round((total / threshold) * 100));
  const left = threshold - total;
  const label = left > 0
    ? `${money(left)} away from free delivery`
    : 'Free delivery unlocked';
  return `
    <div class="ship" role="status">
      <p class="ship__label">${label}</p>
      <div class="ship__track"><span class="ship__fill" style="width:${pct}%"></span></div>
    </div>`;
}

function render(cart) {
  const body = document.querySelector('[data-cart-body]');
  if (!body) return;

  for (const el of document.querySelectorAll('[data-cart-count]')) {
    el.textContent = String(cart.item_count);
    el.hidden = cart.item_count === 0;
  }

  if (!cart.item_count) {
    body.innerHTML = `
      <div class="empty">
        <h3 class="empty__title">Your basket is empty</h3>
        <p class="dim">Nothing in here yet. The croissants are a good place to start.</p>
        <a class="btn btn--gold" href="/collections/all"><span>Keep browsing</span></a>
      </div>`;
    return;
  }

  const note = document.body.dataset.cartNotes === 'true' ? `
    <div class="field drawer__note">
      <label class="field__label" for="drawer-note">Gift message</label>
      <textarea class="field__input" id="drawer-note" rows="2"
                data-cart-note placeholder="Writing on the box, or anything we should know."
      >${esc(cart.note || '')}</textarea>
    </div>` : '';

  body.innerHTML = `
    ${progressHTML(cart.total_price)}
    <ul class="cart-lines" role="list">${cart.items.map(lineHTML).join('')}</ul>
    ${note}
    <div class="drawer__foot">
      <div class="cart-total"><span>Subtotal</span>
        <span class="tabular">${money(cart.total_price)}</span></div>
      <p class="cart-page__tax dim">Taxes and delivery worked out at checkout</p>
      <a class="btn btn--gold btn--block" href="/checkout"><span>Checkout</span></a>
      <a class="btn btn--ghost btn--block" href="/cart"><span>View the basket</span></a>
    </div>`;
}

async function refresh() {
  try {
    const res = await fetch('/cart.js', { headers: { Accept: 'application/json' } });
    render(await res.json());
  } catch { /* leave whatever is on screen */ }
}

async function change(key, quantity) {
  const body = document.querySelector('[data-cart-body]');
  body?.classList.add('is-busy');
  try {
    const res = await fetch('/cart/change.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ id: key, quantity }),
    });
    render(await res.json());
  } catch {
    await refresh();
  } finally {
    body?.classList.remove('is-busy');
  }
}

let noteTimer = 0;
function saveNote(value) {
  clearTimeout(noteTimer);
  noteTimer = setTimeout(() => {
    fetch('/cart/update.js', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ note: value }),
    }).catch(() => { /* a lost note is not worth an error state */ });
  }, 600);
}

function boot() {
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-cart-open]')) { ev.preventDefault(); open(); refresh(); }
    else if (ev.target.closest('[data-cart-close]')) { ev.preventDefault(); close(); }

    const bump = ev.target.closest('[data-line-qty]');
    if (bump) {
      const row = bump.closest('.cart-line');
      const input = row?.querySelector('[data-line-input]');
      const next = Math.max(0, (Number(input?.value) || 0) + Number(bump.dataset.lineQty));
      change(bump.dataset.key, next);
    }

    const remove = ev.target.closest('[data-line-remove]');
    if (remove) change(remove.dataset.key, 0);
  });

  document.addEventListener('change', (ev) => {
    const input = ev.target.closest('[data-line-input]');
    if (input) change(input.dataset.key, Math.max(0, Number(input.value) || 0));
  });

  document.addEventListener('input', (ev) => {
    const note = ev.target.closest('[data-cart-note]');
    if (note) saveNote(note.value);
  });

  // Anything that adds to the basket announces it; the drawer answers.
  document.addEventListener('cart:updated', () => { refresh(); open(); });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else { boot(); }
