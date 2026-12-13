import { describe, expect, it } from 'vitest';
import { excerptFromBody } from '../utils/excerpt';

describe('excerptFromBody', () => {
  it('takes the first paragraph and skips headings, fences and lists', () => {
    const body = [
      '# 标题',
      '',
      '```ts',
      'const hidden = true;',
      '```',
      '',
      '- 一个列表项',
      '',
      '第一段 **加粗** 和 `代码`，还有 [链接](https://example.com)。',
      '',
      '第二段不应出现。',
    ].join('\n');
    expect(excerptFromBody(body)).toBe('第一段 加粗 和 代码，还有 链接。');
  });

  it('returns an empty string when the body has no prose', () => {
    expect(excerptFromBody('')).toBe('');
    expect(excerptFromBody(undefined)).toBe('');
    expect(excerptFromBody('## 只有标题\n\n- 列表\n\n> 引用')).toBe('');
  });

  it('joins the lines of one paragraph and stops at the blank line', () => {
    expect(excerptFromBody('第一行\n第二行\n\n下一段')).toBe('第一行 第二行');
  });

  it('truncates by code point and marks the cut', () => {
    const long = '中'.repeat(200);
    expect(Array.from(excerptFromBody(long, 10))).toHaveLength(11);
    expect(excerptFromBody(long, 10).endsWith('…')).toBe(true);
  });

  it('keeps identifiers with underscores intact', () => {
    expect(excerptFromBody('打开 snake_case 变量')).toBe('打开 snake_case 变量');
  });
});
