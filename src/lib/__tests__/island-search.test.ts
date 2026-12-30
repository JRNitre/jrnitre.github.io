// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { initIslandSearch } from '../../scripts/island-search';
import { searchPosts } from '../search';

vi.mock('../search', async importOriginal => ({
  ...await importOriginal<typeof import('../search')>(),
  searchPosts: vi.fn(),
}));

const post = {
  slug: 'demo', title: 'Vulkan', description: 'example', date: '2026.12.30',
  category: '图形学', categoryId: 'Graphics', tags: ['C++', 'Vulkan'], tagIds: ['Cpp', 'Vulkan'],
};

function setup() {
  vi.useFakeTimers();
  document.body.innerHTML = '<header><input id="query"><div id="results"></div></header>';
  const root = document.querySelector('header')!;
  root.dataset.posts = JSON.stringify([post]);
  const field = document.querySelector('input')!;
  const results = document.getElementById('results')!;
  const panel = initIslandSearch(root, new AbortController().signal);
  return { field, results, panel };
}

afterEach(() => {
  vi.useRealTimers();
  vi.resetAllMocks();
});

it('keeps a stale body response from replacing an archive selection', async () => {
  const { field, results, panel } = setup();
  let finish!: (hits: typeof post[]) => void;
  vi.mocked(searchPosts).mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  field.value = 'test';
  panel.update();
  await vi.advanceTimersByTimeAsync(130);
  field.value = '#C++';
  panel.update();
  finish([]);
  await vi.runAllTimersAsync();
  expect(results.querySelector('a')?.pathname).toBe('/archive/tag/Cpp/');
  expect(results.querySelectorAll('a')).toHaveLength(2);
});

it('keeps the selected result focused and treats code excerpts as text', async () => {
  const { field, results, panel } = setup();
  vi.mocked(searchPosts).mockResolvedValueOnce([{ ...post, excerpt: '&lt;img src=x&gt; <mark>Vulkan</mark>' }]);
  field.value = 'Vulkan';
  panel.update();
  field.focus();
  field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
  await vi.runAllTimersAsync();
  expect(results.querySelector('a')).toBe(document.activeElement);
  expect(results.querySelector('img')).toBeNull();
  expect(results.querySelector('span mark')?.textContent).toBe('Vulkan');
});

it('labels mixed destinations without requiring a scope and keeps the chapter link', async () => {
  const { field, results, panel } = setup();
  vi.mocked(searchPosts).mockResolvedValueOnce([{ ...post, hash: '#loader', section: 'Loader', excerpt: 'Vulkan Loader' }]);
  field.value = 'Vulkan';
  panel.update();
  await vi.runAllTimersAsync();
  expect([...results.querySelectorAll('a')].map(link => [
    link.querySelector('.match-kind')?.textContent, link.getAttribute('href'),
  ])).toEqual([
    ['标题', '/post/demo/'],
    ['标签', '/archive/tag/Vulkan/'],
    ['正文', '/post/demo/#loader'],
  ]);
});

it('identifies categories and descriptions and suppresses duplicate article links', async () => {
  const { field, results, panel } = setup();
  field.value = '图形';
  panel.update();
  expect(results.querySelector('.match-kind')?.textContent).toBe('分类');
  expect(results.querySelector('a')?.pathname).toBe('/archive/category/Graphics/');
  vi.mocked(searchPosts).mockResolvedValueOnce([{ ...post, excerpt: 'example' }]);
  field.value = 'example';
  panel.update();
  await vi.runAllTimersAsync();
  expect(results.querySelectorAll('a')).toHaveLength(1);
  expect(results.querySelector('.match-kind')?.textContent).toBe('摘要');
});
