import { toPathSegment } from './utils/path';

export interface Term {
  id: string;
  name: string;
}

/** IDs are used verbatim in URLs, including on case-insensitive filesystems. */
export function indexTerms(terms: readonly Term[]): ReadonlyMap<string, string> {
  const names = new Map<string, string>();
  const seen = new Set<string>();
  for (const { id, name } of terms) {
    toPathSegment(id);
    if (seen.has(id.toLowerCase())) throw new Error(`Duplicate ID "${id}" (case-insensitive).`);
    if (!name.trim()) throw new Error(`Missing display name for "${id}".`);
    seen.add(id.toLowerCase());
    names.set(id, name.trim());
  }
  return names;
}
