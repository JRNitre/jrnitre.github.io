const text = value => ({ type: 'text', value: String(value) });
const el = (tagName, name, children, props = {}) => ({
  type: 'element', tagName, properties: { className: ['reg-' + name], ...props }, children,
});
const span = (name, value) => el('span', name, [text(value)]);
const hex = (n, width) => '0x' + n.toString(16).toUpperCase().padStart(width / 4, '0');
const range = (hi, lo) => hi === lo ? String(lo) : hi + ':' + lo;

// Parse author data only at build time. Keep the line in the article for diagnostics.
function parse(node, file) {
  function fail(message, line = 0) {
    file.fail('register ' + (file.path || 'Markdown') + ':' + ((node.position?.start.line ?? 1) + line) + ' ' + message, node);
  }
  const [, name, title] = node.meta?.trim().match(/^([A-Za-z_]\w*)(?:\s+(.+))?$/) ?? [];
  if (!name) fail('请在 register 后填写寄存器名');
  const settings = new Map();
  const fields = [];
  const lines = node.value.split(/\r?\n/);
  lines.forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const n = index + 1;
    const setting = line.match(/^(width|offset|reset|focus)\s*=\s*(.+)$/);
    if (setting) {
      const [, key, value] = setting;
      if (settings.has(key)) fail('重复定义 ' + key, n);
      settings.set(key, { value, line: n });
      return;
    }
    const option = line.match(/^([01]+)\s*=\s*(.+)$/);
    if (option) {
      const field = fields.at(-1);
      if (!field) fail('请先定义位域，再列出编码', n);
      if (option[1].length !== field.size) fail('二进制编码长度与位域宽度不符', n);
      if (field.options.has(option[1])) fail('重复的二进制编码', n);
      field.options.set(option[1], option[2]);
      return;
    }
    const match = line.match(/^(\d+)(?::(\d+))?\s+([A-Za-z_]\w*)\s+([a-z][a-z0-9_]*)\s*\|\s*(.+)$/i);
    if (!match) fail('请按「5:3 BR rw | 说明」填写位域', n);
    const hi = Number(match[1]), lo = Number(match[2] ?? match[1]);
    if (lo > hi || hi >= 32) fail('位号越界或高低位顺序错误', n);
    if (fields.some(f => f.name === match[3])) fail('位域名重复', n);
    if (fields.some(f => hi >= f.lo && lo <= f.hi)) fail('位域重叠', n);
    fields.push({
      hi, lo, size: hi - lo + 1, name: match[3], access: match[4].toLowerCase(),
      description: match[5], options: new Map(), line: n,
    });
  });
  if (!fields.length) fail('至少需要一个位域');
  const width = Number(settings.get('width')?.value ?? 32);
  if (![8, 16, 32].includes(width)) fail('宽度必须为 8、16 或 32', settings.get('width').line);
  for (const field of fields) if (field.hi >= width) fail('位域超出寄存器宽度', field.line);
  function unsigned(key, bits) {
    const setting = settings.get(key);
    if (!setting) return;
    if (!/^(?:0x[\da-f]+|0b[01]+|\d+)$/i.test(setting.value) || Number(setting.value) >= 2 ** bits) {
      fail(key + ' 必须是 ' + bits + ' 位无符号数', setting.line);
    }
    return Number(setting.value);
  }
  const focus = settings.get('focus');
  if (focus && !fields.some(f => f.name === focus.value)) fail('找不到指定的位域 ' + focus.value, focus.line);
  return {
    name, title, width, offset: unsigned('offset', 32), reset: unsigned('reset', width),
    focus: focus?.value ?? fields[0].name, fields: fields.sort((a, b) => b.hi - a.hi),
  };
}

// The map follows the manual's high-to-low order. Both halves of a split field
// refer to one explanation and one value, including across the 15/16 boundary.
function diagram(reg, ui) {
  const cells = [];
  function segment(hi, lo, field, layout) {
    const size = hi - lo + 1;
    const bits = Array.from({ length: size }, (_, i) => span('bit', hi - i));
    const label = field ? field.name + (field.size > 1 ? '[' + range(hi - field.lo, lo - field.lo) + ']' : '') : ui.reserved;
    const children = [el('span', 'bits', bits), span('name', label)];
    if (field) {
      children.push(el('span', 'access', bits.map(() => span('permission', field.access))));
    }
    cells.push(el(field ? 'button' : 'div', 'cell', children, {
      style: 'grid-column:span ' + size, dataLayout: layout, dataField: field?.name,
      ...(field && { type: 'button', disabled: true, title: label,
        ariaLabel: ui.bits + ' ' + range(hi, lo) + ' ' + label + ' ' + field.access }),
    }));
  }
  for (let hi = reg.width - 1; hi >= 0;) {
    const field = reg.fields.find(f => f.lo <= hi && f.hi >= hi);
    const next = reg.fields.find(f => f.hi < hi);
    const lo = Math.max(field?.lo ?? (next ? next.hi + 1 : 0), Math.floor(hi / 16) * 16);
    const split = Math.floor(hi / 8) * 8;
    if (split > lo) {
      segment(hi, lo, field, 'wide');
      segment(hi, split, field, 'narrow');
      segment(split - 1, lo, field, 'narrow');
    } else segment(hi, lo, field);
    hi = lo - 1;
  }
  return el('div', 'diagram', cells, { dataColumns: Math.min(reg.width, 16) });
}

function explanation(field, reg, ui) {
  const { hi, lo, size, name, description, access, options } = field;
  const writable = ['rw', 'w', 'wo'].includes(access) && reg.reset !== undefined;
  const mask = (2 ** size - 1) * 2 ** lo;
  const labels = [
    span('range', ui.bits + ' ' + range(hi, lo)),
    span('symbol', name + (size > 1 ? '[' + (size - 1) + ':0]' : '')),
    span('mode', Object.hasOwn(ui.access, access) ? ui.access[access] + ' (' + access + ')' : access),
    span('mask', ui.mask + ' ' + hex(mask, reg.width)),
  ];
  const children = [el('div', 'detail-head', labels), span('description', description)];
  if (options.size) {
    children.push(el('div', 'options', Array.from(options, ([code, meaning]) => {
      const props = writable ? { type: 'button', disabled: true, dataValue: parseInt(code, 2) } : {};
      return el(writable ? 'button' : 'div', 'option', [span('code', code), span('meaning', meaning)], props);
    })));
  }
  if (writable && !options.size) {
    children.push(el('label', 'edit', [
      text(ui.fieldValue), el('input', 'input', [], { type: 'number', min: 0, max: 2 ** size - 1, step: 1, required: true }),
    ]));
  }
  return el('div', 'detail', children, { dataDetail: name, dataLo: lo, dataSize: size });
}

export default function remarkRegister(ui) {
  return (tree, file) => {
    function visit(node) {
      if (node.type !== 'code' || node.lang?.toLowerCase() !== 'register') {
        node.children?.forEach(visit);
        return;
      }
      const reg = parse(node, file);
      const { name, title, width, offset, reset, focus, fields } = reg;
      const meta = [];
      if (offset !== undefined) meta.push(span('offset', ui.offset + ' ' + hex(offset, 8)));
      if (reset !== undefined) meta.push(span('reset', ui.reset + ' ' + hex(reset, width)));
      meta.push(span('width', width + ' ' + ui.width), span('help', ui.help));
      const children = [
        el('div', 'title', [span('symbol', name), ...(title ? [span('caption', title)] : [])]),
        el('div', 'meta', meta),
        diagram(reg, ui),
        el('div', 'details', fields.map(field => explanation(field, reg, ui))),
      ];
      if (reset !== undefined) {
        children.push(el('div', 'result', [
          span('caption', ui.result), el('output', 'readout', []),
          el('button', 'restore', [text(ui.restore)], { type: 'button' }),
        ], { dataPagefindIgnore: 'all' }));
      }
      node.data = {
        hName: 'register-map',
        hProperties: { role: 'group', ariaLabel: name, dataWidth: width, dataReset: reset, dataFocus: focus },
        hChildren: children,
      };
      node.type = 'paragraph';
      node.children = [];
      delete node.lang;
      delete node.meta;
      delete node.value;
    }
    visit(tree);
  };
}
