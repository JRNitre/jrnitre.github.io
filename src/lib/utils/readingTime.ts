/** Plain text from Markdown nodes. Count Han characters separately, but keep 3D, ESP32 and 0.16 together. */
export function getWordCount(text: string): number {
  return text.match(/\p{Unified_Ideograph}|[\p{Script=Latin}\p{N}]+(?:[’'][\p{Script=Latin}]+|[.,]\p{N}+)*/gu)?.length ?? 0;
}

export interface WritingEntry {
  body?: string;
  rendered?: { metadata?: Record<string, unknown> };
}

export function entryWordCount(entry: WritingEntry): number {
  const frontmatter = entry.rendered?.metadata?.frontmatter as { wordCount?: unknown } | undefined;
  const count = frontmatter?.wordCount;
  return typeof count === 'number' ? count : getWordCount(entry.body ?? '');
}

type DraftableEntry = WritingEntry & { data: { isDraft: boolean } };

export function writingStats(posts: DraftableEntry[], notes: DraftableEntry[]) {
  const sum = (entries: DraftableEntry[]) =>
    entries.reduce((total, entry) => total + (entry.data.isDraft ? 0 : entryWordCount(entry)), 0);
  const postWords = sum(posts);
  const noteWords = sum(notes);
  return { postWords, noteWords, total: postWords + noteWords };
}

export function getReadingTime(wordCount: number): number {
  if (wordCount === 0) return 1;
  return Math.max(1, Math.ceil(wordCount / 250));
}
