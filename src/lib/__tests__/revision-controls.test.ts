// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { initToc } from '../../scripts/toc';

const button = () => document.querySelector<HTMLButtonElement>('[data-revisions-toggle]')!;
const open = () => button().getAttribute('aria-expanded') === 'true';
const desktop = { matches: true };
let notify: () => void;
const disconnect = vi.fn();

function mount(baseHeight: number, historyHeight: number) {
  document.body.innerHTML = `
    <div data-toc style="max-height: 700px; padding: 30px 10px">
      <div data-toc-panel>
        <button data-revisions-toggle aria-expanded="false"></button>
        <ol data-revisions-list></ol>
      </div>
    </div>`;
  const panel = document.querySelector<HTMLElement>('[data-toc-panel]')!;
  const list = document.querySelector<HTMLElement>('[data-revisions-list]')!;
  panel.getBoundingClientRect = () => ({ height: baseHeight + (open() ? historyHeight : 0) }) as DOMRect;
  list.getBoundingClientRect = () => ({ height: historyHeight }) as DOMRect;
  initToc();
  return (height: number) => {
    historyHeight = height;
    notify();
    vi.advanceTimersByTime(30);
  };
}

describe('revision disclosure in the reading rail', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    desktop.matches = true;
    vi.stubGlobal('matchMedia', (query: string) => query.includes('min-width') ? desktop : { matches: false });
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { notify = callback; }
      observe() {}
      disconnect = disconnect;
    });
  });
  afterEach(() => {
    document.body.innerHTML = '';
    initToc();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    disconnect.mockClear();
  });

  it('counts both paddings and changes only when the entire list fits', () => {
    const resize = mount(400, 240);
    expect(open()).toBe(true);
    resize(241);
    expect(open()).toBe(false);
    resize(240);
    expect(open()).toBe(true);
    resize(240);
    expect(open()).toBe(true);
  });

  it('leaves a long chapter list alone and respects manual choices until the next page', () => {
    const resize = mount(800, 150);
    expect(open()).toBe(false);
    button().click();
    resize(300);
    expect(open()).toBe(true);
    const old = button();
    const resizeNext = mount(100, 200);
    expect(disconnect).toHaveBeenCalledTimes(1);
    old.click();
    expect(old.getAttribute('aria-expanded')).toBe('true');
    expect(open()).toBe(true);
    button().click();
    resizeNext(50);
    expect(open()).toBe(false);
  });

  it('starts folded on small screens and re-evaluates the breakpoint on resize', () => {
    desktop.matches = false;
    mount(80, 120);
    expect(open()).toBe(false);
    desktop.matches = true;
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(30);
    expect(open()).toBe(true);
    desktop.matches = false;
    window.dispatchEvent(new Event('resize'));
    vi.advanceTimersByTime(30);
    expect(open()).toBe(false);
  });
});
