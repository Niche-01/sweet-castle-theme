/* lightbox.js — full-size images, keyboard navigable, no dependency. */

let box = null, items = [], index = 0, lastFocus = null;

function ensure() {
  if (box) return box;
  box = document.createElement('div');
  box.className = 'lightbox';
  box.hidden = true;
  box.innerHTML = `
    <button class="lightbox__close" type="button" data-lb-close aria-label="Close">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
           stroke-linecap="round" width="26" height="26" aria-hidden="true">
        <path d="M6 6l12 12M18 6 6 18"/></svg>
    </button>
    <button class="lightbox__nav lightbox__nav--prev" type="button" data-lb-prev
            aria-label="Previous">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
           stroke-linecap="round" stroke-linejoin="round" width="26" height="26" aria-hidden="true">
        <path d="M20 12H5"/><path d="m11 6-6 6 6 6"/></svg>
    </button>
    <figure class="lightbox__figure" role="dialog" aria-modal="true" aria-label="Image">
      <img class="lightbox__img" alt="">
    </figure>
    <button class="lightbox__nav lightbox__nav--next" type="button" data-lb-next
            aria-label="Next">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"
           stroke-linecap="round" stroke-linejoin="round" width="26" height="26" aria-hidden="true">
        <path d="M4 12h15"/><path d="m13 6 6 6-6 6"/></svg>
    </button>`;
  document.body.append(box);

  box.addEventListener('click', (ev) => {
    if (ev.target.closest('[data-lb-close]') || ev.target === box) close();
    else if (ev.target.closest('[data-lb-prev]')) step(-1);
    else if (ev.target.closest('[data-lb-next]')) step(1);
  });
  return box;
}

function show() {
  const link = items[index];
  const img = box.querySelector('.lightbox__img');
  img.src = link.getAttribute('href');
  img.alt = link.querySelector('img')?.alt || '';
  const many = items.length > 1;
  box.querySelector('[data-lb-prev]').hidden = !many;
  box.querySelector('[data-lb-next]').hidden = !many;
}

function step(delta) {
  index = (index + delta + items.length) % items.length;
  show();
}

function onKey(ev) {
  if (ev.key === 'Escape') close();
  else if (ev.key === 'ArrowLeft') step(-1);
  else if (ev.key === 'ArrowRight') step(1);
}

function open(link) {
  const group = link.closest('[data-lightbox-group]') || document;
  items = [...group.querySelectorAll('[data-lightbox]')];
  index = Math.max(0, items.indexOf(link));
  ensure();
  lastFocus = document.activeElement;
  box.hidden = false;
  requestAnimationFrame(() => box.classList.add('is-open'));
  document.body.style.overflow = 'hidden';
  document.addEventListener('keydown', onKey);
  show();
  box.querySelector('[data-lb-close]').focus();
}

function close() {
  if (!box) return;
  box.classList.remove('is-open');
  document.body.style.overflow = '';
  document.removeEventListener('keydown', onKey);
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const done = () => { box.hidden = true; };
  if (reduced) done(); else setTimeout(done, 240);
  lastFocus?.focus();
}

document.addEventListener('click', (ev) => {
  const link = ev.target.closest('[data-lightbox]');
  if (!link) return;
  ev.preventDefault();
  open(link);
});

/* Product gallery thumbnails swap the main image and keep the zoom link in step. */
document.addEventListener('click', (ev) => {
  const thumb = ev.target.closest('[data-gallery-thumb]');
  if (!thumb) return;
  const main = document.querySelector('[data-gallery-main]');
  const zoom = document.querySelector('.product__zoom');
  if (main) main.src = thumb.dataset.galleryThumb;
  if (zoom) zoom.setAttribute('href', thumb.dataset.galleryFull);
  for (const t of document.querySelectorAll('[data-gallery-thumb]')) {
    t.classList.toggle('is-active', t === thumb);
  }
});
