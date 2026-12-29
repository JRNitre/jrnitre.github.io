const text = (value) => ({ type: 'text', value });
const el = (tagName, name, children = [], props = {}) => ({
  type: 'element', tagName, children,
  properties: name ? { className: [name], ...props } : props,
});

// Line art on the same 16px grid as the checkboxes.
const icons = {
  save: 'M2.5 2.5h9l2 2v9h-11z M5 2.5v4h5v-4 M5 13.5v-4h6v4',
  search: 'M11 11l4 4 M12 7a5 5 0 1 1-10 0 5 5 0 1 1 10 0',
  层高: 'M1 6l3-4h8l3 4H1v2h14V6 M1 10h14v1H1z M1 13h14v1H1z',
  线宽: 'M1 3h14v3H1z M1 9v5m14-5v5 M1 11h14 M3 10l-2 1 2 1m10-2 2 1-2 1',
  接缝: 'M1.5 1.5h13v13h-13z M4 12v-1m1-2 1-1m2-1h1m2-1 1-1m0-2v-1',
  支撑: 'M1 1h14v14h-5V6H1z M2 8h6v7H2z M2 12l4-4m-2 7 4-4',
  筏层: 'M1 1h14v10H1z M1 12.5h14V15H1z M3 13l-1 2m4-2-1 2m4-2-1 2m4-2-1 2',
  支撑耗材: 'M3 2C0 2 0 14 3 14 M6 2C3 2 3 14 6 14 M9 2C6 2 6 14 9 14 M12 2a2.5 6 0 1 0 .1 0 M12 6v4',
  熨烫: 'M1 13h14 M1 10Q3 3 13 3l2 7z M8 8h4l-1-3z M14 3l1-2',
  墙: 'M1 2h14v12H1z M1 6h14M1 10h14 M8 2v4m-4 0v4m8-4v4m-4 0v4',
  填充: 'M1 1h14v14H1z M1 8l7-7m0 14 7-7M1 8l7 7m0-14 7 7M1 1l14 14M1 15 15 1',
  速度: 'M2 13a7 7 0 1 1 12 0z M8 11l4-6 M3 9h1m4-6v1m4 5h1',
  高级: 'M6 1h4l.5 2 2-.4 2 3-1.5 1.5v2l1.5 1.5-2 3-2-.4L10 15H6l-.5-2-2 .4-2-3L3 9V7L1.5 5.5l2-3 2 .4z M11 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
};

function icon(name) {
  const key = Object.keys(icons).find((key) => name.includes(key));
  const path = Object.hasOwn(icons, name) ? icons[name] : icons[key] ?? icons.高级;
  return el('svg', '', [el('path', '', [], { d: path })], {
    viewBox: '0 0 16 16', width: 16, height: 16, fill: 'none', stroke: 'currentColor', ariaHidden: 'true',
  });
}

function parse(node, file) {
  const tabs = [];
  let tab, group;
  const lines = node.value.split(/\r?\n/);
  function fail(i, message) {
    const line = (node.position?.start.line ?? 1) + i + 1;
    file.fail('slicer ' + (file.path || 'Markdown') + ':' + line + ' ' + message, node);
  }
  lines.forEach((raw, i) => {
    const line = raw.trim();
    if (!line) return;
    const title = line.match(/^\[(.+)\]$/)?.[1].trim();
    if (title) {
      if (tabs.some((t) => t.name === title)) fail(i, '分页名称重复');
      tab = { name: title, groups: [], line: i };
      tabs.push(tab);
      group = undefined;
      return;
    }
    if (!tab) fail(i, '请先用 [质量] 这样的标题声明分页');
    if (line.startsWith('#')) {
      const name = line.slice(1).trim();
      if (!name) fail(i, '分组名称不能为空');
      group = { name, rows: [], line: i };
      tab.groups.push(group);
      return;
    }
    const [, disabled, label, step, value] = line.match(/^(!?)\s*([^=]+?)\s*=\s*(\^?)\s*(.*)$/) ?? [];
    if (!label?.trim() || !value) fail(i, '请按「参数名 = 值」填写');
    const check = value.match(/^\[([xX ]?)\]$/);
    // Keep choices like “3D 蜂窝” intact. Only common units can touch the number.
    const number = value.match(/^([+-]?(?:\d+(?:\.\d+)?|\.\d+))(?:(?:\s+|(?=mm|cm|μm|°|%|层|秒|℃|s$))(.+))?$/);
    if (step && !number) fail(i, '步进框需要数值');
    if (!group) {
      group = { name: tab.name, rows: [], line: i };
      tab.groups.push(group);
    }
    group.rows.push({ label, disabled, step, check, number, value });
  });
  if (!tabs.length) fail(0, '参数表不能为空');
  for (const page of tabs) {
    if (!page.groups.length) fail(page.line, '分页中缺少参数');
    for (const section of page.groups) {
      if (!section.rows.length) fail(section.line, '分组中缺少参数');
    }
  }
  return tabs;
}

function row({ label, disabled, step, check, number, value }, ui) {
  const kind = check ? 'check' : step ? 'step' : number ? 'number' : 'select';
  const checked = check && !!check[1].trim();
  const content = [text(check ? (checked ? ui.enabled : ui.unchecked) : number?.[1] ?? value)];
  if (number?.[2]) content.push(el('span', 'slicer-unit', [text(' ' + number[2])]));
  const field = el('dd', 'slicer-field', content, { dataKind: kind, dataChecked: checked || undefined });
  const title = el('dt', '', [text(label)]);
  if (disabled) title.children.push(el('span', 'sr-only', [text('（' + ui.disabled + '）')]));
  return el('div', 'slicer-row', [title, field], { dataDisabled: disabled ? true : undefined });
}

function panel(node, ui, tabs) {
  const name = node.meta?.trim() || ui.preset;
  const button = (kind, label) => el('button', 'slicer-' + kind, [icon(kind)], {
    type: 'button', title: label, ariaLabel: label,
  });
  const toolbar = el('div', 'slicer-toolbar', [
    el('button', 'slicer-preset', [text(name)], { type: 'button', title: name, ariaExpanded: 'true', disabled: true }),
    el('input', 'slicer-query', [], { type: 'search', ariaLabel: ui.search, placeholder: ui.search, hidden: true }),
    button('save', ui.save),
    button('search', ui.search),
  ], { dataPagefindIgnore: 'all' });
  const pages = tabs.map((tab) => el('div', 'slicer-page', [
    el('div', 'slicer-category', [text(tab.name)]),
    ...tab.groups.map((group) => el('div', 'slicer-group', [
      el('div', 'slicer-heading', [icon(group.name), text(group.name)]),
      el('dl', '', group.rows.map((item) => row(item, ui))),
    ])),
  ]));
  return {
    hName: 'figure',
    hProperties: { className: ['slicer'], ariaLabel: name, dataSource: '~~~slicer ' + name + '\n' + node.value + '\n~~~\n' },
    hChildren: [toolbar, el('div', 'slicer-body', pages)],
  };
}

/** Render the settings as ordinary text before Expressive Code processes the other fences. */
export default function remarkSlicer(ui) {
  return (tree, file) => {
    function visit(node) {
      if (node.type !== 'code' || node.lang?.toLowerCase() !== 'slicer') {
        node.children?.forEach(visit);
        return;
      }
      node.data = panel(node, ui, parse(node, file));
      node.type = 'paragraph';
      node.children = [];
      delete node.lang;
      delete node.meta;
      delete node.value;
    }
    visit(tree);
  };
}
