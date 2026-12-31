import { expect, it } from 'vitest';
import { siteStats } from '../site-stats';

const now = new Date('2026-12-31T16:00:00Z');
const post = (pubDate: Date, wordCount: number, isDraft = false) => ({
  pubDate, wordCount, categoryId: 'Graphics', tagIds: [] as string[],
  title: 'Test', url: '/post/test/', entry: { data: { isDraft } },
});

it('uses Shanghai months across years and excludes drafts from every metric', () => {
  const draft = { ...post(now, 500, true), categoryId: 'Other', tagIds: ['draft'] };
  const stats = siteStats([
    post(new Date('2026-01-01'), 100),
    post(new Date('2026-12-31T15:59:59Z'), 40),
    { ...post(now, 22), tagIds: ['a', 'b'] }, draft,
  ], now);
  expect(stats).toMatchObject({ posts: 3, words: 162, tags: 2, categories: [{ count: 3 }] });
  expect(stats.months).toHaveLength(12);
  expect(stats.months[0]).toEqual({ key: '2026-02', count: 0 });
  expect(stats.months.slice(-2)).toEqual([{ key: '2026-12', count: 1 }, { key: '2027-01', count: 1 }]);
  expect(stats.longest.map(p => p.wordCount)).toEqual([100, 40, 22]);
});

it('handles an empty site and limits the ranking without reordering the source', () => {
  expect(siteStats([], now)).toMatchObject({ posts: 0, words: 0, longest: [], categories: [], tags: 0 });
  const posts = Array.from({ length: 6 }, (_, n) => post(now, n));
  expect(siteStats(posts, now).longest.map(p => p.wordCount)).toEqual([5, 4, 3, 2, 1]);
  expect(posts[0].wordCount).toBe(0);
});
