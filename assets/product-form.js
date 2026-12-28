/* product-form.js — variant selection, quantity, and add to basket.
 *
 * The <select> fallback inside <noscript> keeps the page working without this
 * file; everything here is an upgrade on top of a form that already submits. */

const money = (cents, format = '${{amount}}') => {
  const n = (cents / 100).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return format.replace(/\{\{\s*amount\s*\}\}/, n);
};

class ProductForm extends HTMLElement {
  connectedCallback() {
    this.form = this.querySelector('form');
    if (!this.form) return;

    this.idField = this.querySelector('[data-variant-id]');
    this.button = this.querySelector('[data-add-to-cart]');
    this.label = this.querySelector('[data-add-label]');
    this.priceEl = document.querySelector('[data-price]');
    this.compareEl = document.querySelector('[data-compare]');
    this.errorEl = this.querySelector('[data-form-error]');
    this.handle = this.closest('[data-product-handle]')?.dataset.productHandle;

    this.variants = this.readVariants();

    this.addEventListener('change', (e) => {
      if (e.target.matches('[data-variant-option]')) this.onOptionChange();
    });

    for (const btn of this.querySelectorAll('[data-qty]')) {
      btn.addEventListener('click', () => this.bumpQty(Number(btn.dataset.qty)));
    }

    this.form.addEventListener('submit', (e) => this.onSubmit(e));

    // Deep link: ?variant= should select that variant on load.
    const wanted = new URLSearchParams(location.search).get('variant');
    if (wanted) this.selectById(wanted);
  }

  /** Variant data is printed into the page by product-json.liquid. */
  readVariants() {
    const tag = document.querySelector('[data-product-json]');
    if (!tag) return [];
    try { return JSON.parse(tag.textContent) || []; } catch { return []; }
  }

  chosen() {
    return [...this.querySelectorAll('[data-variant-option]:checked')].map((i) => i.value);
  }

  match(options) {
    return this.variants.find((v) =>
      options.every((opt, i) => String(v.options[i]) === String(opt)));
  }

  onOptionChange() {
    const variant = this.match(this.chosen());
    this.apply(variant);
  }

  selectById(id) {
    const variant = this.variants.find((v) => String(v.id) === String(id));
    if (!variant) return;
    for (const input of this.querySelectorAll('[data-variant-option]')) {
      if (variant.options.map(String).includes(input.value)) input.checked = true;
    }
    this.apply(variant);
  }

  apply(variant) {
    if (!variant) {
      this.button.disabled = true;
      this.label.textContent = this.button.dataset.unavailable
        || 'That option is not available';
      return;
    }

    this.idField.value = variant.id;
    this.button.disabled = !variant.available;
    this.label.textContent = variant.available ? 'Add to basket' : 'Sold out';

    if (this.priceEl && variant.price > 0) {
      this.priceEl.textContent = money(variant.price, this.dataset.moneyFormat);
    }
    if (this.compareEl) {
      const show = variant.compare_at_price > variant.price;
      this.compareEl.hidden = !show;
      if (show) this.compareEl.textContent = money(variant.compare_at_price, this.dataset.moneyFormat);
    }

    // Keep the address bar in step without adding a history entry per click.
    const url = new URL(location.href);
    url.searchParams.set('variant', variant.id);
    history.replaceState({}, '', url);

    if (variant.featured_image?.src) {
      document.querySelector('[data-gallery-main]')?.setAttribute('src', variant.featured_image.src);
    }
  }

  bumpQty(delta) {
    const input = this.querySelector('.qty__input');
    if (!input) return;
    const next = Math.max(1, (Number(input.value) || 1) + delta);
    input.value = String(next);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }

  async onSubmit(ev) {
    ev.preventDefault();
    if (this.button.disabled) return;

    this.errorEl.hidden = true;
    this.button.classList.add('is-busy');
    const previous = this.label.textContent;
    this.label.textContent = 'Adding';

    try {
      const body = new FormData(this.form);
      body.append('sections', 'cart-drawer');
      const res = await fetch('/cart/add.js', {
        method: 'POST', body, headers: { Accept: 'application/json' },
      });
      const data = await res.json();

      if (!res.ok) throw new Error(data.description || data.message || 'Could not add that.');

      this.label.textContent = 'In your basket';
      document.dispatchEvent(new CustomEvent('cart:updated', { detail: data }));
      setTimeout(() => { this.label.textContent = previous; }, 1800);
    } catch (err) {
      this.errorEl.textContent = err.message;
      this.errorEl.hidden = false;
      this.label.textContent = previous;
    } finally {
      this.button.classList.remove('is-busy');
    }
  }
}

if (!customElements.get('product-form')) {
  customElements.define('product-form', ProductForm);
}

/* Quick-add forms on product cards post the same way, without leaving the grid. */
document.addEventListener('submit', async (ev) => {
  const form = ev.target.closest('[data-quick-add]');
  if (!form) return;
  ev.preventDefault();
  const btn = form.querySelector('button');
  const span = btn?.querySelector('span');
  const previous = span?.textContent;
  if (span) span.textContent = 'Adding';
  try {
    const res = await fetch('/cart/add.js', {
      method: 'POST', body: new FormData(form), headers: { Accept: 'application/json' },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.description || 'Could not add that.');
    if (span) span.textContent = 'Added';
    document.dispatchEvent(new CustomEvent('cart:updated', { detail: data }));
  } catch {
    if (span) span.textContent = 'Try again';
  } finally {
    setTimeout(() => { if (span) span.textContent = previous; }, 1800);
  }
});
