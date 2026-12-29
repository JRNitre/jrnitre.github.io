import { z } from 'astro/zod';
import { describe, expect, it, vi } from 'vitest';
import { checkRevisions, revisionsSchema } from '../revisions';
import { sortPosts, toPost } from '../posts-core';

const schema = z.object({
  title: z.string(),
  pubDate: z.coerce.date(),
  updatedDate: z.coerce.date().optional(),
  revisions: revisionsSchema,
}).superRefine(checkRevisions);

const article = { title: '测试文章', pubDate: '2026-12-13' };
const first = { version: '1.0', date: '2026-12-13', changes: ['初次发布'] };
const latest = { version: 'v1.10', date: '2026-12-30', changes: ['更正接线图', '补充测试结果'] };

function post(fields: object) {
  const data = schema.parse({ ...article, ...fields });
  return toPost({ id: 'test', body: '正文', data: { ...data, tags: ['Code'], category: 'Guides' } });
}

describe('article revisions', () => {
  it('keeps legacy dates and leaves an empty history invisible', () => {
    expect(post({})).toMatchObject({ revisions: [], updatedDate: undefined });
    expect(post({ revisions: [], updatedDate: '2026-12-18' }).updatedDate).toEqual(new Date('2026-12-18'));
  });

  it('orders by date, then last written, without mutating the source or counting revision text', () => {
    const earlier = { ...latest, version: '1.9', date: new Date('2026-12-30T10:00:00Z') };
    const revised = post({ revisions: [earlier, first, latest] });
    expect(revised.revisions.map(r => r.version)).toEqual(['v1.10', 'v1.9', 'v1.0']);
    expect(revised.entry.data.revisions?.[0].version).toBe('v1.9');
    expect(revised.updatedDate).toEqual(new Date(latest.date));
    expect(revised.wordCount).toBe(post({}).wordCount);
    expect(revised.readingMinutes).toBe(post({}).readingMinutes);
    const newer = post({ pubDate: '2026-12-14' });
    expect(sortPosts([revised, newer])[0]).toBe(newer);
  });

  it('uses the publication day in Shanghai and never sets modified time before publication', () => {
    const pubDate = '2026-12-13T16:15:00Z';
    expect(() => post({ pubDate, revisions: [first] })).toThrow('修订日期不能早于发布日期');
    const sameDay = post({ pubDate: '2026-12-13T15:00:00Z', revisions: [first] });
    expect(sameDay.updatedDate).toEqual(sameDay.pubDate);
    const midnight = post({ pubDate: '2026-12-13T00:00:00+08:00', revisions: [first] });
    expect(midnight.updatedDate).toEqual(midnight.pubDate);
  });

  it('prefers the newest revision and warns when an explicit updatedDate conflicts', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      expect(post({ updatedDate: '2026-12-19', revisions: [latest, first] }).updatedDate).toEqual(new Date(latest.date));
      expect(warn).toHaveBeenCalledWith(expect.stringContaining('2026.12.30'));
      post({ updatedDate: '2026-12-29T18:00:00Z', revisions: [latest] });
      expect(warn).toHaveBeenCalledTimes(1);
    } finally {
      warn.mockRestore();
    }
  });

  it.each([
    { version: ' ' }, { version: ' v1.0 ' }, { date: '2026-02-30' },
    { date: '2026-12-10' }, { changes: [] }, { changes: ['ok', '  '] },
  ])('rejects invalid or duplicate entries %j', (fields) => {
    expect(() => post({ revisions: [first, { ...latest, ...fields }] })).toThrow();
  });
});
