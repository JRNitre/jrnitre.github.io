import { countBy, formatListDate, type Post } from './posts-core';

type StatPost = Pick<Post, 'categoryId' | 'tagIds' | 'wordCount' | 'pubDate' | 'title' | 'url'> &
  { entry: { data: { isDraft: boolean } } };

export function siteStats(all: StatPost[], now = new Date()) {
  const posts = all.filter(p => !p.entry.data.isDraft);
  // Anchor the window in the site timezone, regardless of the build machine's timezone.
  const [year, month] = formatListDate(now).split('.').map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const date = new Date(Date.UTC(year, month - 12 + i, 1));
    return { key: date.toISOString().slice(0, 7), count: 0 };
  });
  const byMonth = new Map(months.map(m => [m.key, m]));
  let words = 0;
  for (const post of posts) {
    words += post.wordCount;
    const bucket = byMonth.get(formatListDate(post.pubDate).slice(0, 7).replace('.', '-'));
    if (bucket) bucket.count++;
  }
  return {
    posts: posts.length, words, months,
    categories: countBy(posts, 'category'),
    tags: countBy(posts, 'tags').length,
    longest: posts.sort((a, b) => b.wordCount - a.wordCount).slice(0, 5),
  };
}
