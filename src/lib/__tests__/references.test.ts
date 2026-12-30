import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { expect, it } from 'vitest';
import remarkReferences from '../../../plugins/remark/references.mjs';
import remarkWordCount from '../../../plugins/remark/word-count.mjs';

const processor = createMarkdownProcessor({
  remarkPlugins: [remarkReferences, remarkWordCount],
  syntaxHighlight: false,
});

it('moves only the final source lists and preserves labels, fragments and groups', async () => {
  const { code, metadata } = await (await processor).render(
    '正文\n\n## 相关资料\n\n- [A](https://example.org/#a)\n\n### C++\n\n- [B](https://example.org/b)'
  );
  expect(code).not.toContain('example.org');
  expect(metadata.frontmatter.wordCount).toBe(2);
  expect(metadata.frontmatter.referenceGroups).toMatchObject([
    { title: '', links: [{ label: 'A', url: 'https://example.org/#a' }] },
    { title: 'C++', links: [{ label: 'B', url: 'https://example.org/b' }] },
  ]);
});

it.each(['正文', '## 下一章', '- 补充说明', '- [本地](/local)'])('keeps mixed content in place: %s', async tail => {
  const { code, metadata } = await (await processor).render('## 参考链接\n\n- [A](https://example.org)\n\n' + tail);
  expect(metadata.frontmatter.referenceGroups).toBeUndefined();
  expect(code).toContain('example.org');
});
