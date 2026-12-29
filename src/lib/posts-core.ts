/**
 * Pure post helpers. No `astro:content` import, so they can be unit tested.
 * `src/lib/posts.ts` wires them to the content collection.
 */
import { CATEGORIES, SITE_CONFIG, TAGS } from '../config/site';
import { LOCALE } from '../config/ui';
import type { Revision } from './revisions';
import { toPathSegment } from './utils/path';
import { entryWordCount, getReadingTime, type WritingEntry } from './utils/readingTime';
import { excerptFromBody } from './utils/excerpt';

/** Minimal shape of a blog collection entry that the helpers need. */
export interface PostSource extends WritingEntry {
  id: string;
  data: {
    title: string;
    description?: string;
    pubDate: Date;
    updatedDate?: Date;
    revisions?: Revision[];
    heroImage?: string;
    tags: string[];
    category: string;
  };
}

export interface Post<E extends PostSource = PostSource> {
  slug: string;
  url: string;
  title: string;
  description: string;
  /** Use IDs for matching and URLs, names for rendering. */
  categoryId: string;
  tagIds: string[];
  category: string;
  categoryHref: string;
  tags: string[];
  pubDate: Date;
  updatedDate?: Date;
  revisions: Revision[];
  /** YYYY.MM.DD, used in lists. */
  dateText: string;
  /** Long date in the UI locale ("November 1, 2026"), used on the article page. */
  longDate: string;
  isoDate: string;
  wordCount: number;
  readingMinutes: number;
  cover?: string;
  entry: E;
}

export interface Count {
  id: string;
  name: string;
  count: number;
  href: string;
}

function dateParts(date: Date, timeZone = SITE_CONFIG.timeZone) {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
  return { y: get('year'), m: get('month'), d: get('day') };
}

export function formatListDate(date: Date, timeZone = SITE_CONFIG.timeZone): string {
  const { y, m, d } = dateParts(date, timeZone);
  return `${y}.${m}.${d}`;
}

export function formatLongDate(date: Date, timeZone = SITE_CONFIG.timeZone): string {
  return new Intl.DateTimeFormat(LOCALE.dates, { timeZone, year: 'numeric', month: 'long', day: 'numeric' }).format(date);
}

export function categoryHref(id: string): string {
  return `/archive/category/${toPathSegment(id)}/`;
}

export function tagHref(id: string): string {
  return `/archive/tag/${toPathSegment(id)}/`;
}

export function toPost<E extends PostSource>(entry: E): Post<E> {
  const { data } = entry;
  const categoryId = data.category.trim();
  const tagIds = data.tags.map((t) => t.trim()).filter(Boolean);
  const cover = data.heroImage?.trim() || undefined;
  const wordCount = entryWordCount(entry);
  // Stable sort after reversing a copy puts the last entry first on the same day.
  const revisions = [...(data.revisions ?? [])].reverse().sort((a, b) => b.date.getTime() - a.date.getTime());
  const latest = revisions[0]?.date;
  const dateText = formatListDate(data.pubDate);
  // A revision has day precision. Preserve the exact publication time on day one.
  const modified = latest && formatListDate(latest) === dateText ? data.pubDate : latest;
  return {
    slug: entry.id,
    url: `/post/${entry.id}/`,
    title: data.title,
    description: data.description?.trim() || excerptFromBody(entry.body) || data.title,
    categoryId,
    category: CATEGORIES.get(categoryId) ?? categoryId,
    categoryHref: categoryHref(categoryId),
    tagIds,
    tags: tagIds.map((id) => TAGS.get(id) ?? id),
    pubDate: data.pubDate,
    updatedDate: modified ?? data.updatedDate,
    revisions,
    dateText,
    longDate: formatLongDate(data.pubDate),
    isoDate: data.pubDate.toISOString(),
    wordCount,
    readingMinutes: getReadingTime(wordCount),
    cover,
    entry,
  };
}

/** Newest first; same day falls back to title for a stable order. */
export function sortPosts<P extends Pick<Post, 'pubDate' | 'title'>>(posts: P[]): P[] {
  return [...posts].sort(
    (a, b) => b.pubDate.valueOf() - a.pubDate.valueOf() || a.title.localeCompare(b.title),
  );
}

/** Renaming a label must never merge counts or change a link. */
export function countBy(
  posts: Pick<Post, 'categoryId' | 'tagIds'>[],
  key: 'category' | 'tags',
): Count[] {
  const names = key === 'category' ? CATEGORIES : TAGS;
  const href = key === 'category' ? categoryHref : tagHref;
  const counts = new Map<string, number>();
  for (const post of posts) {
    const ids = key === 'category' ? [post.categoryId] : post.tagIds;
    for (const id of ids) counts.set(id, (counts.get(id) ?? 0) + 1);
  }
  return [...counts]
    .map(([id, count]) => ({ id, name: names.get(id) ?? id, count, href: href(id) }))
    .sort((a, b) => b.count - a.count || a.name.localeCompare(b.name, LOCALE.lang) || a.id.localeCompare(b.id));
}

export function countByYear(posts: Pick<Post, 'pubDate'>[]): { year: number; count: number }[] {
  const counts = new Map<number, number>();
  for (const post of posts) {
    const year = Number(dateParts(post.pubDate).y);
    counts.set(year, (counts.get(year) ?? 0) + 1);
  }
  return [...counts].map(([year, count]) => ({ year, count })).sort((a, b) => b.year - a.year);
}

export interface Series<P> {
  tag: string;
  /** Oldest first. */
  posts: P[];
  /** 1-based position of the given post. */
  index: number;
}

export function pickSeries<P extends Pick<Post, 'slug' | 'tagIds' | 'pubDate' | 'title'>>(
  post: P,
  all: P[],
  seriesTags: readonly string[],
): Series<P> | undefined {
  const tag = seriesTags.find((t) => post.tagIds.includes(t));
  if (!tag) return undefined;
  const posts = sortPosts(all.filter((p) => p.tagIds.includes(tag))).reverse();
  const index = posts.findIndex((p) => p.slug === post.slug) + 1;
  return { tag: TAGS.get(tag) ?? tag, posts, index };
}

/** `sorted` must be newest first. prev = older neighbour, next = newer neighbour. */
export function prevNext<P extends Pick<Post, 'slug'>>(sorted: P[], slug: string): { prev?: P; next?: P } {
  const i = sorted.findIndex((p) => p.slug === slug);
  if (i === -1) return {};
  return { prev: sorted[i + 1], next: i > 0 ? sorted[i - 1] : undefined };
}

/** Same tag +2 each, same category +1; excludes self and zero scores. */
export function relatedPosts<P extends Pick<Post, 'slug' | 'tagIds' | 'categoryId' | 'pubDate'>>(
  current: P,
  all: P[],
  limit: number,
): P[] {
  return all
    .filter((p) => p.slug !== current.slug)
    .map((p) => {
      const shared = p.tagIds.filter((t) => current.tagIds.includes(t)).length;
      const score = shared * 2 + (p.categoryId === current.categoryId ? 1 : 0);
      return { p, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score || b.p.pubDate.valueOf() - a.p.pubDate.valueOf())
    .slice(0, limit)
    .map(({ p }) => p);
}
