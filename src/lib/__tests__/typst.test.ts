import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { describe, expect, it } from 'vitest';
import remarkTypst from '../../../plugins/remark/typst.mjs';

const processor = createMarkdownProcessor({ remarkPlugins: [remarkTypst], syntaxHighlight: false });
const fence = (lang: string, body: string) => ['```' + lang, body, '```'].join('\n');

describe('Typst in Markdown', () => {
  it('produces two standalone SVGs with escaped text, even in a blockquote', async () => {
    const block = fence('typst caption="电流 <test>" alt="电路图"', '#text(fill: accent)[电流]');
    const { code } = await (await processor).render(block.replace(/^/gm, '> '));
    expect(code).toContain('<figure class="typst-figure">');
    expect(code).toContain('alt="电路图"');
    expect(code).toContain('<figcaption>电流 ');
    expect(code).not.toContain('<test>');
    const images = Array.from(code.matchAll(/base64,([^"]+)/g), ([, data]) => Buffer.from(data, 'base64').toString());
    expect(images).toHaveLength(2);
    for (const svg of images) expect(svg).toMatch(/^<svg .*viewBox=/);
    expect(images[0]).toContain('#0066cc');
    expect(images[1]).toContain('#7aa2f7');
  }, 15_000);

  it('leaves explicit source samples and other fenced languages as code', async () => {
    const md = [fence('typst source', '#invalid()'), fence('ts', 'const k = 1;')].join('\n\n');
    const { code } = await (await processor).render(md);
    expect(code).toContain('#invalid()');
    expect(code).toContain('const k = 1;');
    expect(code).not.toContain('typst-figure');
  });

  it('reports the original Markdown line when a figure fails', () => {
    const transform = remarkTypst();
    const node = { type: 'code', lang: 'typst', value: 'Hello\n#invalid()', position: { start: { line: 10 } } };
    const file = { path: 'demo.md', fail(message: string) { throw new Error(message); } };
    expect(() => transform(node, file)).toThrow('demo.md:12');
  }, 10_000);
});
