/** Keep chapter highlighting, the navigation title and the mobile panel in sync. */
/**
 * A heading becomes current once its top passes this line: below the header and
 * mobile TOC bar (130px), or the upper 30% of the viewport on tall screens.
 */
const activeLine = () => Math.max(130, window.innerHeight * 0.3);

let cleanup: (() => void) | undefined;

const pad = (n: number) => String(n).padStart(2, '0');

export function initToc(): void {
  cleanup?.();
  cleanup = undefined;

  const root = document.querySelector<HTMLElement>('[data-toc]');
  if (!root) return;

  // Measure only on layout changes. CSS sticky handles scrolling and viewport height.
  const size = new ResizeObserver(([entry]) => {
    const height = entry.borderBoxSize?.[0]?.blockSize ?? root.offsetHeight;
    root.style.setProperty('--toc-height', `${height}px`);
  });
  size.observe(root, { box: 'border-box' });

  const heading = document.querySelector<HTMLElement>('[data-reading-title]');
  const total = Number(root.dataset.total) || 0;
  const links = [...root.querySelectorAll<HTMLAnchorElement>('[data-toc-link]')];
  const chapterLinks = links.filter((a) => !a.classList.contains('sub'));
  const targets = links
    .map((a) => ({ link: a, el: document.getElementById(a.dataset.tocLink ?? '') }))
    .filter((t): t is { link: HTMLAnchorElement; el: HTMLElement } => t.el !== null);
  const toggle = root.querySelector<HTMLButtonElement>('[data-toc-toggle]');
  const panel = root.querySelector<HTMLElement>('[data-toc-panel]');
  const revisions = panel?.querySelector<HTMLButtonElement>('[data-revisions-toggle]');
  const toggleRevisions = () => {
    if (revisions) revisions.setAttribute('aria-expanded', String(revisions.getAttribute('aria-expanded') !== 'true'));
  };
  revisions?.addEventListener('click', toggleRevisions);
  const currentLabel = root.querySelector<HTMLElement>('[data-toc-current]');
  const counts = root.querySelectorAll<HTMLElement>('[data-toc-count]');
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  let frame = 0;
  const update = () => {
    frame = 0;
    let active: (typeof targets)[number] | undefined;
    const line = activeLine();
    for (const t of targets) {
      if (t.el.getBoundingClientRect().top - line <= 1) active = t;
      else break;
    }
    if (heading) {
      const label = active?.link.querySelector('span')?.textContent || heading.dataset.readingTitle || '';
      if (heading.textContent !== label) heading.textContent = label;
    }
    active ??= targets[0];
    const chapterNo = Number(active?.link.dataset.chapter) || 1;

    for (const link of links) {
      const isActive = link === active?.link || (link.classList.contains('sub') ? false : Number(link.dataset.chapter) === chapterNo);
      link.classList.toggle('on', isActive);
      link.classList.toggle('done', Number(link.dataset.chapter) < chapterNo);
      if (isActive) link.setAttribute('aria-current', 'true');
      else link.removeAttribute('aria-current');
    }

    const chapterLink = chapterLinks.find((a) => Number(a.dataset.chapter) === chapterNo);
    const title = chapterLink?.querySelector('span')?.textContent ?? '';
    if (currentLabel) currentLabel.textContent = `${pad(chapterNo)} · ${title}`;
    counts.forEach((c) => (c.textContent = `${chapterNo} / ${total}`));
  };
  const onScroll = () => {
    if (!frame) frame = requestAnimationFrame(update);
  };

  /** Matches the .closing fold animation in ChapterToc.astro. */
  const FOLD_MS = 150;
  let foldTimer = 0;
  const isOpen = () => !!panel?.classList.contains('open') && !panel.classList.contains('closing');
  const setOpen = (open: boolean, restoreFocus = false) => {
    if (!toggle || !panel) return;
    window.clearTimeout(foldTimer);
    panel.classList.remove('closing');
    if (open) panel.classList.add('open');
    else if (panel.classList.contains('open')) {
      // The desktop column is always visible; only the mobile panel folds.
      if (reduceMotion.matches || window.innerWidth >= 1024) panel.classList.remove('open');
      else {
        panel.classList.add('closing');
        foldTimer = window.setTimeout(() => panel.classList.remove('open', 'closing'), FOLD_MS);
      }
    }
    toggle.setAttribute('aria-expanded', String(open));
    if (!open && restoreFocus) toggle.focus();
  };
  const onToggle = () => setOpen(!isOpen());
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && isOpen()) setOpen(false, true);
  };

  const onLinkClick = (e: Event) => {
    const link = (e.target as Element).closest<HTMLAnchorElement>('[data-toc-link]');
    if (!link) return;
    const target = document.getElementById(link.dataset.tocLink ?? '');
    if (!target) return;
    e.preventDefault();
    setOpen(false);
    target.scrollIntoView({ behavior: reduceMotion.matches ? 'auto' : 'smooth', block: 'start' });
    history.replaceState(history.state, '', `#${encodeURIComponent(link.dataset.tocLink ?? '')}`);
  };

  if (targets.length) {
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll, { passive: true });
  }
  toggle?.addEventListener('click', onToggle);
  document.addEventListener('keydown', onKey);
  root.addEventListener('click', onLinkClick);

  cleanup = () => {
    size.disconnect();
    revisions?.removeEventListener('click', toggleRevisions);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('resize', onScroll);
    toggle?.removeEventListener('click', onToggle);
    document.removeEventListener('keydown', onKey);
    root.removeEventListener('click', onLinkClick);
    if (frame) cancelAnimationFrame(frame);
    window.clearTimeout(foldTimer);
  };
}
