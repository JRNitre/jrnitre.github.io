// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { initToc } from '../../scripts/toc';

function mount() {
  vi.stubGlobal('ResizeObserver', class {
    observe() {}
    disconnect() {}
  });
  vi.stubGlobal('matchMedia', () => ({ matches: false }));
  document.body.innerHTML = `
    <div data-toc>
      <div data-toc-panel>
        <button data-revisions-toggle aria-expanded="true"></button>
      </div>
    </div>`;
  initToc();
  return document.querySelector<HTMLButtonElement>('[data-revisions-toggle]')!;
}

afterEach(() => {
  document.body.innerHTML = '';
  initToc();
  vi.unstubAllGlobals();
});

it('preserves a manual fold on resize and allows reopening', () => {
  const toggle = mount();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  toggle.click();
  window.dispatchEvent(new Event('resize'));
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  toggle.click();
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
});

it('starts expanded on the next article and releases the previous button', () => {
  const previous = mount();
  previous.click();
  const current = mount();
  previous.click();
  expect(previous.getAttribute('aria-expanded')).toBe('false');
  expect(current.getAttribute('aria-expanded')).toBe('true');
});
