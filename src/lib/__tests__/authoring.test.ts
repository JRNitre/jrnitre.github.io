/**
 * The scaffolding script must offer exactly the categories and tags that src/config/site.ts
 * exports, and must write frontmatter the content schema accepts.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseFrontmatter } from 'astro/markdown';
import { describe, expect, it } from 'vitest';
import { CATEGORIES, TAGS } from '../../config/site';
import {
  noteDocument,
  postDocument,
  quote,
  readTaxonomy,
  suggestSlug,
  uniqueNoteId,
} from '../../../scripts/new-content.mjs';

const siteSource = readFileSync(join(process.cwd(), 'src', 'config', 'site.ts'), 'utf8');

describe('new-content taxonomy', () => {
  it('parses the same categories and tags as src/config/site.ts', () => {
    const { categories, tags } = readTaxonomy(siteSource);
    expect(categories).toEqual([...CATEGORIES].map(([id, label]) => ({ id, label })));
    expect(tags).toEqual([...TAGS].map(([id, label]) => ({ id, label })));
  });
});

describe('new-content frontmatter', () => {
  it('writes a draft post with the chosen category and tags', () => {
    const source = postDocument({
      title: '测试标题',
      description: '摘要文本',
      date: '2026-12-14',
      category: 'Writing',
      tags: ['Astro', 'Introduction'],
    });
    const { frontmatter } = parseFrontmatter(source);
    expect(frontmatter).toMatchObject({
      title: '测试标题',
      description: '摘要文本',
      pubDate: '2026-12-14',
      category: 'Writing',
      tags: ['Astro', 'Introduction'],
      isDraft: true,
    });
    expect(frontmatter.tags.every((tag: string) => TAGS.has(tag))).toBe(true);
  });

  it('omits an empty description and escapes quotes in the title', () => {
    const { frontmatter } = parseFrontmatter(
      postDocument({
        title: "It's a draft",
        description: '   ',
        date: '2026-12-14',
        category: 'Guides',
        tags: ['CSS'],
      }),
    );
    expect(frontmatter.title).toBe("It's a draft");
    expect('description' in frontmatter).toBe(false);
    expect(frontmatter.category).toBe('Guides');
  });

  it('writes a note with a Shanghai timestamp and optional title and tags', () => {
    const full = parseFrontmatter(
      noteDocument({ date: '2026-12-14', time: '09:15', title: '串口日志', tags: ['Embedded'] }),
    ).frontmatter;
    expect(full).toMatchObject({ title: '串口日志', tags: ['Embedded'], isDraft: true });
    expect(full.pubDate).toMatch(/^2026-12-14T09:15:00\+08:00$/);

    const bare = parseFrontmatter(
      noteDocument({ date: '2026-12-14', time: '09:15', title: '  ', tags: [] }),
    ).frontmatter;
    expect('title' in bare).toBe(false);
    expect('tags' in bare).toBe(false);
  });

  it('keeps a multi-line title on one YAML scalar', () => {
    expect(quote('a\nb')).toBe("'a b'");
  });
});

describe('new-content naming', () => {
  it('suggests a slug from the ASCII words in a mixed title', () => {
    expect(suggestSlug('ESP32-S3 通过 SPI 驱动 OLED', '2026-12-14')).toBe('esp32-s3-spi-oled');
    expect(suggestSlug('纯中文标题', '2026-12-14')).toBe('2026-12-14');
  });

  it('suffixes a second note on the same day', () => {
    expect(uniqueNoteId('2026-12-14', new Set())).toBe('2026-12-14');
    expect(uniqueNoteId('2026-12-14', new Set(['2026-12-14']))).toBe('2026-12-14-2');
    expect(uniqueNoteId('2026-12-14', new Set(['2026-12-14', '2026-12-14-2']))).toBe('2026-12-14-3');
  });
});
