/**
 * Post data for components. Components call these instead of `getCollection` directly.
 * Results are cached for the duration of a build.
 */
import { getCollection, type CollectionEntry } from 'astro:content';
import { SITE_SERIES } from '../config/site';
import { writingStats } from './utils/readingTime';
import {
  categoryHref,
  countBy,
  countByYear,
  pickSeries,
  prevNext,
  relatedPosts,
  sortPosts,
  tagHref,
  toPost,
  type Count,
  type Post as CorePost,
  type Series,
} from './posts-core';

export type Post = CorePost<CollectionEntry<'blog'>>;
export type { Count, Series };
export { categoryHref, tagHref };

let cache: Promise<Post[]> | undefined;
let statsCache: Promise<ReturnType<typeof writingStats>> | undefined;

/** Read each collection once per build, regardless of how many pages include the footer. */
export function getWritingStats() {
  if (statsCache) return statsCache;
  const stats = getCollection('blog').then(posts => writingStats(posts, []));
  if (!import.meta.env.DEV) statsCache = stats;
  return stats;
}

/** Collection entries to publish: drafts (`isDraft: true`) show in `astro dev` only. */
export function getPublishedEntries(): Promise<CollectionEntry<'blog'>[]> {
  return getCollection('blog', ({ data }) => import.meta.env.DEV || !data.isDraft);
}

/** Published posts, newest first. */
export function getSortedPosts(): Promise<Post[]> {
  // Keep production memoization but don't serve stale IDs across dev content syncs.
  if (cache) return cache;
  const posts = getPublishedEntries().then((entries) => sortPosts(entries.map(toPost)));
  if (!import.meta.env.DEV) cache = posts;
  return posts;
}

/** The feed tracks revisions without changing series, RSS or previous/next order. */
export async function getUpdatedPosts(): Promise<Post[]> {
  const updated = (p: Post) => (p.updatedDate ?? p.pubDate).getTime();
  return [...await getSortedPosts()].sort((a, b) => updated(b) - updated(a));
}

export async function getCategoryCounts(): Promise<Count[]> {
  return countBy(await getSortedPosts(), 'category');
}

export async function getTagCounts(): Promise<Count[]> {
  return countBy(await getSortedPosts(), 'tags');
}

export async function getYearCounts(): Promise<{ year: number; count: number }[]> {
  return countByYear(await getSortedPosts());
}

export async function getSeriesOf(post: Post): Promise<Series<Post> | undefined> {
  return pickSeries(post, await getSortedPosts(), SITE_SERIES);
}

export async function getPrevNext(slug: string): Promise<{ prev?: Post; next?: Post }> {
  return prevNext(await getSortedPosts(), slug);
}

export async function getRelatedPosts(slug: string, limit = 3): Promise<Post[]> {
  const all = await getSortedPosts();
  const current = all.find((p) => p.slug === slug);
  return current ? relatedPosts(current, all, limit) : [];
}

export async function getPostBySlug(slug: string): Promise<Post | undefined> {
  return (await getSortedPosts()).find((p) => p.slug === slug);
}
