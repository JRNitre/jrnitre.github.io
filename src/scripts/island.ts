import { UI } from '../config/ui';
import { matchPosts, searchPosts, urlOf, type SearchPost } from '../lib/search';
import { readingRatio } from './progress';

let lifetime: AbortController | undefined;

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
  const results = root.querySelector<HTMLElement>('#results')!;
  const menu = root.querySelector<HTMLElement>('#mobile-links')!;
  const toggle = root.querySelector<HTMLButtonElement>('.hamb')!;
  const posts: SearchPost[] = JSON.parse(root.dataset.posts!);
  let pending: AbortController | undefined;
  let timer = 0;
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  signal.addEventListener('abort', cancel);

  function render(hits: SearchPost[]) {
    results.replaceChildren(
      ...hits.slice(0, 30).map((post) => {
        const link = document.createElement('a');
        link.href = urlOf(post);
        link.textContent = post.title;
        const detail = document.createElement('small');
        detail.textContent = post.section || post.category;
        link.append(detail);
        return link;
      })
    );
    if (!hits.length) results.textContent = UI.island.empty;
  }

  field.oninput = () => {
    cancel();
    const term = field.value.trim();
    if (!term) return render(posts);
    render(matchPosts(posts, term, []));
    const request = (pending = new AbortController());
    timer = window.setTimeout(async () => {
      try {
        const hits = await searchPosts(posts, term, request.signal);
        if (!request.signal.aborted) render(hits);
      } catch {
        if (!request.signal.aborted) render(matchPosts(posts, term, []));
      }
    }, 120);
  };
  field.onkeydown = (e) => {
    if (e.key === 'Enter' && !e.isComposing) results.querySelector('a')?.click();
  };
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
    cancel();
    root.classList.toggle('searching', open);
    trigger.setAttribute('aria-expanded', String(open));
    logo.setAttribute('aria-label', open ? UI.island.exit : UI.island.home);
    nav
      .querySelectorAll<HTMLElement>(':scope > :not(.identity)')
      .forEach((item) => (item.inert = open));
    if (open) {
      if (!field.value) render(posts);
      field.focus({ preventScroll: true });
    } else {
      field.value = '';
      results.replaceChildren();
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
