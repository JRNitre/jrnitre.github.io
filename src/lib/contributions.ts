const DAY = 86_400_000;
const isoDay = (time: number) => new Date(time).toISOString().slice(0, 10);

// Use date-only UTC keys throughout. GitHub already returns calendar dates.
export function calendarDays(now: Date) {
  const today = Date.parse(isoDay(now.getTime()));
  return Array.from({ length: 365 }, (_, i) => isoDay(today - (364 - i) * DAY));
}

export type Counts = Record<string, number>;

function count(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid contribution count');
  }
  return value;
}

// Reconstruct a complete, numeric-only snapshot even when reading from disk.
// A partial GitHub result must not replace a previous successful snapshot.
export function dailyCounts(source: Counts, dates: string[]): Counts {
  return Object.fromEntries(dates.map(date => [date, count(source[date])]));
}

export function githubCounts(payload: unknown, login: string, dates: string[]): Counts {
  type Day = { date: string; contributionCount: number };
  const { data, errors } = payload as {
    data: { viewer: { login: string; contributionsCollection: {
      contributionCalendar: { weeks: { contributionDays: Day[] }[] };
    } } };
    errors?: unknown[];
  };
  if (errors?.length || data.viewer.login.toLowerCase() !== login.toLowerCase()) {
    throw new Error('GitHub account or query error');
  }
  const { weeks } = data.viewer.contributionsCollection.contributionCalendar;
  const pairs = weeks.flatMap(week => week.contributionDays.map(day => [day.date, day.contributionCount]));
  return dailyCounts(Object.fromEntries(pairs), dates);
}

export function giteaCounts(payload: unknown, dates: string[]): Counts {
  if (!Array.isArray(payload)) throw new Error('Invalid Gitea heatmap');
  const counts: Counts = Object.fromEntries(dates.map(date => [date, 0]));
  // Gitea can emit multiple buckets per day. Ignore days outside the shared range.
  for (const { timestamp, contributions } of payload) {
    if (!Number.isSafeInteger(timestamp) || timestamp < 0) throw new Error('Invalid timestamp');
    const date = isoDay(timestamp * 1000);
    if (Object.hasOwn(counts, date)) counts[date] = count(counts[date] + count(contributions));
  }
  return counts;
}

export function calendarLayout(dates: string[]) {
  const offset = new Date(dates[0]).getUTCDay();
  const weeks = Math.ceil((dates.length + offset) / 7);
  const months = dates.flatMap((date, index) => {
    if (!date.endsWith('-01')) return [];
    const column = Math.ceil((offset + index) / 7);
    return column <= weeks - 3 ? [{ column, month: Number(date.slice(5, 7)) }] : [];
  });
  return { offset, weeks, months };
}

// Both platforms use the same thresholds, including for sparse histories.
export function activityLevel(value: number | undefined) {
  if (value === undefined) return 'unknown';
  return value === 0 ? 0 : value < 4 ? 1 : value < 8 ? 2 : value < 13 ? 3 : 4;
}
