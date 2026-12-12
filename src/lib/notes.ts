import { SITE_CONFIG, TAGS } from '../config/site';
import { LOCALE } from '../config/ui';
import { formatListDate } from './posts-core';

interface NoteSource {
  id: string;
  data: { pubDate: Date | string; tags: string[]; isDraft: boolean };
}

const clock = new Intl.DateTimeFormat(LOCALE.dates, {
  timeZone: SITE_CONFIG.timeZone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function toNote<E extends NoteSource>(entry: E) {
  const { pubDate, tags } = entry.data;
  // YAML turns an unquoted calendar date into midnight UTC. Quoted ISO
  // timestamps preserve explicit times, including midnight UTC.
  const dayOnly = typeof pubDate === 'string' ? pubDate.length === 10 : pubDate.getTime() % 86_400_000 === 0;
  const date = new Date(pubDate);
  const datetime = dayOnly ? date.toISOString().slice(0, 10) : date.toISOString();
  return {
    entry,
    anchor: `note-${entry.id}`,
    day: dayOnly ? datetime.replaceAll('-', '.') : formatListDate(date),
    time: dayOnly ? '' : clock.format(date),
    datetime,
    timestamp: dayOnly ? Number.MIN_SAFE_INTEGER : date.getTime(),
    tags: [...new Set(tags)].map((id) => TAGS.get(id) ?? id),
  };
}

/** Keep the timeline, existing month anchors and year navigation in sync. */
export function groupNotes<E extends NoteSource>(entries: E[], includeDrafts: boolean) {
  const notes = entries.filter((entry) => includeDrafts || !entry.data.isDraft).map(toNote)
    .sort((a, b) => b.day.localeCompare(a.day) || b.timestamp - a.timestamp || a.entry.id.localeCompare(b.entry.id));
  const years = new Map<number, { year: number; count: number; months: typeof notes[] }>();
  for (const note of notes) {
    const [year, month] = note.day.split('.').map(Number);
    if (!years.has(year)) {
      years.set(year, { year, count: 0, months: Array.from({ length: 12 }, () => []) });
    }
    const group = years.get(year)!;
    group.months[month - 1].push(note);
    group.count++;
  }
  return { groups: [...years.values()], total: notes.length };
}

export const monthId = (year: number, month: number) => `m${year}-${String(month).padStart(2, '0')}`;
