import { describe, expect, it } from 'vitest';
import { calendarDays } from '../contributions';
import { heroTexture } from '../hero-texture';

describe('home grid', () => {
  it('keeps date gaps, Sunday boundaries and the most recent week at the right edge', () => {
    const days = ['2026-12-25', '2026-12-26', '2026-12-27', '2026-12-28'];
    const counts = { '2026-12-25': 1, '2026-12-27': 2, '2026-12-28': 1 };
    expect(heroTexture(days, [counts])).toEqual([
      { alpha: 0.05, path: 'M-63 161h31v31h-31ZM-31 1h31v31h-31ZM-31 33h31v31h-31Z' },
    ]);
  });

  it('combines both sources before choosing one shade per day', () => {
    const days = calendarDays(new Date('2024-03-01T12:00Z')).slice(-5);
    const first = Object.fromEntries(days.map((d, i) => [d, [1, 2, 4, 8, 15][i]]));
    const other = Object.fromEntries(days.map((d, i) => [d, [0, 2, 4, 8, 16][i]]));
    const layers = heroTexture(days, [first, other]);
    expect(layers.map(layer => layer.alpha)).toEqual([0.05, 0.09, 0.14, 0.20, 0.28]);
    expect(layers).toEqual(heroTexture(days, [other, first]));
    expect(JSON.stringify(layers)).not.toContain('2024-');
  });

  it('keeps the plain banner on missing or empty data and tolerates a single available source', () => {
    const date = '2026-12-28';
    expect(heroTexture([date], [undefined, undefined])).toEqual([]);
    expect(heroTexture([date], [{ [date]: 0 }])).toEqual([]);
    expect(heroTexture([date], [undefined, { [date]: 1 }])).toHaveLength(1);
  });

  it('has no collisions or reordering for a complete year regardless of starting weekday', () => {
    for (let weekday = 0; weekday < 7; weekday++) {
      const days = calendarDays(new Date(Date.UTC(2026, 11, 20 + weekday)));
      const counts = Object.fromEntries(days.map(day => [day, 1]));
      const [layer] = heroTexture(days, [counts]);
      const coords = Array.from(layer.path.matchAll(/M(-\d+) (\d+)/g));
      expect(coords).toHaveLength(365);
      expect(coords.map(([, x, y]) => [Number(x), Number(y)])).toEqual(days.map((day, i) => [
        -1695 + 32 * Math.floor((weekday + i) / 7), 1 + 32 * new Date(day).getUTCDay(),
      ]));
    }
  });
});
