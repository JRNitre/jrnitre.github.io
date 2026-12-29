// @vitest-environment jsdom
import { expect, it } from 'vitest';
import { initIsland } from '../../scripts/island';

function mount() {
  document.body.innerHTML = `
    <header id="top" data-posts="[]">
      <nav><a href="/" class="identity"></a><button class="hamb"></button></nav>
      <button data-search></button><input id="query"><button data-act="clear"></button>
      <div id="results"></div><div id="mobile-links" hidden></div>
    </header>`;
  initIsland();
  return document.querySelector<HTMLElement>('#top')!;
}
it('uses the logo to dismiss search without following its home link', () => {
  const root = mount();
  const logo = root.querySelector<HTMLAnchorElement>('.identity')!;
  root.querySelector<HTMLButtonElement>('[data-search]')!.click();
  expect(document.activeElement?.id).toBe('query');
  expect(root.classList.contains('searching')).toBe(true);
  expect(logo.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))).toBe(
    false
  );
  expect(root.classList.contains('searching')).toBe(false);
  expect(logo.getAttribute('href')).toBe('/');
});
it('binds keyboard shortcuts only to the latest Swup header', () => {
  const old = mount();
  const current = mount();
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }));
  expect(old.classList.contains('searching')).toBe(false);
  expect(current.classList.contains('searching')).toBe(true);
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(current.classList.contains('searching')).toBe(false);
  expect(document.activeElement).toBe(current.querySelector('[data-search]'));
});
