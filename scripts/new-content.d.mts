export interface Term {
  id: string;
  label: string;
}

export interface Taxonomy {
  categories: Term[];
  tags: Term[];
}

export function readTaxonomy(source: string): Taxonomy;

export function quote(value: string): string;

export function suggestSlug(title: string, date: string): string;

export function uniqueNoteId(base: string, taken: Set<string>): string;

export function postDocument(input: {
  title: string;
  description: string;
  date: string;
  category: string;
  tags: string[];
}): string;

export function noteDocument(input: {
  date: string;
  time: string;
  title?: string;
  tags: string[];
  offset?: string;
}): string;
