/** Dev only. Index Astro's rendered Markdown on demand, without a prior build. */
import type { APIRoute } from 'astro';
import { createIndex } from 'pagefind';
import { LOCALE } from '../config/ui';
import { getPublishedEntries } from './posts';

async function buildFiles(entries: Awaited<ReturnType<typeof getPublishedEntries>>) {
  const { index, errors } = await createIndex({ excludeSelectors: ['.expressive-code .gutter'] });
  if (!index) throw new Error(errors.join('\n'));
  try {
    for (const entry of entries) {
      const title = entry.data.title.replaceAll('&', '&amp;').replaceAll('<', '&lt;');
      const result = await index.addHTMLFile({
        url: `/post/${entry.id}/`,
        content: `<html lang="${LOCALE.lang}"><head><title>${title}</title></head><body><div data-pagefind-body>${entry.rendered?.html ?? ''}</div></body></html>`,
      });
      if (result.errors.length) throw new Error(result.errors.join('\n'));
    }
    const result = await index.getFiles();
    if (result.errors.length) throw new Error(result.errors.join('\n'));
    return new Map(result.files.map(({ path, content }) => [path, content]));
  } finally {
    await index.deleteIndex();
  }
}

let cache: { key: string; files: ReturnType<typeof buildFiles> } | undefined;

export const GET: APIRoute = async ({ params }) => {
  const entries = await getPublishedEntries();
  const key = JSON.stringify(entries.map(({ id, digest }) => [id, digest]));
  if (cache?.key !== key) {
    cache = { key, files: buildFiles(entries) };
  }
  const path = params.asset ?? '';
  const bytes = (await cache.files).get(path);
  if (!bytes) return new Response(null, { status: 404 });
  const type = path.endsWith('.js') ? 'text/javascript'
    : path.endsWith('.json') ? 'application/json' : 'application/octet-stream';
  return new Response(new Uint8Array(bytes), {
    headers: { 'Content-Type': type, 'Cache-Control': 'no-store' },
  });
};
