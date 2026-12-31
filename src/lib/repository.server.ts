import { mkdir, readFile, writeFile } from 'node:fs/promises';

export const repository = 'JRNitre/jrnitre.github.io';
const cache = '.cache/contributions';
const file = `${cache}/${repository.replace('/', '-')}-stars.json`;

function valid(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

// Share one public request across all pages. The deployment workflow caches this directory.
async function loadStars() {
  try {
    const response = await fetch(`https://api.github.com/repos/${repository}`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) throw new Error(String(response.status));
    const count = (await response.json()).stargazers_count;
    if (!valid(count)) throw new Error('Invalid star count');
    await mkdir(cache, { recursive: true }).then(() => writeFile(file, String(count))).catch(() => {});
    return count;
  } catch {
    const saved = await readFile(file, 'utf8').catch(() => '');
    console.warn('[github] Star count unavailable, using cached value if present');
    return /^\d+$/.test(saved) && valid(Number(saved)) ? Number(saved) : null;
  }
}

export const stars = loadStars();
