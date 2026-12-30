// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { initIsland, prepareIslandTransition } from '../../scripts/island';

function mount(page = '') {
  document.body.innerHTML = `
    <header id="top" data-posts="[]">
      <nav>
        <a href="/" class="identity"></a>
        <a href="/archive/" data-menu-text="posts"></a>
        <button class="more" aria-controls="header-menu" aria-expanded="false"></button>
        <button class="hamb" aria-controls="header-menu" aria-expanded="false"></button>
      </nav>
      <div id="header-menu" hidden>
        <div class="destinations"><a href="/archive/" data-menu-text="posts"></a></div>
        <div class="languages">
          <p data-menu-text="language"></p>
          <button data-menu-language="zh-CN">简体中文</button>
          <button data-menu-language="en">English</button>
        </div>
      </div>
      <button data-search></button><input id="query"><button data-act="clear"></button>
      <div id="results"></div>
    </header>${page}`;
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

it('opens the language group with the more button and restores focus on Escape', () => {
  const root = mount();
  const more = root.querySelector<HTMLButtonElement>('.more')!;
  const menu = root.querySelector<HTMLElement>('#header-menu')!;
  more.click();
  expect(menu.hidden).toBe(false);
  expect(more.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(menu.querySelector('[data-menu-language]'));

  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
  expect(menu.hidden).toBe(true);
  expect(more.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(more);
});

it('uses the same panel for mobile navigation and closes it when opening search', () => {
  const root = mount();
  const more = root.querySelector<HTMLButtonElement>('.more')!;
  const toggle = root.querySelector<HTMLButtonElement>('.hamb')!;
  const menu = root.querySelector<HTMLElement>('#header-menu')!;
  more.click();
  toggle.click();
  expect(menu.hidden).toBe(false);
  expect(more.getAttribute('aria-expanded')).toBe('false');
  expect(toggle.getAttribute('aria-expanded')).toBe('true');
  expect(document.activeElement).toBe(menu.querySelector('.destinations a'));

  root.querySelector<HTMLButtonElement>('[data-search]')!.click();
  expect(menu.hidden).toBe(true);
  expect(toggle.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement?.id).toBe('query');
});

it('switches both menus in place and reapplies the saved language to a replacement header', () => {
  const url = location.href;
  const root = mount();
  const more = root.querySelector<HTMLButtonElement>('.more')!;
  const english = root.querySelector<HTMLButtonElement>('[data-menu-language="en"]')!;
  more.click();
  english.click();
  expect(Array.from(root.querySelectorAll('[data-menu-text="posts"]'), (link) => link.textContent)).toEqual([
    'Writings',
    'Writings',
  ]);
  expect(root.querySelector('nav')?.lang).toBe('en');
  expect(english.getAttribute('aria-pressed')).toBe('true');
  expect(more.getAttribute('aria-expanded')).toBe('false');
  expect(document.activeElement).toBe(more);
  expect(location.href).toBe(url);
  expect(localStorage.getItem('blog-menu-language')).toBe('en');

  const replacement = mount();
  expect(replacement.querySelector('[data-menu-text="language"]')?.textContent).toBe('Language');
  expect(replacement.querySelector('.more')?.getAttribute('aria-label')).toBe('More');
  const chinese = replacement.querySelector<HTMLButtonElement>('[data-menu-language="zh-CN"]')!;
  chinese.click();
  expect(chinese.getAttribute('aria-pressed')).toBe('true');
  expect(replacement.querySelector('[data-menu-text="language"]')?.textContent).toBe('语言');
  localStorage.removeItem('blog-menu-language');
});

it('switches About in place and restores the selected draft after a Swup visit', () => {
  const page = `
    <main id="swup-shell" data-zh-title="关于" data-en-title="About">
      <article data-language-scope lang="zh-CN">
        <div data-language-variant lang="zh-CN"><p>你好</p></div>
        <div data-language-variant lang="en" hidden><p>Hi, <strong>JRNitre</strong></p></div>
        <img alt="题字" data-en-alt="Motto">
        <h2 data-en="Technical Skills">技术能力</h2>
        <dl data-language-variant lang="zh-CN"><dt>编程语言</dt><dd>C++</dd></dl>
        <dl data-language-variant lang="en" hidden><dt>Languages</dt><dd>C++</dd><dt>Tools</dt><dd>Codex</dd></dl>
        <button aria-label="1 次贡献" data-en-label="1 contribution"></button>
      </article>
    </main>`;
  const url = location.href;
  const visible = () => Array.from(document.querySelectorAll('[data-language-variant]:not([hidden])'), el => el.textContent);
  const root = mount(page);
  expect(visible()).toEqual(['你好', '编程语言C++']);
  root.querySelector<HTMLButtonElement>('[data-menu-language="en"]')!.click();
  expect(visible()).toEqual(['Hi, JRNitre', 'LanguagesC++ToolsCodex']);
  expect(document.title).toBe('About');
  expect(document.querySelector('article')?.lang).toBe('en');
  expect(document.querySelector('article button')?.getAttribute('aria-label')).toBe('1 contribution');
  expect(document.querySelector('img')?.alt).toBe('Motto');
  expect(location.href).toBe(url);

  mount();
  const replacement = mount(page);
  expect(visible()).toEqual(['Hi, JRNitre', 'LanguagesC++ToolsCodex']);
  expect(document.querySelector('h2')?.textContent).toBe('Technical Skills');
  replacement.querySelector<HTMLButtonElement>('[data-menu-language="zh-CN"]')!.click();
  expect(visible()).toEqual(['你好', '编程语言C++']);
  expect(document.querySelector('[hidden] strong')?.textContent).toBe('JRNitre');
  expect(document.querySelector('article button')?.getAttribute('aria-label')).toBe('1 次贡献');
  expect(document.querySelector('img')?.alt).toBe('题字');
  expect(document.title).toBe('关于');
  expect(location.href).toBe(url);
  localStorage.removeItem('blog-menu-language');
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
