import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, KeyboardEvent as ReactKeyboardEvent, ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { IoSearch } from 'react-icons/io5';
import '../styles/search.css';
import { UI } from '../config/ui';
import { matchPosts, searchPosts, urlOf, type SearchPost } from '../lib/search';

/**
 * Header search: trigger buttons (pill from 1024px, icon below) and a glass command palette.
 * Pagefind full text plus metadata; ↑↓ to move, Enter to open,
 * Esc to close; Cmd/Ctrl+K opens it from anywhere. Styles: styles/search.css.
 */
interface SearchProps {
  posts: SearchPost[];
}

const RECENT = 5;
const CLOSE_MS = 150;

const HISTORY = 'chapter.search.history';

function readHistory(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(HISTORY) ?? '[]');
    return Array.isArray(saved) ? saved.filter((s) => typeof s === 'string').slice(0, RECENT) : [];
  } catch {
    return [];
  }
}

/** Accept only Pagefind's highlight markers. Code samples stay plain text. */
function excerpt(text: string): ReactNode {
  return text.split(/(<mark>.*?<\/mark>)/gs).map((part, i) => {
    const marked = i % 2 === 1;
    const value = (marked ? part.slice(6, -7) : part)
      .replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"')
      .replaceAll('&#39;', "'").replaceAll('&amp;', '&');
    return marked ? <mark key={i}>{value}</mark> : value;
  });
}

/** Wraps case-insensitive matches of `query` in <mark>. */
function highlight(text: string, query: string): ReactNode {
  const q = query.trim();
  if (!q) return text;
  const lower = text.toLowerCase();
  const needle = q.toLowerCase();
  const parts: ReactNode[] = [];
  let from = 0;
  let at = lower.indexOf(needle);
  while (at !== -1) {
    if (at > from) parts.push(text.slice(from, at));
    parts.push(<mark key={at}>{text.slice(at, at + q.length)}</mark>);
    from = at + q.length;
    at = lower.indexOf(needle, from);
  }
  if (from < text.length) parts.push(text.slice(from));
  return parts;
}

export default function Search({ posts }: SearchProps) {
  const [open, setOpen] = useState(false);
  const [closing, setClosing] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [shortcut, setShortcut] = useState('⌘K');
  const lastTrigger = useRef<HTMLElement | null>(null);
  const closeTimer = useRef(0);
  const isOpen = useRef(false);
  const listRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    setMounted(true);
    if (!/Mac|iPhone|iPad/.test(navigator.userAgent)) setShortcut('Ctrl K');
  }, []);

  const [history, setHistory] = useState<string[]>([]);
  const [response, setResponse] = useState<{ term: string; items: SearchPost[]; failed: boolean }>();
  const input = useRef<HTMLInputElement>(null);
  const term = query.trim();
  const pending = !!term && response?.term !== term;
  const items = !term ? posts.slice(0, RECENT) : pending ? [] : response?.items ?? [];

  useEffect(() => {
    if (!open || !term) {
      setResponse(undefined);
      return;
    }
    const controller = new AbortController();
    const { signal } = controller;
    const timer = window.setTimeout(async () => {
      try {
        const items = await searchPosts(posts, term, signal);
        if (!signal.aborted) setResponse({ term, items, failed: false });
      } catch {
        if (!signal.aborted) setResponse({ term, items: matchPosts(posts, term, []), failed: true });
      }
    }, 140);
    return () => {
      controller.abort();
      window.clearTimeout(timer);
    };
  }, [open, posts, term]);

  const saveHistory = useCallback((values: string[]) => {
    setHistory(values);
    try {
      if (values.length) localStorage.setItem(HISTORY, JSON.stringify(values));
      else localStorage.removeItem(HISTORY);
    } catch {
      // Search still works if browser storage is disabled.
    }
  }, []);

  const openSearch = useCallback(() => {
    // A close still finishing must not shut the palette that is opening now.
    window.clearTimeout(closeTimer.current);
    if (isOpen.current) {
      // Already open (e.g. Cmd/Ctrl+K again): keep where focus should return, refocus the field.
      setClosing(false);
      document.querySelector<HTMLInputElement>('.search-field input')?.focus();
      return;
    }
    isOpen.current = true;
    setHistory(readHistory());
    lastTrigger.current = document.activeElement as HTMLElement | null;
    setClosing(false);
    setOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    isOpen.current = false;
    setClosing(true);
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      setClosing(false);
      setQuery('');
      setActive(0);
      lastTrigger.current?.focus({ preventScroll: true });
    }, CLOSE_MS);
  }, []);

  const go = useCallback(
    (post: SearchPost | undefined) => {
      if (!post) return;
      if (term) saveHistory([term, ...history.filter((s) => s !== term)].slice(0, RECENT));
      const url = urlOf(post);
      const swup = (window as unknown as { swup?: { navigate: (u: string) => void } }).swup;
      closeSearch();
      if (post.hash) window.location.assign(url);
      else if (swup) swup.navigate(url);
      else window.location.href = url;
    },
    [closeSearch, history, saveHistory, term],
  );

  // Cmd/Ctrl + K opens search from anywhere
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        openSearch();
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [openSearch]);

  // Lock page scroll while open
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  // Keep the active option in range and in view
  useEffect(() => {
    setActive(0);
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [query]);
  useEffect(() => {
    listRef.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  const onKeyDown = (e: ReactKeyboardEvent) => {
    if (e.nativeEvent.isComposing || e.key === 'Process') return;
    if (e.key === 'Escape') {
      e.preventDefault();
      closeSearch();
    } else if (e.target !== input.current) {
      return;
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive((i) => (items.length ? (i + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive((i) => (items.length ? (i - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      go(items[active]);
    }
  };

  const optionId = (i: number) => `search-option-${i}`;
  const hasQuery = !!term;

  const dialog =
    open && mounted
      ? createPortal(
          <div
            className={`search-scrim${closing ? ' closing' : ''}`}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) closeSearch();
            }}
          >
            <div className="search-panel" role="dialog" aria-modal="true" aria-label={UI.search.open} onKeyDown={onKeyDown}>
              <div className="search-field">
                <IoSearch className="h-5 w-5 shrink-0 text-fg-muted" aria-hidden="true" />
                <input
                  ref={input}
                  type="search"
                  aria-label={UI.search.open}
                  placeholder={UI.search.placeholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  role="combobox"
                  aria-expanded={items.length > 0}
                  aria-controls="search-listbox"
                  aria-activedescendant={items.length ? optionId(active) : undefined}
                  aria-autocomplete="list"
                  autoComplete="off"
                  spellCheck={false}
                  autoFocus
                />
                <span className="search-kbd" aria-hidden="true">
                  esc
                </span>
                <button type="button" className="search-close" onClick={closeSearch}>
                  {UI.search.cancel}
                </button>
              </div>

              <div className="search-body" ref={listRef}>
                {!hasQuery && history.length > 0 && (
                  <div className="search-history">
                    <div className="search-section">
                      {UI.search.history}
                      <button type="button" onClick={() => { saveHistory([]); input.current?.focus(); }}>
                        {UI.search.clearHistory}
                      </button>
                    </div>
                    {history.map((s) => (
                      <button key={s} type="button" onClick={() => { setQuery(s); input.current?.focus(); }}>
                        {s}
                      </button>
                    ))}
                  </div>
                )}
                {hasQuery && !pending && response?.failed && (
                  <p className="search-section" role="status">{UI.search.unavailable}</p>
                )}
                {pending ? (
                  <p className="search-empty" role="status">{UI.search.searching}</p>
                ) : hasQuery && items.length === 0 ? (
                  <p className="search-empty" role="status">
                    {UI.search.noResults(query.trim())}
                  </p>
                ) : (
                  <>
                    <p className="search-section" id="search-listbox-label">
                      {hasQuery ? UI.search.results(items.length) : UI.search.recent}
                    </p>
                    <div id="search-listbox" role="listbox" aria-labelledby="search-listbox-label">
                      {items.map((post, i) => (
                        <a
                          key={post.slug}
                          id={optionId(i)}
                          href={urlOf(post)}
                          role="option"
                          aria-selected={i === active}
                          className="search-option"
                          style={{ '--i': Math.min(i, 8) } as CSSProperties}
                          onMouseMove={() => i !== active && setActive(i)}
                          onClick={(e) => {
                            e.preventDefault();
                            go(post);
                          }}
                        >
                          <div className="search-option-title">
                            {highlight(post.title, query)}
                            {post.section && <> › {highlight(post.section, query)}</>}
                          </div>
                          <div className="search-option-meta">
                            {highlight(post.category, query)} · {post.date}
                            {post.tags.length > 0 && (
                              <> · {highlight(post.tags.slice(0, 3).map((t) => `#${t}`).join(' '), query)}</>
                            )}
                          </div>
                          <div className="search-option-desc">
                            {post.excerpt ? excerpt(post.excerpt) : highlight(post.description, query)}
                          </div>
                        </a>
                      ))}
                    </div>
                  </>
                )}
              </div>

              <div className="search-foot" aria-hidden="true">
                <span>
                  <kbd className="search-kbd">↑</kbd>
                  <kbd className="search-kbd">↓</kbd>
                  {UI.search.select}
                </span>
                <span>
                  <kbd className="search-kbd">↵</kbd>
                  {UI.search.openKey}
                </span>
                <span>
                  <kbd className="search-kbd">esc</kbd>
                  {UI.search.close}
                </span>
                <span className="count">{UI.search.total(posts.length)}</span>
              </div>
            </div>
          </div>,
          document.body,
        )
      : null;

  return (
    <>
      <button
        type="button"
        onClick={openSearch}
        aria-haspopup="dialog"
        className="hidden lg:flex h-control min-w-[200px] items-center gap-2 rounded-full bg-bg-muted px-3 text-sm text-fg-muted transition-colors duration-fast hover:text-fg"
      >
        <IoSearch className="h-3.5 w-3.5" aria-hidden="true" />
        <span>{UI.search.open}</span>
        <span className="ml-auto text-xs" aria-hidden="true">
          {shortcut}
        </span>
      </button>
      <button
        type="button"
        onClick={openSearch}
        aria-label={UI.search.open}
        aria-haspopup="dialog"
        className="flex lg:hidden h-11 w-11 items-center justify-center rounded-full text-fg transition-colors duration-fast hover:bg-bg-muted"
      >
        <IoSearch className="size-icon-sm" aria-hidden="true" />
      </button>
      {dialog}
    </>
  );
}
