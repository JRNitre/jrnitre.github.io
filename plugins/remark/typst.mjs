import { spawnSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import cli from '@flukxr/typst-cli';

const require = createRequire(import.meta.url);
const root = join(process.cwd(), 'typst');
const fonts = join(dirname(require.resolve('@embedpdf/fonts-sc')), '..', 'fonts');
const prelude = '#import "theme.typ": *\n#show: chapter-figure\n';

function compile(source, theme, file, node) {
  const { error, status, stderr, stdout } = spawnSync(cli.typstPath, [
    'compile', '--format', 'svg', '--root', root, '--font-path', fonts,
    '--input', `theme=${theme}`, '--diagnostic-format', 'short', '-', '-',
  ], {
    cwd: root, input: prelude + source, encoding: 'utf8', windowsHide: true,
    timeout: 60_000, maxBuffer: 8 * 1024 * 1024,
  });

  if (error || status !== 0) {
    const reason = error?.message || stderr.trim() || 'Typst failed to produce a single SVG';
    // Typst counts two prelude lines. Markdown counts the opening fence.
    const line = Number(reason.match(/<stdin>:(\d+):\d+: error:/)?.[1]);
    const start = node.position?.start.line ?? 1;
    const location = line > 2 ? start + line - 2 : start;
    file.fail(`Typst (${theme}) ${file.path ?? 'Markdown'}:${location}\n${reason}`, node);
  }
  const size = stdout.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
  if (!size || !Number(size[1]) || !Number(size[2])) file.fail('Empty Typst figure', node);
  // Package defaults (e.g. Fletcher arrows) often use pure black on a transparent page.
  const svg = theme === 'dark' ? stdout.replaceAll(/(stroke|fill)="#000000"/g, '$1="#c0caf5"') : stdout;
  return {
    src: 'data:image/svg+xml;base64,' + Buffer.from(svg).toString('base64'),
    width: Math.ceil(Number(size[1]) * 4 / 3),
    height: Math.ceil(Number(size[2]) * 4 / 3),
  };
}

/** Replace only Typst fences, before Expressive Code highlights ordinary code blocks. */
export default function remarkTypst({ defaultAlt = 'Typst' } = {}) {
  const cache = new Map();
  return (tree, file) => {
    function visit(node) {
      if (node.type !== 'code' || node.lang?.toLowerCase() !== 'typst') {
        node.children?.forEach(visit);
        return;
      }
      const meta = node.meta?.trim() ?? '';
      if (/^source(?:\s|$)/.test(meta)) {
        node.meta = meta.slice('source'.length).trim();
        return;
      }
      if (!node.value.trim()) file.fail('Empty Typst figure', node);
      const caption = meta.match(/(?:^|\s)caption="([^"]*)"/)?.[1];
      const alt = meta.match(/(?:^|\s)alt="([^"]*)"/)?.[1] ?? caption ?? defaultAlt;
      let images = cache.get(node.value);
      if (!images) {
        images = ['light', 'dark'].map((theme) => ({
          ...compile(node.value, theme, file, node), className: [`typst-${theme}`],
        }));
        if (cache.size >= 32) cache.delete(cache.keys().next().value);
        cache.set(node.value, images);
      }
      // HAST escapes author-provided text. SVG markup and styles stay isolated inside images.
      const children = images.map((image) => ({
        type: 'element', tagName: 'img', properties: { ...image, alt, loading: 'lazy', decoding: 'async' },
        children: [],
      }));
      if (caption) children.push({
        type: 'element', tagName: 'figcaption', properties: {},
        children: [{ type: 'text', value: caption }],
      });
      node.type = 'paragraph';
      node.children = [];
      node.data = { hName: 'figure', hProperties: { className: ['typst-figure'] }, hChildren: children };
      delete node.value;
      delete node.lang;
      delete node.meta;
    }
    visit(tree);
  };
}
