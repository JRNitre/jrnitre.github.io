// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { initIsland, prepareIslandTransition } from '../../scripts/island';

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

it('starts the next header at the current rendered size, including a partially closed search', () => {
  const current = mount();
  current.classList.add('reading');
  const finder = current.appendChild(document.createElement('div'));
  finder.className = 'finder';
  current.getBoundingClientRect = () => new DOMRect(0, 0, 318.5, 38);
  finder.getBoundingClientRect = () => new DOMRect(0, 0, 105, 38);
  const incoming = document.implementation.createHTMLDocument();
  incoming.body.innerHTML = '<header id="top"></header>';
  const next = incoming.getElementById('top')!;
  try {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    prepareIslandTransition(incoming);
    expect(next.hasAttribute('data-morph')).toBe(false);
    vi.stubGlobal('matchMedia', () => ({ matches: false }));
    prepareIslandTransition(incoming);
    expect(next.hasAttribute('data-morph')).toBe(true);
    expect(next.style.getPropertyValue('--previous-width')).toBe('318.5px');
    expect(next.style.getPropertyValue('--previous-finder')).toBe('105px');
    expect(next.style.width).toBe('');
  } finally {
    vi.unstubAllGlobals();
  }
});
