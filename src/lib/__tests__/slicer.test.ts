// @vitest-environment jsdom
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import remarkSlicer from '../../../plugins/remark/slicer.mjs';
import { UI } from '../../config/ui';
import { initSlicers } from '../../scripts/slicer';

const processor = createMarkdownProcessor({
  remarkPlugins: [[remarkSlicer, UI.slicer]],
  syntaxHighlight: false,
});
const sample = [
  '~~~slicer 0.16mm High Quality @BBL X2D',
  '[质量]', '# 层高', '层高 = 0.16 mm', '# 接缝', '接缝位置 = 对齐', '智能斜拼 = [x]',
  '[支撑]', '开启支撑 = [ ]', '!类型 = 树状(自动)', '!移除小悬空 = [x]',
  '# 高级', '支撑外墙层数 = ^ -1 层',
  '~~~',
].join('\n');

describe('slicer settings in Markdown', () => {
  it('distinguishes compact units from infill patterns starting with digits', async () => {
    const { code } = await (await processor).render('~~~slicer\n[强度]\n密度 = 15%\n图案 = 3D 蜂窝\n~~~');
    document.body.innerHTML = code;
    expect(document.querySelector('.slicer-unit')?.textContent?.trim()).toBe('%');
    expect(document.querySelector('[data-kind="select"]')?.textContent).toBe('3D 蜂窝');
  });

  it('keeps values readable without JavaScript and escapes names, units and choices', async () => {
    const source = sample.replace('X2D', '<img src=x>').replace('对齐', '<script>').replace('mm\n#', '<svg onload=alert(1)>\n#');
    const { code } = await (await processor).render(source + '\n\n~~~md\n[质量]\n~~~');
    document.body.innerHTML = code;
    expect(document.querySelector('img,script,[onload]')).toBeNull();
    expect(document.querySelector('pre code')?.textContent).toContain('[质量]');
    expect(document.querySelectorAll('.slicer-page:not([hidden])')).toHaveLength(2);
    expect(document.querySelector('[data-kind="number"]')?.textContent).toBe('0.16 <svg onload=alert(1)>');
    expect(document.querySelector('[data-kind="select"]')?.textContent).toBe('<script>');
    expect(document.querySelector('[data-kind="step"]')?.textContent).toBe('-1 层');
    expect(document.querySelectorAll('[data-disabled] [data-checked]')).toHaveLength(1);
    expect(document.querySelector('[data-kind="check"]:not([data-checked])')?.textContent).toBe(UI.slicer.unchecked);
  });

  it.each(['层高 = 0.2', '[质量]\n层高 = ', '[质量]\n# 层高\n# 其他\n墙 = 1', '[质量]\n墙 = ^ 高', '[质量]\n[质量]'])(
    'reports invalid author input with a line number: %s', (body) => {
      const file = { path: 'sample.md', fail(message: string) { throw new Error(message); } };
      const node = { type: 'code', lang: 'slicer', value: body, position: { start: { line: 10 } } };
      expect(() => remarkSlicer(UI.slicer)(node, file)).toThrow(/slicer sample\.md:1[12] /);
    },
  );
});

describe('slicer reader controls', () => {
  beforeEach(async () => {
    document.body.innerHTML = (await (await processor).render(sample + '\n\n' + sample)).code;
    initSlicers();
  });
  const button = (name: string) => document.querySelector<HTMLButtonElement>('.slicer-' + name)!;
  const navigate = (element: Element, key: string) => element.dispatchEvent(new KeyboardEvent('keydown', { key }));

  it('isolates panels, handles keyboard navigation and avoids duplicate controls on Swup visits', () => {
    initSlicers();
    const tabs = document.querySelectorAll<HTMLButtonElement>('[role=tab]');
    expect(tabs.length).toBe(4);
    expect(new Set(Array.from(tabs, tab => tab.id)).size).toBe(4);
    navigate(tabs[0], 'ArrowLeft');
    expect(document.activeElement).toBe(tabs[1]);
    expect(tabs[1].getAttribute('aria-selected')).toBe('true');
    expect(tabs[2].getAttribute('aria-selected')).toBe('true');
    navigate(tabs[1], 'Home');
    expect(document.activeElement).toBe(tabs[0]);
    button('preset').click();
    expect(document.querySelector<HTMLElement>('.slicer-body')?.hidden).toBe(true);
    button('preset').click();
    expect(document.querySelector<HTMLElement>('.slicer-body')?.hidden).toBe(false);
  });

  it('filters all tabs and restores the last active tab on Escape', () => {
    const panel = document.querySelector('.slicer')!;
    const input = panel.querySelector('input')!;
    panel.querySelectorAll<HTMLButtonElement>('[role=tab]')[1].click();
    button('search').click();
    expect(document.activeElement).toBe(input);
    input.value = '0.16';
    input.dispatchEvent(new Event('input'));
    expect(panel.querySelectorAll('.slicer-row:not([hidden])')).toHaveLength(1);
    input.value = 'missing';
    input.dispatchEvent(new Event('input'));
    expect(panel.querySelector('[role=status]')?.textContent).toBe(UI.slicer.empty);
    navigate(input, 'Escape');
    expect(panel.querySelector('.slicer-page:not([hidden]) .slicer-category')?.textContent).toBe('支撑');
    expect(panel.querySelectorAll('.slicer-row[hidden]')).toHaveLength(0);
  });

  it('downloads a reusable fence including inactive pages', () => {
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      expect(this.download).toMatch(/\.md$/);
      expect(decodeURIComponent(this.href.split(',')[1]).trim()).toBe(sample);
    });
    try {
      button('save').click();
      expect(click).toHaveBeenCalledOnce();
    } finally {
      click.mockRestore();
    }
  });
});
