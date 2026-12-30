import { EN, englishTopic, UI } from '../config/ui';
import {
  excerptText, matchesField, matchPosts, searchPosts, urlOf,
  type SearchPost,
} from '../lib/search';
import { toPathSegment } from '../lib/utils/path';

function highlight(container: HTMLElement, text: string, term: string) {
  if (!term) {
    container.textContent = text;
    return;
  }
  const words = term.split(/\s+/).map(word => word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const pattern = new RegExp('(' + words.join('|') + ')', 'giu');
  text.split(pattern).forEach((part, i) => {
    if (i % 2 === 0) container.append(part);
    else {
      const mark = document.createElement('mark');
      mark.textContent = part;
      container.append(mark);
    }
  });
}

type Match = keyof typeof UI.search.matched;

function badge(kind: Match, english: boolean) {
  const label = document.createElement('small');
  label.className = 'match-kind';
  label.textContent = (english ? EN.search : UI.search).matched[kind];
  return label;
}

function articleLink(post: SearchPost, term: string, english: boolean, kind?: Match) {
  const link = document.createElement('a');
  link.href = urlOf(post);
  const title = document.createElement('strong');
  highlight(title, post.title, term);
  const detail = document.createElement('small');
  const category = english ? englishTopic(post.category) : post.category;
  const labels = [category, ...post.tags.map(name => '#' + (english ? englishTopic(name) : name))];
  highlight(detail, post.section ? category + ' › ' + post.section : labels.join(' · '), term);
  if (kind) link.append(badge(kind, english));
  link.append(title, detail);

  if (post.excerpt || kind === 'description') {
    const snippet = document.createElement('span');
    const text = post.excerpt ? excerptText(post.excerpt) : post.description;
    const at = text.toLowerCase().indexOf(term.toLowerCase().split(/\s+/)[0]);
    const start = at > 48 ? at - 32 : 0;
    const end = Math.max(start + 96, at + term.length);
    const context = text.slice(start, end).trim();
    highlight(snippet, (start ? '…' : '') + context + (end < text.length ? '…' : ''), term);
    link.append(snippet);
  }
  return link;
}

function archiveLinks(posts: SearchPost[], scope: 'category' | 'tag', term: string, english: boolean) {
  const items = new Map<string, { name: string; count: number }>();
  const q = term.toLowerCase();
  for (const post of posts) {
    const names = scope === 'tag' ? post.tags : [post.category];
    const ids = scope === 'tag' ? post.tagIds : [post.categoryId];
    names.forEach((original, i) => {
      const name = english ? englishTopic(original) : original;
      const id = ids?.[i];
      if (!id || !(name.toLowerCase().includes(q) || id.toLowerCase().includes(q))) return;
      items.set(id, { name, count: (items.get(id)?.count ?? 0) + 1 });
    });
  }
  return Array.from(items, ([id, { name, count }]) => {
    const link = document.createElement('a');
    link.href = '/archive/' + scope + '/' + toPathSegment(id) + '/';
    link.className = 'archive-match';
    const label = document.createElement('strong');
    highlight(label, (scope === 'tag' ? '#' : '') + name, term);
    const detail = document.createElement('small');
    detail.textContent = english ? EN.count(count) : UI.count.posts(count);
    link.append(badge(scope, english), label, detail);
    return link;
  });
}

export function initIslandSearch(root: HTMLElement, signal: AbortSignal) {
  const field = root.querySelector<HTMLInputElement>('#query')!;
  const results = root.querySelector<HTMLElement>('#results')!;
  const posts: SearchPost[] = JSON.parse(root.dataset.posts!);
  let pending: AbortController | undefined;
  let timer = 0;
  function cancel() {
    clearTimeout(timer);
    pending?.abort();
  }
  signal.addEventListener('abort', cancel);

  function update() {
    cancel();
    const english = root.lang === 'en';
    const query = field.value.trim();
    const tagsOnly = query.startsWith('#');
    const term = tagsOnly ? query.slice(1).trim() : query;
    const q = term.toLowerCase();
    const initial = term ? matchPosts(posts, term, [], tagsOnly ? 'tag' : 'all') : [];
    const archives = !query ? [] : [
      ...(!tagsOnly ? archiveLinks(posts, 'category', term, english) : []),
      ...archiveLinks(posts, 'tag', term, english),
    ];

    const render = (passages: SearchPost[], status = '') => {
      // A metadata result may already have keyboard focus when Pagefind finishes.
      const focused = document.activeElement;
      const href = focused instanceof HTMLAnchorElement && results.contains(focused) ? focused.href : null;
      const entries: HTMLAnchorElement[] = [];
      if (!query) entries.push(...posts.slice(0, 5).map(post => articleLink(post, '', english)));
      const related: HTMLAnchorElement[] = [];
      const remaining = new Map(passages.map(post => [urlOf(post), post]));
      for (const post of initial) {
        const kind = tagsOnly ? 'tag' : matchesField(post, 'title', q) ? 'title'
          : matchesField(post, 'category', q) ? 'category'
          : matchesField(post, 'tag', q) ? 'tag' : 'description';
        const url = urlOf(post);
        const row = articleLink(remaining.get(url) ?? post, term, english, kind);
        if (kind === 'title') entries.push(row);
        else related.push(row);
        remaining.delete(url);
      }
      entries.push(...archives, ...related);
      // Keep a chapter alongside the article only when it goes somewhere different.
      for (const post of remaining.values()) entries.push(articleLink(post, term, english, 'body'));
      results.replaceChildren(...entries);
      if (status || !results.childElementCount) {
        const message = document.createElement('p');
        message.textContent = status || (english ? EN.search.empty : UI.island.empty);
        results.append(message);
      }
      if (href) (entries.find(link => link.href === href) ?? field).focus();
      else results.scrollTop = 0;
    };
    if (!term || tagsOnly) return render([]);

    render([], english ? EN.search.searching : UI.search.searching);
    const request = (pending = new AbortController());
    timer = window.setTimeout(async () => {
      try {
        const hits = await searchPosts(posts, term, request.signal, 'body');
        if (!request.signal.aborted) render(hits);
      } catch {
        if (!request.signal.aborted) render([], english ? EN.search.unavailable : UI.search.unavailable);
      }
    }, 120);
  }

  field.oninput = update;
  root.addEventListener('keydown', event => {
    if (event.isComposing || !(event.target instanceof HTMLElement)) return;
    if (event.target !== field && !results.contains(event.target)) return;
    if (event.key === 'Enter' && event.target === field) {
      results.querySelector('a')?.click();
    } else if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      const links = [...results.querySelectorAll('a')];
      const current = links.findIndex(link => link === event.target);
      const next = event.key === 'ArrowDown' ? current + 1 : current < 0 ? links.length - 1 : current - 1;
      (links[next] ?? field).focus();
    }
  }, { signal });

  return {
    update,
    reset() {
      cancel();
      field.value = '';
      results.replaceChildren();
    },
  };
}
