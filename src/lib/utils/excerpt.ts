/**
 * A one-paragraph summary taken from the body, used when frontmatter has no `description`.
 *
 * Skips headings, code fences, tables, lists, quotes, images and raw HTML; keeps the first
 * paragraph of prose. Returns '' when the body has no such paragraph, so callers can fall back
 * to the title.
 */

/** Block-level Markdown that is not prose and must not become the summary. */
const NOT_PROSE = /^(#{1,6}\s|<|!\[|\||[-*+]\s|\d+[.)]\s|>|-{3,}$|_{3,}$|={3,}$|:::)/;

function stripInline(text: string): string {
  return text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    // Asterisks only: underscores appear in identifiers such as snake_case.
    .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function excerptFromBody(body: string | undefined, limit = 140): string {
  if (!body) return '';
  const paragraph: string[] = [];
  let fenced = false;
  for (const raw of body.replace(/\r\n?/g, '\n').split('\n')) {
    const line = raw.trim();
    if (/^(```|~~~)/.test(line)) {
      if (paragraph.length) break;
      fenced = !fenced;
      continue;
    }
    if (fenced) continue;
    if (!line) {
      if (paragraph.length) break;
      continue;
    }
    if (NOT_PROSE.test(line)) {
      if (paragraph.length) break;
      continue;
    }
    paragraph.push(line);
  }

  const text = stripInline(paragraph.join(' '));
  const characters = Array.from(text);
  if (characters.length <= limit) return text;
  return `${characters.slice(0, limit).join('').trimEnd()}…`;
}
