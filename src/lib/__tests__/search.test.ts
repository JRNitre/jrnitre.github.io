import { describe, expect, it } from 'vitest';
import { excerptText, matchPosts, searchTerm, urlOf, type SearchPost } from '../search';

const post: SearchPost = {
  slug: '笔记/demo', title: '示例', description: '代码片段',
  tags: ['TypeScript'], category: '开发', date: '2026.12.11',
};

const page = {
  url: '/post/%E7%AC%94%E8%AE%B0/demo/',
  content: '示例 slugify',
  excerpt: '示例 <mark>slugify</mark>',
  sub_results: [{ title: '代码', url: '/post/笔记/demo/#%E4%BB%A3%E7%A0%81', excerpt: '<mark>slugify</mark>' }],
};

describe('article search', () => {
  it('segments Chinese queries without altering code identifiers', () => {
    expect(searchTerm('中文排版')).toBe('中文 排版');
    // ICU versions can differ on whether the last two characters form one word.
    expect(searchTerm('ESP32_S3引脚')).toMatch(/^ESP32_S3 引 ?脚$/);
    expect(searchTerm('s.toLowerCase()')).toBe('s.toLowerCase()');
  });

  it('links a snippet to the best heading and decodes the article path only once', () => {
    const [hit] = matchPosts([post], 'slugify', [page]);
    expect(urlOf(hit)).toBe('/post/笔记/demo/#%E4%BB%A3%E7%A0%81');
    expect(hit.section).toBe('代码');
    expect(hit.excerpt).toBe('<mark>slugify</mark>');
  });

  it('ranks titles first, merges duplicate hits and skips unknown pages', () => {
    const title = { ...post, slug: 'guide', title: 'Slugify' };
    const hits = matchPosts([post, title], 'slugify', [page, page, { ...page, url: '/post/draft/' }]);
    expect(hits.map((p) => p.slug)).toEqual(['guide', post.slug]);
  });

  it('matches category and tag IDs as well as their labels', () => {
    const localized = { ...post, categoryId: 'Writing', category: '写作', tagIds: ['Images'], tags: ['图片'] };
    for (const term of ['Writing', 'images', '写作', '图片']) {
      expect(matchPosts([localized], term, [])).toEqual([localized]);
    }
  });

  it('preserves metadata search without an index and filters unrelated partial code matches', () => {
    for (const term of ['script', '开发', '示例', '片段']) {
      expect(matchPosts([post], term, [])).toEqual([post]);
    }
    expect(matchPosts([post], 'slugify_extra', [page])).toEqual([]);
    expect(matchPosts([post], '示例之外', [page])).toEqual([]);
  });
});

describe('scoped search', () => {
  it('separates article titles, body, tags and categories', () => {
    const entry = { ...post, title: 'Slugify', tagIds: ['TS'], categoryId: 'Dev' };
    expect(matchPosts([entry], 'slugify', [page], 'title')).toEqual([entry]);
    expect(matchPosts([entry], 'slugify', [page], 'body')[0].section).toBe('代码');
    expect(matchPosts([entry], 'slugify', [], 'body')).toEqual([]);
    expect(matchPosts([entry], 'ts', [], 'tag')).toEqual([entry]);
    expect(matchPosts([entry], 'dev', [], 'category')).toEqual([entry]);
    expect(matchPosts([entry], '开发', [page], 'tag')).toEqual([]);
    expect(matchPosts([entry], 'script', [page], 'title')).toEqual([]);
    expect(urlOf(matchPosts([entry], 'slugify', [page])[0])).toBe('/post/笔记/demo/');
  });

  it('verifies punctuation and prefers an exact passage over loose token matches', () => {
    expect(matchPosts([post], 'C++', [{ ...page, content: 'changes' }])).toEqual([]);
    const hit = matchPosts([post], 'C++', [{
      ...page, content: 'changes C++',
      sub_results: [page.sub_results[0], { title: 'Example', url: page.url + '#example', excerpt: '<mark>C</mark>++' }],
    }])[0];
    expect(hit.hash).toBe('#example');
    expect(excerptText('&lt;div&gt;<mark>测试</mark>')).toBe('<div>测试');
  });
});
