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
  function mobile(open: boolean) {
    menu.hidden = !open;
    toggle.setAttribute('aria-expanded', String(open));
  }
  function search(open: boolean) {
    mobile(false);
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
  toggle.onclick = () => mobile(menu.hidden);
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
  const brief = nav.querySelector<HTMLButtonElement>('.brief');
  if (!brief) return;
  const pct = brief.querySelector('#pct')!;
  let last = scrollY;
  const expand = () => nav.classList.remove('compact');
  brief.onclick = expand;
  nav.onpointerenter = (e) => {
    if (e.pointerType === 'mouse') expand();
  };
  nav.addEventListener('focusin', expand);
  window.addEventListener(
    'scroll',
    () => {
      pct.textContent = Math.round(readingRatio() * 100) + '%';
      if (searching() || !menu.hidden) return;
      if (scrollY < 160 || scrollY < last - 4) expand();
      else if (scrollY > 260 && scrollY > last && !nav.matches(':hover,:focus-within'))
        nav.classList.add('compact');
      if (Math.abs(scrollY - last) > 4) last = scrollY;
    },
    { passive: true, signal }
  );
}
