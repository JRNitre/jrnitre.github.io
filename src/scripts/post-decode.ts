let observer: IntersectionObserver | undefined;
const symbols = '0123456789ABCDEF+*?#%';

// Segment graphemes so combining marks and emoji resolve as a single character.
function decode(link: HTMLAnchorElement, delay: number) {
  const title = link.textContent ?? '';
  const parts = new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(title);
  const glyphs: HTMLSpanElement[] = [];
  const fragment = document.createDocumentFragment();
  for (const { segment } of parts) {
    if (!/[\p{Letter}\p{Number}]/u.test(segment)) {
      fragment.append(segment);
      continue;
    }
    const span = document.createElement('span');
    span.textContent = segment;
    span.className = 'decoding';
    glyphs.push(span);
    fragment.append(span);
  }
  if (!glyphs.length) return;
  link.setAttribute('aria-label', title);
  link.replaceChildren(fragment);
  const start = performance.now() + delay;
  let previous = -1;
  function update(now: number) {
    if (!link.isConnected) return;
    const elapsed = Math.max(0, now - start);
    const tick = Math.floor(elapsed / 55);
    const duration = Math.min(640, 220 + glyphs.length * 32);
    if (elapsed >= duration || link.matches(':focus, :hover')) {
      link.textContent = title;
      link.removeAttribute('aria-label');
      return;
    }
    if (tick !== previous) {
      previous = tick;
      glyphs.forEach((span, i) => {
        if (elapsed >= duration * (i + 1) / glyphs.length) span.className = '';
        else span.dataset.symbol = symbols[(i * 7 + tick * 11) % symbols.length];
      });
    }
    requestAnimationFrame(update);
  }
  update(performance.now());
}

export function initPostDecode() {
  observer?.disconnect();
  const links = document.querySelectorAll<HTMLAnchorElement>('[data-view="home"] .post-grid .title');
  if (!links.length || !Intl.Segmenter || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  observer = new IntersectionObserver((entries, current) => {
    let row = 0;
    for (const entry of entries) {
      if (!entry.isIntersecting) continue;
      current.unobserve(entry.target);
      decode(entry.target as HTMLAnchorElement, Math.min(row++, 4) * 65);
    }
  });
  links.forEach((link) => observer!.observe(link));
}
