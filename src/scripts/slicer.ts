import { UI } from '../config/ui';

const initialized = new WeakSet<HTMLElement>();
let sequence = 0;

function setup(panel: HTMLElement) {
  const preset = panel.querySelector<HTMLButtonElement>('.slicer-preset')!;
  const save = panel.querySelector<HTMLButtonElement>('.slicer-save')!;
  const search = panel.querySelector<HTMLButtonElement>('.slicer-search')!;
  const input = panel.querySelector<HTMLInputElement>('.slicer-query')!;
  const body = panel.querySelector<HTMLElement>('.slicer-body')!;
  const pages = Array.from(body.querySelectorAll<HTMLElement>('.slicer-page'));
  const id = 'slicer-' + ++sequence;
  const bar = document.createElement('div');
  bar.className = 'slicer-tabs';
  bar.role = 'tablist';
  bar.setAttribute('aria-label', preset.title);
  const tabs = pages.map((page, i) => {
    const tab = document.createElement('button');
    tab.type = 'button';
    tab.role = 'tab';
    tab.textContent = page.querySelector('.slicer-category')!.textContent;
    tab.id = id + '-tab-' + i;
    page.id = id + '-page-' + i;
    tab.setAttribute('aria-controls', page.id);
    tab.onclick = () => select(i);
    tab.onkeydown = (event) => {
      const count = pages.length;
      const target = {
        ArrowLeft: (i + count - 1) % count, ArrowRight: (i + 1) % count, Home: 0, End: count - 1,
      }[event.key];
      if (target === undefined) return;
      event.preventDefault();
      select(target);
      tabs[target].focus();
    };
    bar.append(tab);
    return tab;
  });
  body.before(bar);

  let active = 0;
  function select(index: number) {
    active = index;
    tabs.forEach((tab, i) => {
      tab.setAttribute('aria-selected', String(i === index));
      tab.tabIndex = i === index ? 0 : -1;
      pages[i].hidden = i !== index;
      pages[i].role = 'tabpanel';
      pages[i].setAttribute('aria-labelledby', tab.id);
      pages[i].tabIndex = 0;
    });
    body.scrollTop = 0;
  }

  const empty = document.createElement('div');
  empty.className = 'slicer-empty';
  empty.role = 'status';
  empty.setAttribute('data-pagefind-ignore', 'all');
  body.append(empty);
  function filter() {
    const query = input.value.trim().toLowerCase();
    bar.hidden = !!query;
    panel.classList.toggle('is-filtered', !!query);
    for (const page of pages) {
      page.removeAttribute('role');
      page.removeAttribute('aria-labelledby');
      page.removeAttribute('tabindex');
      const category = page.querySelector('.slicer-category')!.textContent;
      for (const group of page.querySelectorAll<HTMLElement>('.slicer-group')) {
        const heading = group.querySelector('.slicer-heading')!.textContent;
        const prefix = category + ' ' + heading + ' ';
        for (const row of group.querySelectorAll<HTMLElement>('.slicer-row')) {
          row.hidden = !(prefix + row.textContent).toLowerCase().includes(query);
        }
        group.hidden = !group.querySelector('.slicer-row:not([hidden])');
      }
      page.hidden = !page.querySelector('.slicer-group:not([hidden])');
    }
    empty.textContent = pages.every((page) => page.hidden) ? UI.slicer.empty : '';
    body.scrollTop = 0;
    if (!query) select(active);
  }

  function expand(open: boolean) {
    preset.setAttribute('aria-expanded', String(open));
    bar.hidden = body.hidden = !open;
  }
  preset.disabled = false;
  preset.onclick = () => expand(body.hidden);
  search.onclick = () => {
    const open = input.hidden;
    preset.hidden = open;
    input.hidden = !open;
    search.title = open ? UI.slicer.close : UI.slicer.search;
    search.setAttribute('aria-label', search.title);
    if (open) {
      expand(true);
      input.focus();
    } else {
      input.value = '';
      filter();
      search.focus();
    }
  };
  input.oninput = filter;
  input.onkeydown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      search.click();
    }
  };
  save.onclick = () => {
    const download = document.createElement('a');
    download.download = preset.title.replace(/[\\/:*?"<>|]/g, '-') + '.md';
    download.href = 'data:text/markdown;charset=utf-8,' + encodeURIComponent(panel.dataset.source!);
    download.click();
  };
  select(0);
  panel.classList.add('is-ready');
}

export function initSlicers() {
  document.querySelectorAll<HTMLElement>('.slicer').forEach((panel) => {
    if (initialized.has(panel)) return;
    setup(panel);
    initialized.add(panel);
  });
}
