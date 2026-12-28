/* collection-filters.js — sorting without a full page reload.
 * The URL stays authoritative, so a sorted view is shareable and the back button
 * works; this just avoids repainting the whole page for it. */

async function load(url, grid) {
  grid?.classList.add('is-loading');
  try {
    const res = await fetch(url, { headers: { 'X-Requested-With': 'fetch' } });
    if (!res.ok) throw new Error(String(res.status));
    const doc = new DOMParser().parseFromString(await res.text(), 'text/html');

    const freshGrid = doc.querySelector('[data-collection-grid]');
    const freshCount = doc.querySelector('.collection__count');
    if (freshGrid && grid) grid.replaceWith(freshGrid);
    if (freshCount) document.querySelector('.collection__count')?.replaceWith(freshCount);

    const pager = doc.querySelector('.pager');
    const current = document.querySelector('.pager');
    if (pager && current) current.replaceWith(pager);
    else if (!pager && current) current.remove();

    history.pushState({}, '', url);
    document.dispatchEvent(new CustomEvent('castle:content-added'));
  } catch {
    window.location.assign(url);     // fall back to a normal navigation
  } finally {
    document.querySelector('[data-collection-grid]')?.classList.remove('is-loading');
  }
}

function boot() {
  const form = document.querySelector('[data-sort-form]');
  if (!form) return;

  form.addEventListener('change', () => {
    const select = form.querySelector('[name="sort_by"]');
    const url = new URL(location.href);
    url.searchParams.set('sort_by', select.value);
    url.searchParams.delete('page');
    load(url.toString(), document.querySelector('[data-collection-grid]'));
  });

  document.addEventListener('click', (ev) => {
    const link = ev.target.closest('.pager a');
    if (!link) return;
    ev.preventDefault();
    load(link.href, document.querySelector('[data-collection-grid]'));
    document.querySelector('.collection__head')?.scrollIntoView({ block: 'start' });
  });

  window.addEventListener('popstate', () =>
    load(location.href, document.querySelector('[data-collection-grid]')));
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot, { once: true });
} else { boot(); }
