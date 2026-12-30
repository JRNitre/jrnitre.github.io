import { EN, UI, LOCALE, MENU_TEXT, type MenuLanguage, type MenuTextKey } from '../config/ui';
import { initIslandSearch } from './island-search';
import { readingRatio } from './progress';

let lifetime: AbortController | undefined;
let preferredMenuLanguage: MenuLanguage = LOCALE.lang;
const menuLanguageKey = 'blog-menu-language';

function isMenuLanguage(value: string | null | undefined): value is MenuLanguage {
  return typeof value === 'string' && Object.hasOwn(MENU_TEXT, value);
}

// Swup clones the incoming header. Carry over the rendered widths, including
// any in-flight search or page transition, before the old nodes disappear.
export function prepareIslandTransition(incoming?: Document) {
  const current = document.querySelector<HTMLElement>('#top');
  const next = incoming?.querySelector<HTMLElement>('#top');
  if (!current || !next || matchMedia('(prefers-reduced-motion: reduce)').matches) return;

  // Swup replaces the links, so seed their starting styles from the outgoing page.
  const previous = current.querySelector('.mainlinks a[aria-current]')?.getAttribute('href');
  for (const link of next.querySelectorAll('.mainlinks a')) {
    const wasActive = link.getAttribute('href') === previous;
    const active = link.hasAttribute('aria-current');
    link.toggleAttribute('data-entering', active && !wasActive);
    link.toggleAttribute('data-leaving', !active && wasActive);
  }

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
  const menu = root.querySelector<HTMLElement>('#header-menu')!;
  const toggle = nav.querySelector<HTMLButtonElement>('.hamb')!;
  const more = nav.querySelector<HTMLButtonElement>('.more');
  const languageButtons = menu.querySelectorAll<HTMLButtonElement>('[data-menu-language]');
  const searching = () => root.classList.contains('searching');
  let menuText = MENU_TEXT[preferredMenuLanguage];
  let menuToggle: HTMLButtonElement | undefined;

  function updateLogoLabel() {
    logo.setAttribute('aria-label', searching() ? menuText.exitSearch : menuText.home);
  }
  function applyLanguage(language: MenuLanguage) {
    const english = language === 'en';
    const shell = document.querySelector<HTMLElement>('#swup-shell');
    if (shell?.dataset.enTitle) {
      document.title = english ? shell.dataset.enTitle : shell.dataset.zhTitle!;
    }
    // Keep rendered Markdown intact when switching between independent translations.
    for (const scope of document.querySelectorAll<HTMLElement>('[data-language-scope]')) {
      scope.lang = language;
      for (const variant of scope.querySelectorAll<HTMLElement>('[data-language-variant]')) {
        variant.hidden = variant.lang !== language;
      }
    }
    for (const image of document.querySelectorAll<HTMLImageElement>('img[data-en-alt]')) {
      image.dataset.zhAlt ??= image.alt;
      image.alt = english ? image.dataset.enAlt! : image.dataset.zhAlt;
    }
    const feed = document.querySelector<HTMLElement>('[data-archive]');
    if (feed) {
      feed.lang = language;
      feed.dispatchEvent(new Event('languagechange'));
    }
    for (const label of document.querySelectorAll<HTMLElement>('[data-en]')) {
      label.dataset.zh ??= label.textContent ?? '';
      label.textContent = english ? label.dataset.en! : label.dataset.zh;
      label.lang = language;
    }
    for (const element of document.querySelectorAll<HTMLElement>('[data-en-label]')) {
      element.dataset.zhLabel ??= element.getAttribute('aria-label') ?? '';
      element.setAttribute('aria-label', english ? element.dataset.enLabel! : element.dataset.zhLabel);
    }
    const rss = document.querySelector<HTMLLinkElement>('link[type="application/rss+xml"]');
    if (rss) rss.title = english ? EN.rss : UI.about.feedLink;
    field.placeholder = english ? EN.search.placeholder : UI.island.placeholder;
    root.lang = language;
    menuText = MENU_TEXT[language];
    nav.lang = menu.lang = language;
    nav.setAttribute('aria-label', menuText.navigation);
    more?.setAttribute('aria-label', menuText.more);
    updateLogoLabel();
    for (const label of root.querySelectorAll<HTMLElement>('[data-menu-text]')) {
      const key = label.dataset.menuText as MenuTextKey;
      label.textContent = menuText[key];
    }
    for (const button of languageButtons) {
      button.setAttribute('aria-pressed', String(button.dataset.menuLanguage === language));
    }
  }
  function setMenu(nextToggle?: HTMLButtonElement) {
    menuToggle?.setAttribute('aria-expanded', 'false');
    menuToggle = nextToggle;
    menu.hidden = !menuToggle;
    menuToggle?.setAttribute('aria-expanded', 'true');
    const percent = menu.querySelector('#pct');
    if (menuToggle && percent) percent.textContent = Math.round(readingRatio() * 100) + '%';
  }
  function search(open: boolean) {
    setMenu();
    if (open && searching()) {
      field.focus({ preventScroll: true });
      return;
    }
    root.classList.toggle('searching', open);
    trigger.setAttribute('aria-expanded', String(open));
    updateLogoLabel();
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
  try {
    const savedLanguage = localStorage.getItem(menuLanguageKey);
    if (isMenuLanguage(savedLanguage)) preferredMenuLanguage = savedLanguage;
  } catch {
    // The in-memory choice still applies across Swup visits when storage is blocked.
  }
  applyLanguage(preferredMenuLanguage);
  for (const button of languageButtons) {
    button.addEventListener('click', () => {
      const language = button.dataset.menuLanguage;
      if (!isMenuLanguage(language)) return;
      preferredMenuLanguage = language;
      try {
        localStorage.setItem(menuLanguageKey, language);
      } catch {
        // Keep the choice for the lifetime of this page.
      }
      applyLanguage(language);
      const focus = menuToggle;
      setMenu();
      focus?.focus();
    }, { signal });
  }
  for (const button of nav.querySelectorAll<HTMLButtonElement>('button[aria-controls="header-menu"]')) {
    button.onclick = (event) => {
      setMenu(menuToggle === button ? undefined : button);
      if (menuToggle && event.detail === 0) {
        menu.querySelector<HTMLElement>(button === more ? '[data-menu-language]' : '.destinations a')?.focus();
      }
    };
  }
  root.addEventListener('focusout', (event) => {
    const next = event.relatedTarget;
    if (menuToggle && next instanceof Node && next !== menuToggle && !menu.contains(next)) setMenu();
  }, { signal });
  window.addEventListener('resize', () => {
    if (menuToggle && !menuToggle.getClientRects().length) setMenu();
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
      if (searching() && (!root.contains(e.target) || e.target.closest('#results a'))) search(false);
      if (menuToggle && !menuToggle.contains(e.target) && (!menu.contains(e.target) || e.target.closest('a'))) {
        setMenu();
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
      } else if (e.key === 'Escape') {
        if (searching()) {
          search(false);
          trigger.focus();
        } else if (menuToggle) {
          const focus = menuToggle;
          setMenu();
          focus.focus();
        }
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
    copy.querySelector('span')!.textContent = menuText.copyLink;
    share.querySelector('span')!.textContent = menuText.share;
    const label = button.querySelector('span')!;
    label.textContent = text;
    clearTimeout(feedback);
    feedback = window.setTimeout(() => {
      label.textContent = button === copy ? menuText.copyLink : menuText.share;
    }, 1600);
  };
  signal.addEventListener('abort', () => clearTimeout(feedback));
  copy.onclick = async () => {
    try {
      await navigator.clipboard.writeText(articleUrl());
      notify(copy, menuText.copied);
    } catch {
      notify(copy, menuText.copyFailed);
    }
  };
  if (typeof navigator.share === 'function') {
    share.hidden = false;
    share.onclick = async () => {
      try {
        await navigator.share({ title: heading.dataset.readingTitle, url: articleUrl() });
        setMenu();
        toggle.focus();
      } catch (error) {
        if (!(error instanceof DOMException && error.name === 'AbortError')) {
          notify(share, menuText.shareFailed);
        }
      }
    };
  }
  menu.querySelector<HTMLButtonElement>('[data-top]')!.onclick = () => {
    setMenu();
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
