import { describe, expect, it } from 'vitest';
import { NAV_ITEMS } from '../../components/layout/nav';
import { UI } from '../../config/ui';
import { groupNotes, monthId } from '../notes';

const note = (id: string, pubDate: Date | string, tags: string[] = [], isDraft = false) =>
  ({ id, data: { pubDate, tags, isDraft } });

describe('notes', () => {
  it('places the notes page immediately after posts in both navigation menus', () => {
    const index = NAV_ITEMS.findIndex(({ key }) => key === 'posts');
    expect(NAV_ITEMS[index + 1]).toEqual({ key: 'notes', href: '/notes/', label: UI.nav.notes });
  });

  it('groups timestamps at the Shanghai year boundary and preserves date-only records', () => {
    const { groups } = groupNotes([
      note('last', new Date('2025-12-31T15:59:00Z')),
      note('first', '2025-12-31T16:01:00Z'),
      note('day', '2026-01-01'),
    ], false);
    expect(groups.map(({ year, count }) => [year, count])).toEqual([[2026, 2], [2025, 1]]);
    expect(groups[0].months[0].map(({ day, time }) => [day, time])).toEqual([
      ['2026.01.01', '00:01'], ['2026.01.01', ''],
    ]);
    expect(groups[1].months[11][0].time).toBe('23:59');
    expect(monthId(2026, 1)).toBe('m2026-01');
  });

  it('distinguishes unquoted YAML calendar dates from explicit UTC timestamps', () => {
    const { groups } = groupNotes([
      note('yaml', new Date('2026-12-12')),
      note('utc', '2026-12-12T00:00:00Z'),
    ], false);
    expect(groups[0].months[11].map(({ time }) => time)).toEqual(['08:00', '']);
  });

  it('sorts by time then id and de-duplicates tags', () => {
    const notes = groupNotes([
      note('b', '2026-12-10T10:00:00+08:00', ['SPI', 'SPI']),
      note('a', '2026-12-10T10:00:00+08:00', ['SPI', 'I2C']),
      note('c', '2026-12-10T11:00:00+08:00'),
      note('d', '2026-10-01'),
    ], false);
    expect(notes.total).toBe(4);
    const december = notes.groups[0].months[11];
    expect(december.map(({ anchor }) => anchor)).toEqual(['note-c', 'note-a', 'note-b']);
    expect(december[2].tags).toEqual(['SPI']);
    expect(notes.groups[0].months[10]).toEqual([]);
  });

  it('resolves tag IDs in notes without changing their anchors', () => {
    const { groups } = groupNotes([note('printer', '2026-01-12', ['Printing'])], false);
    expect(groups[0].months[0][0]).toMatchObject({ anchor: 'note-printer', tags: ['3D 打印'] });
  });

  it('excludes drafts from all production counts and handles an empty timeline', () => {
    const entries = [note('private', '2026-12-12', ['draft-only'], true)];
    expect(groupNotes(entries, true).total).toBe(1);
    expect(groupNotes(entries, false)).toEqual(groupNotes([], false));
    expect(groupNotes(entries, false)).toEqual({ total: 0, groups: [] });
  });
});
