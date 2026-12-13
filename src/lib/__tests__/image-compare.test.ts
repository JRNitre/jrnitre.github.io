import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { describe, expect, it } from 'vitest';
import rehypeImageCompare from '../../../plugins/rehype/image-compare.mjs';
import { UI } from '../../config/ui';

const processor = createMarkdownProcessor({
  rehypePlugins: [[rehypeImageCompare, UI.imageCompare.labels]],
  syntaxHighlight: false,
});
const pair = '> ![左图](/before.webp)\n> ![右图](/after.webp)';
/** A post-shaped sample: the demo Markdown, reduced to the parts this test covers. */
const demo = [
  '## 圆弧上的台阶',
  '',
  '> [!compare] 同一圆弧的分层示意。',
  '> ![层高 0.32 mm，圆弧顶部有明显的宽台阶](./figures/layer-032.svg "0.32 mm")',
  '> ![层高 0.08 mm，台阶更密、更贴近圆弧](./figures/layer-008.svg "0.08 mm")',
  '',
  '```md',
  '> [!compare] 示例',
  '> ![a](/a.png)',
  '> ![b](/b.png)',
  '```',
  '',
  '![层高 0.08 mm 的完整圆弧截面](./figures/layer-008.svg)',
].join('\n');
/** vfile needs an absolute path; the file itself does not have to exist. */
const demoURL = pathToFileURL(join(process.cwd(), 'src', 'content', 'blog', 'fixture.md'));

describe('Markdown comparisons', () => {
  it('keeps local assets, labels and caption, and leaves its code sample alone', async () => {
    const { code, metadata } = await (await processor).render(demo, { fileURL: demoURL });
    expect(metadata.localImagePaths).toEqual(['./figures/layer-032.svg', './figures/layer-008.svg']);
    expect(code.match(/<figure class="image-compare">/g)).toHaveLength(1);
    expect(code.match(/<img /g)).toHaveLength(3);
    expect(code).toContain('<span class="compare-label">0.32 mm</span>');
    expect(code).toContain('<span class="compare-label">0.08 mm</span>');
    expect(code).toContain('<figcaption>同一圆弧');
    expect(code).toContain('[!compare]');
  });

  it('supports separate paragraphs, hard breaks and more than one comparison', async () => {
    const block = '> [!compare]\n>\n' + pair.replace(')\n', ')  \n');
    const { code } = await (await processor).render(block + '\n\n' + block);
    expect(code.match(/class="compare-frame"/g)).toHaveLength(2);
    expect(code).toContain('alt="左图"');
    expect(code).toContain('alt="右图"');
    expect(code).toContain(UI.imageCompare.labels.before);
    expect(code).toContain(UI.imageCompare.labels.after);
    expect(code).not.toContain('<figcaption>');
  });

  it('escapes label and caption text and preserves ordinary quotes', async () => {
    const block = '> [!compare] &lt;test&gt;\n' + pair.replace('before.webp)', 'before.webp "<script>")');
    const { code } = await (await processor).render(block + '\n\n> [!note]\n' + pair);
    expect(code).not.toContain('<script>');
    expect(code).not.toContain('<test>');
    expect(code).toContain('<blockquote>');
    expect(code).toContain('[!note]');
  });

  it('reports malformed comparisons instead of silently dropping content', () => {
    const transform = rehypeImageCompare(UI.imageCompare.labels);
    const file = { fail(message: string) { throw new Error(message); } };
    const marker = { type: 'text', value: '[!compare]' };
    const img = { tagName: 'img', properties: { src: '/a.png' } };
    for (const children of [[marker, img], [marker, img, img, img], [marker, img, img, { type: 'text', value: 'extra' }]]) {
      expect(() => transform({ tagName: 'blockquote', children }, file)).toThrow('exactly two Markdown images');
    }
  });
});
