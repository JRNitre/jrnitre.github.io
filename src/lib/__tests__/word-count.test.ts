import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import remarkMath from 'remark-math';
import { describe, expect, it } from 'vitest';
import remarkWordCount from '../../../plugins/remark/word-count.mjs';
import { toPost } from '../posts-core';
import { entryWordCount, getWordCount, writingStats } from '../utils/readingTime';

const processor = createMarkdownProcessor({ remarkPlugins: [remarkWordCount, remarkMath], syntaxHighlight: false });
async function words(markdown: string) {
  const { metadata } = await (await processor).render(markdown);
  return metadata.frontmatter.wordCount;
}

describe('published writing', () => {
  it('counts individual Han characters, technical words and decimals', () => {
    expect(getWordCount('3D 打印，ESP32 与 Vulkan 0.16 mm')).toBe(8);
    expect(getWordCount('𠮷野家，Hello world!')).toBe(5);
    expect(getWordCount('…… 🖨️ !!!')).toBe(0);
  });

  it('keeps headings, link labels, tables, inline code and captions without URLs or image metadata', async () => {
    const article = [
      '## 层高', '', '**打印** [手册](https://example.com/guide) `ESP32`', '',
      '|参数|', '|---|', '|宽度|', '',
      '> [!compare] 对比', '> ![测试](/a.png)', '> ![测试](/b.png)', '',
      '~~~typst caption="图注" alt="图片说明"', '#text[hidden]', '~~~',
    ].join('\n');
    expect(await words(article)).toBe(2 + 5 + 4 + 2 + 2);
  });

  it('ignores formulas, code, HTML comments, slicer data and bare links', async () => {
    const article = [
      '<!-- 草稿 -->', '$x+y$', '', '$$', 'a = b', '$$', '',
      '```cpp', 'int main() {}', '```', '', '~~~slicer 预设', '[质量]', '层高 = 0.2 mm', '~~~', '',
      '<https://example.com>', '', 'https://example.com',
    ].join('\n');
    expect(await words(article)).toBe(0);
  });

  it('uses the exact same count for an article and its reading time', () => {
    const post = toPost({
      id: 'example', body: 'short',
      data: { title: 'Example', category: 'Guides', pubDate: new Date(), tags: [] },
      rendered: { metadata: { frontmatter: { wordCount: 251 } } },
    });
    expect(post).toMatchObject({ wordCount: 251, readingMinutes: 2 });
  });

  it('sums the two collections once, ignoring drafts even in previews and respecting zero counts', () => {
    const entry = (wordCount: number, isDraft = false) => ({
      body: 'unrendered markdown', data: { isDraft }, rendered: { metadata: { frontmatter: { wordCount } } },
    });
    expect(entryWordCount(entry(0))).toBe(0);
    expect(writingStats([entry(8), entry(12), entry(80, true)], [entry(4), entry(20, true)]))
      .toEqual({ postWords: 20, noteWords: 4, total: 24 });
    expect(writingStats([], [entry(2)]).total).toBe(2);
    expect(writingStats([], []).total).toBe(0);
  });
});
