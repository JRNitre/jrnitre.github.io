/**
 * The content schema checks Markdown IDs during builds. Check the registry and references here too.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, SITE_SERIES, TAGS } from '../../config/site';
import { indexTerms } from '../taxonomy';

const blogDir = join(process.cwd(), 'src', 'content', 'blog');

interface PostMeta {
  file: string;
  category: string | undefined;
  tags: string[];
}

/** Use the same YAML parser as Astro for plain, quoted and multiline IDs. */
function readPosts(): PostMeta[] {
  return readdirSync(blogDir, { recursive: true, encoding: 'utf8' })
    .filter((f) => /\.mdx?$/.test(f))
    .map((file) => {
      const { frontmatter } = parseFrontmatter(readFileSync(join(blogDir, file), 'utf8'));
      const category = typeof frontmatter.category === 'string' ? frontmatter.category : undefined;
      const tags = Array.isArray(frontmatter.tags) ? frontmatter.tags : [];
      return { file, category, tags };
    });
}

describe('post taxonomy', () => {
  const posts = readPosts();

  it('finds the posts', () => {
    expect(posts.length).toBeGreaterThan(0);
  });

  it('every tag references a registered ID', () => {
    const offenders = posts
      .map((p) => ({ file: p.file, tags: p.tags.filter((t) => !TAGS.has(t)) }))
      .filter((p) => p.tags.length > 0)
      .map((p) => `${p.file}: ${p.tags.join(', ')}`);
    expect(offenders).toEqual([]);
  });

  it('every post has 1 to 3 distinct tags', () => {
    const offenders = posts.filter((p) => p.tags.length < 1 || p.tags.length > 3 || new Set(p.tags).size !== p.tags.length)
      .map((p) => `${p.file}: ${p.tags.join(', ')}`);
    expect(offenders).toEqual([]);
  });

  it('every post uses one of the archive theme categories', () => {
    const offenders = posts.filter((p) => !p.category || !CATEGORIES.has(p.category)).map((p) => `${p.file}: ${p.category}`);
    expect(offenders).toEqual([]);
  });

  it('only uses registered IDs for series', () => {
    expect(SITE_SERIES.filter((id) => !TAGS.has(id))).toEqual([]);
  });

  it('rejects duplicate IDs even if the case or display name differs', () => {
    expect(() => indexTerms([{ id: 'Code', name: '代码' }, { id: 'code', name: 'Code' }])).toThrow('Duplicate ID');
  });

  it.each(['', '中文', '3D', 'My Tag', 'two-words', 'my_id', 'tag/other'])('rejects invalid ID "%s"', (id) => {
    expect(() => indexTerms([{ id, name: '示例' }])).toThrow('Invalid ID');
  });

  it('allows names in either language and rejects blank names', () => {
    const names = indexTerms([{ id: 'Notes', name: '随笔' }, { id: 'Printing', name: '3D Printing' }]);
    expect([...names.values()]).toEqual(['随笔', '3D Printing']);
    expect(() => indexTerms([{ id: 'Code', name: ' ' }])).toThrow('Missing display name');
  });
});
