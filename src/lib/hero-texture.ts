import { calendarLayout, type Counts } from './contributions';

export const GRID_PITCH = 32;

function opacity(count: number) {
  return count < 4 ? 0.05 : count < 8 ? 0.09 : count < 16 ? 0.14 : count < 31 ? 0.20 : 0.28;
}

export function heroTexture(days: string[], sources: (Counts | undefined)[]) {
  if (!days.length) return [];
  const { offset, weeks } = calendarLayout(days);
  const layers = new Map<number, string>();
  const side = GRID_PITCH - 1;
  days.forEach((date, i) => {
    const total = sources.reduce((sum, counts) => sum + (counts?.[date] ?? 0), 0);
    if (!total) return;

    // Same Sunday-first weeks as About. Measure from the right edge so narrow
    // banners crop old weeks without wrapping, stretching or repeating dates.
    const index = offset + i;
    const x = (Math.floor(index / 7) - weeks) * GRID_PITCH + 1;
    const y = (index % 7) * GRID_PITCH + 1;
    const alpha = opacity(total);
    layers.set(alpha, (layers.get(alpha) ?? '') + `M${x} ${y}h${side}v${side}h-${side}Z`);
  });
  return Array.from(layers, ([alpha, path]) => ({ alpha, path }));
}
