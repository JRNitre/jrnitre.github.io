// @vitest-environment jsdom
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UI } from '../../config/ui';
import remarkLogic from '../../../plugins/remark/logic.mjs';
import remarkWordCount from '../../../plugins/remark/word-count.mjs';
import '../../scripts/logic-analyzer';

const processor = createMarkdownProcessor({
  remarkPlugins: [remarkWordCount, [remarkLogic, { title: UI.logic.title }]],
  syntaxHighlight: false,
});
const source = '~~~logic SPI <img src=x>\nstep = 1 us\nCLK: 00110011\n~~~';
const panel = () => document.querySelector('logic-analyzer')!;
const plot = () => panel().querySelector<HTMLElement>('.la-plot')!;
const readouts = () => Array.from(panel().querySelectorAll('.la-value'), item => item.textContent);
const buttons = () => panel().querySelectorAll<HTMLButtonElement>('button');

describe('logic analyzer in Markdown', () => {
  beforeEach(async () => {
    const { code } = await (await processor).render(source);
    document.body.innerHTML = code + code;
  });

  it('keeps a standalone static SVG, escapes labels and leaves unrelated fences alone', async () => {
    const { code, metadata } = await (await processor).render(source + '\n\n~~~ts\nconst x = 2;\n~~~');
    expect(code).toContain('class="la-static"');
    expect(code).toContain('M0 33H250V7H500V33H750V7H1000');
    expect(code).toContain('const x = 2;');
    expect(metadata.frontmatter.wordCount).toBe(0);
    expect(document.querySelector('img')).toBeNull();
    expect(panel().querySelector('.la-title')?.textContent).toBe('SPI <img src=x>');
  });

  it('isolates zoom, keyboard navigation, cursor measurement and reset between instances', () => {
    buttons()[2].click();
    expect(buttons()[1].textContent).toBe('2×');
    expect(document.querySelectorAll('.la-plot.is-zoomed')).toHaveLength(1);
    const keyboard = (el: Element, key: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    keyboard(plot(), 'ArrowRight');
    keyboard(panel().querySelector('.la-flag')!, 'End');
    expect(readouts()).toEqual(['8 µs', '6 µs', '2 µs', '500 kHz']);
    buttons()[1].click();
    expect(readouts()).toEqual(['2 µs', '6 µs', '4 µs', '250 kHz']);
    const first = panel();
    first.remove();
    document.body.prepend(first);
    expect(panel().querySelectorAll('.la-plot')).toHaveLength(1);
  });

  it('measures pointer selections, snaps edges and pans a zoomed view', () => {
    plot().setPointerCapture = vi.fn();
    const pointer = (type: string, x: number) => plot().dispatchEvent(
      new MouseEvent(type, { clientX: x, bubbles: true, button: 0 }));
    pointer('pointerdown', 315);
    pointer('pointerup', 315);
    expect(readouts()[0]).toBe('4 µs');
    buttons()[2].click();
    const before = plot().querySelector('path')!.getAttribute('d');
    pointer('pointerdown', 400);
    pointer('pointermove', 200);
    pointer('pointerup', 200);
    expect(plot().querySelector('path')!.getAttribute('d')).not.toBe(before);
    expect(readouts()[0]).toBe('4 µs');
  });

  it('shows the overview only when zoomed and scrubs to either limit', () => {
    const overview = panel().querySelector<HTMLElement>('.la-overview')!;
    expect(overview.hidden).toBe(true);
    buttons()[2].click();
    expect(overview.hidden).toBe(false);
    expect(overview.getAttribute('aria-valuetext')).toBe('2 µs – 6 µs');
    overview.setPointerCapture = vi.fn();
    overview.dispatchEvent(new MouseEvent('pointerdown', { clientX: 640, button: 0 }));
    expect(overview.getAttribute('aria-valuetext')).toBe('4 µs – 8 µs');
    overview.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home' }));
    expect(overview.getAttribute('aria-valuetext')).toBe('0 s – 4 µs');
    buttons()[1].click();
    expect(overview.hidden).toBe(true);
  });

  it('loads local files, preserves the current capture on failure and restores the article', async () => {
    const input = panel().querySelector('input')!;
    async function upload(text: string) {
      Object.defineProperty(input, 'files', { configurable: true, value: [{ name: 'demo.csv', size: 100, text: async () => text }] });
      input.dispatchEvent(new Event('change'));
      await Promise.resolve();
    }
    await upload('Time [us],A,B\n0,1,0\n100,0,1');
    expect(panel().querySelectorAll('.la-row')).toHaveLength(2);
    await upload('invalid');
    expect(panel().querySelector('.la-error')!.textContent).toBe(UI.logic.failed);
    expect(panel().querySelectorAll('.la-row')).toHaveLength(2);
    buttons()[3].click();
    expect(panel().querySelectorAll('.la-row')).toHaveLength(1);
    expect(buttons()[3].hidden).toBe(true);
  });
});
