import { UI } from '../config/ui';
import { initIslandSearch } from './island-search';
import { readingRatio } from './progress';

let lifetime: AbortController | undefined;

// Swup clones the incoming header. Carry over the rendered widths, including
// any in-flight search or page transition, before the old nodes disappear.
export function prepareIslandTransition(incoming?: Document) {
  const current = document.querySelector<HTMLElement>('#top');
  const next = incoming?.querySelector<HTMLElement>('#top');
  if (!current || !next || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  const finder = current.querySelector<HTMLElement>('.finder');
  if (!finder) return;
  if (!current.matches('.reading, .searching') && !next.matches('.reading') &&
      !current.getAnimations().length && !finder.getAnimations().length) return;
  next.dataset.morph = '';
  next.style.setProperty('--previous-width', current.getBoundingClientRect().width + 'px');
  next.style.setProperty('--previous-finder', finder.getBoundingClientRect().width + 'px');
}

// Swup replaces both the navigation and page contents on every visit.
export function initIsland() {
  lifetime?.abort();
  lifetime = new AbortController();
  const { signal } = lifetime;
  const root = document.querySelector<HTMLElement>('#top')!;
  const nav = root.querySelector('nav')!;
  const logo = root.querySelector<HTMLAnchorElement>('.identity')!;
  const trigger = root.querySelector<HTMLButtonElement>('[data-search]')!;
  const field = root.querySelector<HTMLInputElement>('#query')!;
  const searchPanel = initIslandSearch(root, signal);
  const menu = root.querySelector<HTMLElement>('#mobile-links')!;
  const toggle = root.querySelector<HTMLButtonElement>('.hamb')!;
  function setMenu(open: boolean) {
    menu.hidden = !open;
    const percent = menu.querySelector('#pct');
    if (open && percent) percent.textContent = Math.round(readingRatio() * 100) + '%';
    toggle.setAttribute('aria-expanded', String(open));
  }
  function search(open: boolean) {
    setMenu(false);
    if (open && searching()) {
      field.focus({ preventScroll: true });
      return;
    }
    root.classList.toggle('searching', open);
    trigger.setAttribute('aria-expanded', String(open));
    logo.setAttribute('aria-label', open ? UI.island.exit : UI.island.home);
    nav
      .querySelectorAll<HTMLElement>(':scope > :not(.identity)')
      .forEach((item) => (item.inert = open));
    if (open) {
      searchPanel.update();
      field.focus({ preventScroll: true });
    } else {
      searchPanel.reset();
    }
  }
  const searching = () => root.classList.contains('searching');
  toggle.onclick = (event) => {
    setMenu(menu.hidden);
    if (!menu.hidden && event.detail === 0) menu.querySelector('a')?.focus();
  };
  root.addEventListener('focusout', (event) => {
    if (event.relatedTarget instanceof Node && !root.contains(event.relatedTarget)) setMenu(false);
  }, { signal });
  trigger.onclick = () => search(true);
  root.querySelector<HTMLButtonElement>('[data-act=clear]')!.onclick = () => {
    search(false);
    trigger.focus();
  };
  logo.onclick = (e) => {
    if (searching()) {
      e.preventDefault();
      e.stopPropagation();
      search(false);
    }
  };
  document.addEventListener(
    'click',
    (e) => {
      if (!(e.target instanceof Element)) return;
      if (!root.contains(e.target) || e.target.closest('#results a,#mobile-links a')) {
        if (searching() || !menu.hidden) search(false);
      }
    },
    { signal }
  );
  document.addEventListener(
    'keydown',
    (e) => {
      if (e.isComposing || document.querySelector('dialog[open],.pswp--open')) return;
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        search(true);
      } else if (e.key === 'Escape' && (searching() || !menu.hidden)) {
        const focus = searching() ? trigger : toggle;
        search(false);
        focus.focus();
      }
    },
    { signal }
  );

  document.querySelector('.crane')?.addEventListener(
    'click',
    (e) => {
      (e.currentTarget as Element).getAnimations({ subtree: true }).forEach((a) => {
        a.currentTime = 0;
        a.play();
      });
    },
    { signal }
  );
  const signature = document.querySelector('.article-mark .signature');
  if (signature) {
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        signature.classList.add('draw');
        observer.disconnect();
      }
    });
    observer.observe(signature);
    signal.addEventListener('abort', () => observer.disconnect());
  }
  const heading = nav.querySelector<HTMLElement>('[data-reading-title]');
  if (!heading) return;

  // Measure unclipped text, even while search or an animation narrows the slot.
  // The TOC replaces this text as the reader crosses chapter boundaries.
  const measureTitle = () => {
    const range = document.createRange();
    range.selectNodeContents(heading);
    root.style.setProperty('--title-width', Math.ceil(range.getBoundingClientRect().width) + 'px');
  };
  measureTitle();
  const titles = new MutationObserver(measureTitle);
  titles.observe(heading, { childList: true, characterData: true, subtree: true });
  signal.addEventListener('abort', () => titles.disconnect());
  document.fonts.addEventListener('loadingdone', measureTitle, { signal });

  const copy = menu.querySelector<HTMLButtonElement>('[data-copy-article]')!;
  const share = menu.querySelector<HTMLButtonElement>('[data-share]')!;
  const articleUrl = () => location.href.split('#')[0];
  let feedback = 0;
  const notify = (button: HTMLButtonElement, text: string) => {
    copy.querySelector('span')!.textContent = UI.post.copyLink;
    share.querySelector('span')!.textContent = UI.island.share;
    const label = button.querySelector('span')!;
    label.textContent = text;
    clearTimeout(feedback);
    feedback = window.setTimeout(() => {
      label.textContent = button === copy ? UI.post.copyLink : UI.island.share;
    }, 1600);
  };
  signal.addEventListener('abort', () => clearTimeout(feedback));
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(articleUrl());
      notify(copy, UI.post.copied);
    } catch {
      notify(copy, UI.post.copyFailed);
    }
  };
  if (typeof navigator.share === 'function') {
    share.hidden = false;
    share.onclick = async () => {
      try {
        await navigator.share({ title: heading.dataset.readingTitle, url: articleUrl() });
        setMenu(false);
        toggle.focus();
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          notify(share, UI.island.shareFailed);
        }
      }
    };
  }
  menu.querySelector<HTMLButtonElement>('[data-top]')!.onclick = () => {
    setMenu(false);
    toggle.focus();
    history.replaceState(history.state, '', location.pathname + location.search);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
    const title = document.querySelector<HTMLElement>('#main h1');
    if (title) {
      title.tabIndex = -1;
      title.focus({ preventScroll: true });
    }
  };
}
