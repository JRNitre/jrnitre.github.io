/** Archive URLs must always contain the ID, never the translated label. */
export function toPathSegment(id: string): string {
  if (!/^[A-Za-z]+$/.test(id)) throw new Error(`Invalid ID "${id}". Use English letters only.`);
  return id;
}
