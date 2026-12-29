// @vitest-environment jsdom
import { createMarkdownProcessor } from '@astrojs/markdown-remark';
import { describe, expect, it } from 'vitest';
import remarkRegister from '../../../plugins/remark/register.mjs';
import remarkWordCount from '../../../plugins/remark/word-count.mjs';
import { UI } from '../../config/ui';
import '../../scripts/register-map';

const processor = createMarkdownProcessor({
  remarkPlugins: [remarkWordCount, [remarkRegister, UI.register]],
  syntaxHighlight: false,
});
const sample = [
  '~~~register SPI_CR1 控制寄存器', 'width = 16', 'offset = 0x00', 'reset = 0', 'focus = BR',
  '6 SPE rw | 使能', '5:3 BR rw | 分频', '000 = PCLK ÷ 2', '010 = PCLK ÷ 8',
  '2 MSTR rw | 角色', '0 = 从机', '1 = 主机', '~~~',
].join('\n');
const render = async (markdown: string) => (await processor).render(markdown);
async function mount(markdown: string) {
  document.body.innerHTML = (await render(markdown)).code;
  return document.querySelector('register-map')!;
}
const read = (el: Element) => el.querySelector('output')!.value;

describe('register maps in Markdown', () => {
  it('renders descriptions statically, escapes author text and preserves other languages', async () => {
    const { code, metadata } = await render(sample.replace('控制寄存器', '<img>').replace('分频', '<script>') +
      '\n\n~~~ts\nexport const bit = 1;\n~~~');
    expect(code).not.toMatch(/<(?:script|img)>/);
    expect(code).toContain('PCLK ÷ 8');
    expect(code).toContain('export const bit = 1;');
    expect(code).not.toContain(' hidden');
    expect(metadata.frontmatter.wordCount).toBe(0);
  });

  it('merges bits in descending order and distinguishes both responsive layouts', async () => {
    const map = await mount(sample);
    const columns = (excluded: string) => [...map.querySelectorAll('.reg-cell:not([data-layout="' + excluded + '"]) .reg-bit')]
      .map(bit => Number(bit.textContent));
    expect(columns('narrow')).toEqual(Array.from({ length: 16 }, (_, i) => 15 - i));
    expect(columns('wide')).toEqual(columns('narrow'));
    expect(map.querySelector('[data-field="BR"] .reg-name')?.textContent).toBe('BR[2:0]');
    expect(map.querySelectorAll('[data-field="BR"] .reg-permission')).toHaveLength(3);
    expect(map.querySelector('.reg-cell:not(button)')?.textContent).toContain(UI.register.reserved);
    expect(map.querySelector('[data-detail="BR"] .reg-mask')?.textContent).toContain('0x0038');
  });

  it('switches explanations without writing and composes BR and MSTR only in this instance', async () => {
    const map = await mount(sample + '\n\n' + sample);
    const other = document.querySelectorAll('register-map')[1];
    const current = () => map.querySelector<HTMLElement>('.reg-detail:not([hidden])')!;
    const click = (selector: string) => map.querySelector<HTMLButtonElement>(selector)!.click();
    expect(current().dataset.detail).toBe('BR');
    click('[data-detail="BR"] [data-value="2"]');
    expect(read(map)).toContain('0x0010');
    click('[data-field="MSTR"]');
    expect(current().dataset.detail).toBe('MSTR');
    expect(current().textContent).toContain('角色');
    expect(read(map)).toContain('0x0010');
    click('[data-detail="MSTR"] [data-value="1"]');
    expect(read(map)).toBe('0x0014  ·  20  ·  0b0000 0000 0001 0100');
    expect(read(other)).toContain('0x0000');
    expect(other.querySelector('.reg-detail:not([hidden])')!.id).not.toBe(map.querySelector('[data-detail="BR"]')!.id);
    map.querySelector('[data-field="MSTR"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    expect(current().dataset.detail).toBe('BR');
    expect(document.activeElement).toBe(map.querySelector('[data-field="BR"]'));
    click('.reg-restore');
    expect(read(map)).toContain('0x0000');
  });

  it('preserves read-only and reserved bits and handles bit 31 without signed overflow', async () => {
    const map = await mount('~~~register TEST\nreset=0x7FFFFFFF\n31 TOP rw | high\n0 READY r | status\n0 = busy\n~~~');
    expect(map.querySelector('[data-detail="READY"] button, [data-detail="READY"] input')).toBeNull();
    expect(map.querySelector('[data-detail="TOP"] .reg-mask')?.textContent).toContain('0x80000000');
    const input = map.querySelector('input')!;
    input.value = '1';
    input.dispatchEvent(new Event('input'));
    expect(read(map)).toContain('0xFFFFFFFF  ·  4294967295');
    input.value = '2';
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    expect(input.value).toBe('1');
    expect(read(map)).toContain('0xFFFFFFFF');
  });

  it('links both halves of a field crossing bit 16 to one detail without requiring a reset value', async () => {
    const map = await mount('~~~register EXAMPLE\n0 EN rw | enable\n19:12 COUNT rw | count\n~~~');
    const halves = map.querySelectorAll<HTMLButtonElement>('[data-field="COUNT"]');
    expect(halves).toHaveLength(2);
    halves[1].click();
    expect(halves[0].getAttribute('aria-pressed')).toBe('true');
    expect(halves[0].getAttribute('aria-controls')).toBe(halves[1].getAttribute('aria-controls'));
    expect(map.querySelector('.reg-detail:not([hidden])')?.textContent).toContain('0x000FF000');
    expect(map.querySelector('output')).toBeNull();
    map.remove();
    document.body.append(map);
    expect(map.querySelectorAll('.reg-detail:not([hidden])')).toHaveLength(1);
  });

  it.each([
    'width=8\n8 X r | x', 'width=12\n0 X rw | x', 'width=8\nreset=0x100\n0 X rw | x',
    '0:2 X rw | x', '4:2 A rw | x\n2:0 B rw | y', '1 X rw | x\n0 X rw | y',
    '1:0 X rw | x\n1 = bad', '1 X rw | x\n1 = a\n1 = b', 'focus=NONE\n0 X rw | x',
  ])('rejects an invalid definition with its Markdown location: %s', body => {
    const file = { path: 'sample.md', fail(message: string) { throw new Error(message); } };
    const node = { type: 'code', lang: 'register', meta: 'TEST', value: body, position: { start: { line: 20 } } };
    expect(() => remarkRegister(UI.register)(node, file)).toThrow(/register sample\.md:2[1-3] /);
  });
});
