const {
  Plugin,
  PluginSettingTab,
  Setting,
  ItemView,
  Notice,
  MarkdownView,
  Modal,
  parseYaml,
  stringifyYaml,
} = require('obsidian');
const { spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const TYPE = 'mashiro-blog-preview';

function validate(root, vault) {
  if (!path.isAbsolute(root)) throw Error('请在插件设置中填写博客仓库绝对路径');
  for (const file of [
    'astro.config.mjs',
    'src/content/blog',
    'plugins/remark/register.mjs',
    'node_modules/astro/package.json',
  ]) {
    if (!fs.existsSync(path.join(root, file)))
      throw Error('请检查仓库路径及 pnpm install，缺少 ' + file);
  }
  const a = fs.realpathSync(root),
    b = fs.realpathSync(vault);
  for (const relative of [path.relative(a, b), path.relative(b, a)]) {
    if (!path.isAbsolute(relative) && relative !== '..' && !relative.startsWith('..' + path.sep))
      throw Error('Vault 和博客仓库必须分别存放，不能互相包含');
  }
}

function frontmatter(text) {
  const match = text.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m);
  const front = match?.index === 0 ? match[0] : '';
  if (!front && /^\uFEFF?---[ \t]*\r?\n/.test(text)) throw Error('请补全 YAML 结束分隔线');
  const data = front ? parseYaml(match[1]) || {} : {};
  return { data, front, raw: front ? match[1] : '' };
}
function prepare(text, title, convert = (body) => body) {
  const { data, front } = frontmatter(text);
  const meta = {
    title,
    category: 'Guides',
    tags: [],
    pubDate: day(Date.now()),
    isDraft: true,
  };
  for (const key of [
    'title',
    'category',
    'tags',
    'pubDate',
    'description',
    'heroImage',
    'createdDate',
    'updatedDate',
    'revisions',
    'aiAssisted',
  ]) {
    if (data[key] != null) meta[key] = data[key];
  }
  const body = convert(text.slice(front.length), meta);
  return '---\n' + stringifyYaml(meta).trimEnd() + '\n---\n' + body;
}

class Preview extends ItemView {
  getViewType() {
    return TYPE;
  }
  getDisplayText() {
    return 'MAShiro Blog';
  }
  getIcon() {
    return 'monitor';
  }
  async onOpen() {
    const el = this.contentEl;
    el.empty();
    el.addClass('mashiro-view');
    const bar = el.createDiv({ cls: 'mashiro-bar' });
    this.status = bar.createSpan({ text: '请在 Markdown 笔记中执行预览命令' });
    this.warnings = el.createEl('details', { cls: 'mashiro-warnings' });
    this.warnings.hidden = true;
    bar.createEl('button', { text: '手机宽度' }).onclick = (e) => {
      const narrow = !this.frame.classList.contains('is-narrow');
      this.frame.classList.toggle('is-narrow', narrow);
      e.currentTarget.textContent = narrow ? '恢复宽度' : '手机宽度';
    };
    bar.createEl('button', { text: '刷新' }).onclick = () => this.update(this.text, true);
    this.frame = el.createEl('iframe', {
      attr: {
        title: '博客预览',
        sandbox: 'allow-scripts allow-same-origin',
        referrerpolicy: 'no-referrer',
      },
    });
  }
  bind(plugin, view) {
    this.plugin = plugin;
    this.file = view.file;
    this.frame.src = 'about:blank';
    this.update(view.editor.getValue(), true);
  }
  update(text, force = false) {
    if (!this.file || (!force && text === this.text)) return;
    this.text = text;
    clearTimeout(this.timer);
    const id = (this.id = (this.id || 0) + 1);
    this.status.textContent = this.file.basename + ' · 正在渲染…';
    this.timer = setTimeout(
      () => {
        try {
          const { markdown, assets, warnings } = convertNote(
            this.app,
            this.plugin.settings.root,
            this.file,
            text
          );
          this.warnings.empty();
          this.warnings.hidden = !warnings.length;
          if (warnings.length) {
            this.warnings.createEl('summary', {
              text: '有 ' + warnings.length + ' 处引用需要检查',
            });
            for (const warning of warnings) this.warnings.createDiv({ text: warning });
          }
          if (!this.child) this.start();
          this.child.send({ id, markdown, assets });
        } catch (err) {
          this.status.textContent = err.message;
        }
      },
      force ? 0 : 500
    );
  }
  start() {
    const { root, node } = this.plugin.settings;
    const base = this.app.vault.adapter.getBasePath();
    validate(root, base);
    const worker = path.join(base, this.plugin.manifest.dir, 'server.cjs');
    const child = (this.child = spawn(node || 'node', [worker], {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
      env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
    }));
    let log = '';
    child.stderr.on('data', (chunk) => {
      log = (log + chunk).slice(-2500);
    });
    const failed = (message) => {
      if (this.child !== child) return;
      this.child = null;
      if (child.connected) child.disconnect();
      this.status.textContent = message;
      console.error('MAShiro Blog', message, log);
    };
    child.on('error', (err) => failed('请检查 Node.js 路径 · ' + err.message));
    child.on('exit', (code) => failed('预览进程已退出 (' + code + ')，请查看控制台并刷新'));
    child.on('message', (msg) => {
      if (this.child !== child || this.id !== msg.id) return;
      if (msg.error) {
        this.status.textContent = msg.error;
        console.error('MAShiro Blog', msg.error, log);
        return;
      }
      this.status.textContent = this.file.basename + ' · 已渲染';
      this.frame.src = msg.url + '?revision=' + msg.id;
    });
  }
  async onClose() {
    clearTimeout(this.timer);
    if (this.child?.connected) this.child.disconnect();
    this.child = null;
    this.file = null;
  }
}

class Options extends PluginSettingTab {
  constructor(plugin) {
    super(plugin.app, plugin);
    this.plugin = plugin;
  }
  display() {
    const el = this.containerEl;
    el.empty();
    el.createEl('p', { text: '仅连接可信的本机仓库。修改路径后关闭预览并重新打开。' });
    for (const [key, label] of [
      ['root', '博客仓库绝对路径'],
      ['node', 'Node.js 可执行文件'],
    ]) {
      new Setting(el).setName(label).addText((field) =>
        field.setValue(this.plugin.settings[key]).onChange((value) => {
          this.plugin.settings[key] = value.trim();
          return this.plugin.saveData(this.plugin.settings);
        })
      );
    }
    new Setting(el).setName('检查仓库与依赖目录').addButton((button) =>
      button.setButtonText('检查').onClick(() => {
        try {
          validate(this.plugin.settings.root, this.app.vault.adapter.getBasePath());
          new Notice('仓库结构和 Astro 依赖目录正常');
        } catch (err) {
          new Notice(err.message);
        }
      })
    );
  }
}

module.exports = class Blog extends Plugin {
  async onload() {
    this.settings = { root: '', node: 'node', ...(await this.loadData()) };
    this.addSettingTab(new Options(this));
    this.registerView(TYPE, (leaf) => new Preview(leaf));
    const workspace = this.app.workspace;
    installRevisions(this);
    installArticles(this);
    installPublisher(this);
    installManager(this);
    const current = () => workspace.getLeavesOfType(TYPE)[0];
    registerAction(this, {
      id: 'preview',
      name: '预览当前笔记',
      editorCallback: async (editor, view) => {
        if (!(view instanceof MarkdownView) || !view.file)
          return new Notice('请打开 Markdown 笔记');
        try {
          validate(this.settings.root, this.app.vault.adapter.getBasePath());
          const file = view.file;
          const leaf = current() || workspace.getLeaf('split', 'vertical');
          await leaf.setViewState({ type: TYPE, active: true });
          await workspace.revealLeaf(leaf);
          if (view.file === file) leaf.view.bind(this, view);
        } catch (err) {
          new Notice(err.message);
        }
      },
    });
    this.registerEvent(
      workspace.on('editor-change', (editor, view) => {
        const panel = current()?.view;
        if (panel instanceof Preview && view.file && view.file === panel.file)
          panel.update(editor.getValue());
      })
    );
  }
  onunload() {
    this.app.workspace.detachLeavesOfType(TYPE);
  }
};

function day(date) {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(new Date(date));
}

function readPost(text) {
  const m = text.match(/^\uFEFF?---[ \t]*\r?\n([\s\S]*?)^---[ \t]*\r?$/m);
  if (!m || m.index) return;
  const data = parseYaml(m[1]);
  if (
    !data?.title ||
    !data.category ||
    !data.pubDate ||
    (data.tags != null && !Array.isArray(data.tags))
  )
    return;
  const records = data.revisions ?? [];
  if (
    !Array.isArray(records) ||
    records.some(
      (r) =>
        typeof r?.version !== 'string' ||
        !r.date ||
        !Array.isArray(r.changes) ||
        r.changes.some((c) => typeof c !== 'string')
    )
  )
    throw Error('请在源码模式检查 revisions 的版本、日期及说明列表');
  return { raw: m[1], data, records };
}

function nextVersion(records) {
  const last = [...records].sort((a, b) => day(a.date).localeCompare(day(b.date))).pop();
  let value = last ? last.version.trim() : '1.0';
  if (last && !/\d+$/.test(value)) return '';
  if (last)
    do {
      value = value.replace(/\d+$/, (n) => String(BigInt(n) + 1n).padStart(n.length, '0'));
    } while (records.some((r) => normalize(r.version) === normalize(value)));
  return value;
}
function normalize(s) {
  return s.trim().replace(/^v?(?=\d)/i, 'v');
}

function revise(post, index, item) {
  const records = post.records.slice();
  if (item) records.splice(index, 1, { ...records[index], ...item });
  else records.splice(index, 1);
  const seen = new Set();
  let latest = '';
  for (const r of records) {
    const version = normalize(r.version);
    if (!version) throw Error('请填写版本号');
    if (seen.has(version)) throw Error('版本号重复：' + version);
    seen.add(version);
    const date = r.date instanceof Date ? day(r.date) : r.date;
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(Date.parse(date)) ||
      day(date) !== date
    )
      throw Error('请填写有效的修订日期');
    if (date < day(post.data.pubDate)) throw Error('修订日期不能早于发布日期');
    if (!r.changes.length || r.changes.some((c) => !c.trim())) throw Error('请填写每一条修订说明');
    if (date > latest) latest = date;
  }
  const patch = records.length ? { updatedDate: latest, revisions: records } : {};
  return patchFields(post, ['revisions', 'updatedDate'], patch);
}

function patchFields(post, keys, patch) {
  const expected = { ...post.data };
  for (const key of keys) delete expected[key];
  const lines = post.raw.split(/\r?\n/);
  let skip = false;
  const kept = lines.filter((line) => {
    if (/^[^\s#-]/.test(line)) skip = keys.includes(line.split(':', 1)[0].trim());
    return !skip || !line.trim() || /^#/.test(line);
  });
  const raw =
    kept.join('\n') + (Object.keys(patch).length ? stringifyYaml(patch).trimEnd() + '\n' : '');
  const actual = parseYaml(raw);
  if (!require('node:util').isDeepStrictEqual(actual, { ...expected, ...patch }))
    throw Error('无法安全更新此 YAML，请使用源码模式');
  return raw;
}

class RevisionDialog extends Modal {
  constructor(app, view, post, index, remove = false) {
    super(app);
    this.view = view;
    this.file = view.file;
    this.post = post;
    this.index = index;
    this.remove = remove;
  }
  onOpen() {
    const { post, index, contentEl: el } = this;
    const old = post.records[index];
    this.titleEl.setText(this.remove ? '删除修订' : old ? '编辑修订' : '添加修订');
    let version = old?.version ?? nextVersion(post.records);
    let date = old ? day(old.date) : [day(Date.now()), day(post.data.pubDate)].sort().pop();
    const changes = old?.changes.length ? [...old.changes] : [''];
    if (this.remove) {
      el.createEl('p', {
        text:
          '确定删除 ' +
          normalize(version) +
          ' 的修订记录？' +
          (post.records.length === 1 ? '删除后也会移除 revisions 和 updatedDate。' : ''),
      });
    } else {
      new Setting(el)
        .setName('版本号')
        .addText((t) => t.setValue(version).onChange((v) => (version = v)));
      new Setting(el).setName('修订日期').addText((t) => {
        t.inputEl.type = 'date';
        t.inputEl.min = day(post.data.pubDate);
        t.setValue(date).onChange((v) => (date = v));
      });
      el.createEl('h4', { text: '修订说明' });
      const list = el.createDiv();
      const draw = () => {
        list.empty();
        changes.forEach((value, i) => {
          const row = list.createDiv({ cls: 'mashiro-change' });
          const input = row.createEl('textarea', {
            attr: { placeholder: '第 ' + (i + 1) + ' 条修改说明' },
          });
          input.value = value;
          input.oninput = () => (changes[i] = input.value);
          const del = row.createEl('button', { text: '移除' });
          del.disabled = changes.length === 1;
          del.onclick = () => {
            changes.splice(i, 1);
            draw();
          };
        });
      };
      draw();
      el.createEl('button', { text: '＋ 添加一条说明' }).onclick = () => {
        changes.push('');
        draw();
        list.lastElementChild.firstElementChild.focus();
      };
    }
    const error = el.createEl('p', { cls: 'mashiro-error' });
    new Setting(el)
      .addButton((b) => b.setButtonText('取消').onClick(() => this.close()))
      .addButton((b) => {
        if (this.remove) b.setWarning();
        else b.setCta();
        b.setButtonText(this.remove ? '确认删除' : '保存').onClick(() => {
          try {
            const editor = this.view.editor;
            const now = readPost(editor.getValue());
            if (!this.file || this.file !== this.view.file || now?.raw !== post.raw)
              throw Error('笔记或属性已更改，请关闭后重新打开');
            const raw = revise(
              post,
              index,
              this.remove
                ? null
                : { version: version.trim(), date, changes: changes.map((c) => c.trim()) }
            );
            editor.replaceRange(
              raw,
              { line: 1, ch: 0 },
              { line: post.raw.split('\n').length, ch: 0 }
            );
            this.close();
          } catch (err) {
            error.textContent = err.message;
          }
        });
      });
  }
}

function renderHistory(el, app, view, post) {
  const action = (parent, text, i, remove = false) => {
    parent.createEl('button', { text }).onclick = () =>
      new RevisionDialog(app, view, post, i, remove).open();
  };
  const header = el.createDiv({ cls: 'mashiro-line' });
  header.createEl('strong', { text: '修订历史' });
  action(header, '＋ 添加修订', post.records.length);
  post.records
    .map((r, i) => ({ r, i }))
    .sort((a, b) => day(b.r.date).localeCompare(day(a.r.date)) || b.i - a.i)
    .forEach(({ r, i }) => {
      const line = el.createDiv({ cls: 'mashiro-line' });
      line.createEl('strong', { text: normalize(r.version) });
      line.createEl('time', { text: day(r.date) });
      action(line, '编辑', i);
      action(line, '删除', i, true);
      const ul = el.createEl('ul');
      for (const text of r.changes) ul.createEl('li', { text });
    });
}

function installRevisions(plugin) {
  const { app } = plugin;
  const ws = app.workspace;
  const panels = new Map();
  function clear(view) {
    const old = panels.get(view);
    if (!old) return;
    panels.delete(view);
    old.host.classList.remove('mashiro-post');
    old.el.remove();
  }
  function sync(view) {
    const host = view.contentEl.querySelector(
      '.markdown-source-view:not(.is-source-mode) .metadata-container'
    );
    let post;
    try {
      if (host && view.file && view.getMode() === 'source' && !view.getState().source)
        post = readPost(view.editor.getValue());
    } catch {
      /* Keep native properties for malformed YAML. */
    }
    const old = panels.get(view);
    if (!post) return clear(view);
    if (
      old?.host === host &&
      old.el.parentElement === host &&
      old.raw === post.raw &&
      old.file === view.file
    )
      return;
    clear(view);
    const el = host.createDiv({ cls: 'mashiro-history', attr: { contenteditable: 'false' } });
    try {
      renderHistory(el, app, view, post);
      panels.set(view, { host, el, raw: post.raw, file: view.file });
      host.classList.add('mashiro-post');
    } catch {
      el.remove();
    }
  }
  let timer;
  const observers = new Map();
  function refresh() {
    const views = new Set(
      ws
        .getLeavesOfType('markdown')
        .map((l) => l.view)
        .filter((v) => v instanceof MarkdownView)
    );
    for (const [view, observer] of observers)
      if (!views.has(view)) {
        observer.disconnect();
        observers.delete(view);
        clear(view);
      }
    for (const view of views) {
      if (!observers.has(view)) {
        const observer = new MutationObserver((events) => {
          if (
            events.some((e) =>
              [...e.addedNodes, ...e.removedNodes].some(
                (n) =>
                  n.nodeType === 1 &&
                  (n.matches('.metadata-container,.mashiro-history') ||
                    n.querySelector('.metadata-container'))
              )
            )
          )
            schedule();
        });
        observer.observe(view.contentEl, { childList: true, subtree: true });
        observers.set(view, observer);
      }
      sync(view);
    }
  }
  function schedule() {
    clearTimeout(timer);
    timer = setTimeout(refresh, 150);
  }
  for (const event of ['layout-change', 'file-open', 'active-leaf-change', 'editor-change'])
    plugin.registerEvent(ws.on(event, schedule));
  ws.onLayoutReady(schedule);
  plugin.register(() => {
    clearTimeout(timer);
    for (const observer of observers.values()) observer.disconnect();
    for (const view of panels.keys()) clear(view);
  });
  registerAction(plugin, {
    id: 'revisions',
    name: '管理修订历史',
    editorCallback: (_, view) => {
      try {
        if (!(view instanceof MarkdownView)) return;
        const post = readPost(view.editor.getValue());
        if (!post) throw Error('需要 title、category 和 pubDate');
        const modal = new Modal(app);
        modal.titleEl.setText('MAShiro Blog');
        modal.contentEl.addClass('mashiro-history');
        renderHistory(modal.contentEl, app, view, post);
        modal.contentEl.addEventListener(
          'click',
          (e) => {
            if (e.target.closest('button')) modal.close();
          },
          { capture: true }
        );
        modal.open();
      } catch (err) {
        new Notice(err.message);
      }
    },
  });
}

function taxonomy(root) {
  const source = fs.readFileSync(path.join(root, 'src/config/site.ts'), 'utf8');
  function terms(key) {
    const block = source.split('export const ' + key + ' = indexTerms([')[1]?.split(']);')[0];
    const entries = [
      ...(block || '').matchAll(/^\s*\{\s*id:\s*['"](\w+)['"],\s*name:\s*['"]([^'"]+)['"]/gm),
    ];
    if (!entries.length) throw Error('无法读取 site.ts 中的 ' + key);
    return Object.fromEntries(entries.map(([, id, name]) => [id, name + ' · ' + id]));
  }
  return { categories: terms('CATEGORIES'), tags: terms('TAGS') };
}

function articlePatch(form, original, terms) {
  const patch = { ...form, title: form.title.trim(), tags: form.tags.filter(Boolean) };
  if (!patch.title) throw Error('请填写文章标题');
  if (!Object.hasOwn(terms.categories, patch.category)) throw Error('请选择已注册的分类');
  if (patch.tags.some((t) => !Object.hasOwn(terms.tags, t))) throw Error('请移除未注册标签');
  if (new Set(patch.tags).size !== patch.tags.length) throw Error('标签不能重复');
  if (!patch.pubDate || !patch.createdDate) throw Error('请填写创建和发布日期');
  const dates = (original.revisions ?? []).map((r) => day(r.date)).sort();
  if (dates[0] < patch.pubDate) throw Error('发布日期不能晚于最早修订');
  if (dates.length) patch.updatedDate = dates.at(-1);
  else if (!patch.updatedDate) delete patch.updatedDate;
  if (patch.updatedDate && patch.updatedDate < patch.pubDate)
    throw Error('更新日期不能早于发布日期');
  for (const key of ['description', 'heroImage']) {
    patch[key] = patch[key].trim();
    if (!patch[key]) delete patch[key];
  }
  return patch;
}

function showArticle(plugin, view) {
  const { app } = plugin;
  const terms = taxonomy(plugin.settings.root);
  const file = view?.file;
  const post = frontmatter(view?.editor.getValue() || '');
  const d = post.data;
  if (typeof d !== 'object' || Array.isArray(d)) throw Error('请检查 YAML 属性');
  const today = day(Date.now());
  const form = {
    title: d.title ?? file?.basename ?? '',
    description: d.description ?? '',
    category: d.category ?? 'Guides',
    tags: [...(Array.isArray(d.tags) ? d.tags : d.tags ? [d.tags] : [])],
    createdDate: day(d.createdDate || d.pubDate || today),
    pubDate: day(d.pubDate || today),
    updatedDate: d.updatedDate ? day(d.updatedDate) : '',
    heroImage: d.heroImage ?? '',
    aiAssisted: !!d.aiAssisted,
    isDraft: d.isDraft ?? !d.pubDate,
  };
  const modal = new Modal(app);
  modal.titleEl.setText(view ? '编辑博客属性' : '新建博客文章');
  const el = modal.contentEl;
  let name = '';
  if (!view)
    new Setting(el)
      .setName('文件名（不含 .md）')
      .addText((t) => t.onChange((v) => (name = v.trim())));
  const field = (label, key, type = 'text') =>
    new Setting(el).setName(label).addText((t) => {
      t.inputEl.type = type;
      t.setValue(String(form[key])).onChange((v) => (form[key] = v));
    });
  field('文章标题', 'title');
  new Setting(el)
    .setName('摘要')
    .addTextArea((t) => t.setValue(form.description).onChange((v) => (form.description = v)));
  function select(label, choices, current, change) {
    new Setting(el).setName(label).addDropdown((t) => {
      t.addOption('', '请选择').addOptions(choices);
      if (current && !Object.hasOwn(choices, current)) t.addOption(current, '未注册：' + current);
      t.setValue(current || '').onChange(change);
    });
  }
  const destination = el.createEl('p', { cls: 'mashiro-destination' });
  function showDestination() {
    try {
      destination.setText(
        view && form.category === d.category
          ? '当前路径：' + file.path
          : '保存目录：' + categoryDir(terms, form.category)
      );
    } catch (e) {
      destination.setText(e.message);
    }
  }
  select('分类', terms.categories, form.category, (v) => {
    form.category = v;
    showDestination();
  });
  showDestination();
  const count = el.createEl('h4');
  const chips = el.createDiv({ cls: 'mashiro-tags' });
  function drawTags() {
    count.setText('标签 · 已选 ' + form.tags.length);
    chips.empty();
    for (const id of new Set([...Object.keys(terms.tags), ...form.tags])) {
      const chip = chips.createEl('button', { text: terms.tags[id] || '未注册：' + id });
      chip.setAttribute('aria-pressed', String(form.tags.includes(id)));
      chip.onclick = () => {
        if (form.tags.includes(id)) form.tags = form.tags.filter((t) => t !== id);
        else form.tags.push(id);
        drawTags();
      };
    }
  }
  drawTags();
  field('创建日期', 'createdDate', 'date');
  field('发布日期', 'pubDate', 'date');
  if (d.revisions?.length) new Setting(el).setName('更新日期').setDesc('由最新修订日期自动维护');
  else field('更新日期（可选）', 'updatedDate', 'date');
  const cover = field('封面路径', 'heroImage');
  cover.addButton((b) =>
    b.setButtonText('选择图片').onClick(() => {
      const { FuzzySuggestModal } = require('obsidian');
      new (class extends FuzzySuggestModal {
        getItems() {
          return app.vault.getFiles().filter((f) => imageExt.test(f.name));
        }
        getItemText(f) {
          return f.path;
        }
        onChooseItem(f) {
          form.heroImage = f.path;
          cover.controlEl.querySelector('input').value = f.path;
        }
      })(app).open();
    })
  );
  for (const [key, label] of [
    ['aiAssisted', 'AI 辅助'],
    ['isDraft', '草稿'],
  ])
    new Setting(el)
      .setName(label)
      .addToggle((t) => t.setValue(form[key]).onChange((v) => (form[key] = v)));
  const error = el.createEl('p', { cls: 'mashiro-error' });
  new Setting(el)
    .addButton((b) => b.setButtonText('取消').onClick(() => modal.close()))
    .addButton((b) =>
      b
        .setCta()
        .setButtonText(view ? '保存' : '创建')
        .onClick(async () => {
          b.setDisabled(true);
          try {
            const patch = articlePatch(form, d, terms);
            if (view) {
              const editor = view.editor;
              const target =
                patch.category !== d.category
                  ? categoryDir(terms, patch.category) + '/' + file.name
                  : file.path;
              const move = target !== file.path;
              if (move) await prepareTarget(app.vault, target);
              if (
                !file ||
                view.file !== file ||
                frontmatter(editor.getValue()).front !== post.front
              )
                throw Error('笔记或属性已更改，请重新打开');
              if (post.front)
                editor.replaceRange(
                  patchFields(post, Object.keys(form), patch),
                  { line: 1, ch: 0 },
                  { line: post.raw.split('\n').length, ch: 0 }
                );
              else
                editor.replaceRange('---\n' + stringifyYaml(patch).trimEnd() + '\n---\n\n', {
                  line: 0,
                  ch: 0,
                });
              if (move) {
                await view.save();
                await moveArticle(app, file, target, patch.category);
              }
            } else {
              if (!name || /[\\/:*?"<>|]|[. ]$|\.md$/i.test(name))
                throw Error('请填写有效文件名，不含扩展名和目录');
              const target = categoryDir(terms, patch.category) + '/' + name + '.md';
              await prepareTarget(app.vault, target);
              const created = await app.vault.create(
                target,
                '---\n' + stringifyYaml(patch).trimEnd() + '\n---\n\n## 前言\n\n'
              );
              await app.workspace.getLeaf('tab').openFile(created);
            }
            modal.close();
          } catch (e) {
            error.textContent = e.message;
            b.setDisabled(false);
          }
        })
    );
  modal.open();
}
function installArticles(plugin) {
  function open(view) {
    try {
      validate(plugin.settings.root, plugin.app.vault.adapter.getBasePath());
      showArticle(plugin, view);
    } catch (e) {
      new Notice(e.message);
    }
  }
  registerAction(plugin, { id: 'new-post', name: '新建博客文章', callback: () => open() });
  registerAction(plugin, {
    id: 'post-fields',
    name: '编辑博客属性',
    editorCallback: (_, view) => {
      if (view instanceof MarkdownView) open(view);
    },
  });
}

const imageExt = /\.(png|jpe?g|webp|gif|avif|svg)$/i;
function convertNote(app, root, file, text, publishSlug) {
  const warnings = new Set(),
    assets = new Map();
  const vault = fs.realpathSync(app.vault.adapter.getBasePath());
  const posts = path.resolve(root, 'src/content/blog');
  function asset(f) {
    const source = fs.realpathSync(path.resolve(vault, f.path));
    const relative = path.relative(vault, source);
    if (relative.startsWith('..') || path.isAbsolute(relative)) throw Error('附件位于 Vault 之外');
    const stat = fs.statSync(source);
    const name =
      require('node:crypto')
        .createHash('sha256')
        .update(
          publishSlug ? fs.readFileSync(source) : f.path + ':' + stat.size + ':' + stat.mtimeMs
        )
        .digest('hex') + path.extname(f.name).toLowerCase();
    assets.set(name, { source, name });
    return '/mashiro-assets/' + name;
  }
  const find = (target) => app.metadataCache.getFirstLinkpathDest(target, file.path);
  const escape = (s) =>
    s.replace(/[&"<>]/g, (c) => ({ '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;' })[c]);
  const label = (s) => s.replace(/[\\[\]]/g, '\\$&');
  function wiki(raw, bang, value) {
    const [target, alias] = value.split('|');
    const [key, heading] = target.split('#');
    const f = key ? find(key) : file;
    const title = alias || key.split('/').pop() || heading || file.basename;
    if (f && (imageExt.test(f.name) || /\.pdf$/i.test(f.name))) {
      const url = asset(f);
      if (!bang || !imageExt.test(f.name)) return '[' + label(title) + '](' + url + ')';
      const size = alias?.match(/^(\d+)(?:x(\d+))?$/);
      if (size)
        return (
          '<img src="' +
          url +
          '" alt="' +
          escape(f.basename) +
          '" width="' +
          size[1] +
          '"' +
          (size[2] ? ' height="' + size[2] + '"' : '') +
          '>'
        );
      return '![' + label(alias || f.basename) + '](' + url + ')';
    }
    if (!bang && (!f || f.extension === 'md')) {
      const slug = (f?.basename || key.split('/').pop()).replace(/\.md$/i, '').toLowerCase();
      const anchor = heading
        ? '#' + encodeURIComponent(heading.toLowerCase().replace(/ /g, '-'))
        : '';
      if (f === file)
        return (
          '[' + label(title) + '](/post/' + (publishSlug || 'obsidian-preview') + '/' + anchor + ')'
        );
      if (/^[a-z0-9_-]+$/.test(slug)) {
        const article = ['.md', '.mdx']
          .map((ext) => path.join(posts, slug + ext))
          .find((p) => fs.existsSync(p));
        if (article && !frontmatter(fs.readFileSync(article, 'utf8')).data.isDraft)
          return '[' + label(title) + '](/post/' + slug + '/' + anchor + ')';
      }
    }
    warnings.add('未匹配到正式文章或支持的附件：' + target);
    return raw;
  }
  function markdownImage(raw, alt, target) {
    if (/^(?:https?:|\/|data:|#)/i.test(target)) return raw;
    let key = target;
    try {
      key = decodeURIComponent(target);
    } catch {}
    const f = find(key);
    if (f && imageExt.test(f.name)) return '![' + alt + '](' + asset(f) + ')';
    const local = path.resolve(posts, key);
    if (!local.startsWith(posts + path.sep) || !fs.existsSync(local)) {
      warnings.add('未找到图片：' + target);
      return label(alt || target);
    }
    return raw;
  }
  const markdown = prepare(text, file.basename, (body, meta) => {
    if (publishSlug) meta.isDraft = false;
    if (meta.heroImage && !/^(?:https?:|\/)/i.test(meta.heroImage)) {
      const f = find(meta.heroImage);
      if (f && imageExt.test(f.name)) meta.heroImage = asset(f);
      else warnings.add('未找到封面：' + meta.heroImage);
    }
    let fence = null;
    return body
      .split('\n')
      .map((line) => {
        const marker = line.match(/^(?: {0,3}> ?)* {0,3}(\x60{3,}|~{3,})(.*)$/);
        if (fence) {
          if (
            marker &&
            marker[1][0] === fence[0] &&
            marker[1].length >= fence.length &&
            !marker[2].trim()
          )
            fence = null;
          return line;
        }
        if (marker) {
          fence = marker[1];
          return line;
        }
        if (/^(?:    |\t)/.test(line)) return line;
        return line.replace(
          /(\x60+).*?\1|\\.|(!?)\[\[([^\]]+)\]\]|!\[([^\]]*)\]\((?:<([^>]+)>|([^\s)]+))\)/g,
          (raw, code, bang, value, alt, angle, target) =>
            value
              ? wiki(raw, bang, value)
              : alt !== undefined
                ? markdownImage(raw, alt, angle || target)
                : raw
        );
      })
      .join('\n');
  });
  return { markdown, assets: [...assets.values()], warnings: [...warnings] };
}

function publication(app, root, file, text, slug) {
  const post = readPost(text);
  if (!post) throw Error('请先设置标题、分类和发布日期');
  if (post.data.isDraft !== false && post.data.isDraft !== undefined)
    throw Error('请先在文章属性中关闭草稿');
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug) || slug === 'obsidian-preview')
    throw Error('请使用小写英文、数字、下划线和连字符作为文章路径');
  const result = convertNote(app, root, file, text, slug);
  if (result.warnings.length) throw Error(result.warnings.join('\n'));
  if (/(?:file:\/\/|[A-Za-z]:[\\/])/.test(result.markdown.replace(/https?:\/\//g, '')))
    throw Error('检测到本地绝对路径，请检查正文及附件');
  return result;
}

function installPublisher(plugin) {
  const { app } = plugin;
  registerAction(plugin, {
    id: 'publish',
    name: '发布当前文章到 GitHub',
    editorCallback: (_, view) => {
      if (!(view instanceof MarkdownView) || !view.file) return;
      if (plugin.publishing) return new Notice('已有发布任务');
      const { root, node } = plugin.settings;
      const base = app.vault.adapter.getBasePath();
      const file = view.file,
        text = view.editor.getValue();
      const modal = new Modal(app),
        el = modal.contentEl;
      modal.titleEl.setText('发布到 GitHub');
      let slug = binding(plugin, file)?.slug ?? file.basename.toLowerCase(),
        child,
        timer,
        closed = false,
        pushing = false,
        delivered = false;
      const status = el.createEl('p', {
        text: '将从 origin/master 隔离构建，仅在确认差异后推送。',
      });
      const target = new Setting(el)
        .setName('文章路径')
        .setDesc('同一路径会更新已有文章，请检查差异。');
      let field;
      target.addText((t) => {
        field = t;
        t.setValue(slug).onChange((value) => (slug = value.trim()));
      });
      const info = el.createDiv(),
        buttons = el.createDiv({ cls: 'mashiro-tags' });
      const check = buttons.createEl('button', { text: '检查并构建', cls: 'mod-cta' });
      const link = (title, url) =>
        info.createEl('a', { text: title, href: url, attr: { target: '_blank', rel: 'noopener' } });
      const stale = () => view.file !== file || view.editor.getValue() !== text;
      async function track(repo, sha) {
        const github = 'https://github.com/' + repo;
        const actions = link('查看 GitHub Actions', github + '/actions/workflows/deploy.yml');
        status.textContent = '已推送 ' + sha.slice(0, 8) + '，等待 GitHub Actions';
        for (let n = 0; n < 20 && !closed; n++) {
          await new Promise((resolve) => {
            timer = setTimeout(resolve, 15000);
          });
          if (closed) return;
          try {
            const response = await require('obsidian').requestUrl({
              url:
                'https://api.github.com/repos/' +
                repo +
                '/actions/workflows/deploy.yml/runs?head_sha=' +
                sha +
                '&event=push',
            });
            const run = response.json.workflow_runs.find((r) => r.head_sha === sha);
            if (!run) continue;
            actions.href = run.html_url;
            status.textContent =
              '已推送 ' + sha.slice(0, 8) + ' · ' + (run.conclusion || run.status);
            if (run.status === 'completed') {
              if (run.conclusion === 'success') {
                info.createEl('br');
                link('打开线上文章', 'https://jrnitre.cn/post/' + slug + '/');
              }
              return;
            }
          } catch {
            break;
          }
        }
        status.textContent = '已推送 ' + sha.slice(0, 8) + '，部署结果请在 GitHub Actions 查看';
      }
      check.onclick = () => {
        try {
          if (stale()) throw Error('文章已变化，请重新打开发布窗口');
          validate(root, base);
          const { markdown, assets } = publication(app, root, file, text, slug);
          if (plugin.publishing) throw Error('已有发布任务');
          field.setDisabled(true);
          check.disabled = true;
          const worker = path.join(base, plugin.manifest.dir, 'publisher.cjs');
          child = spawn(node || 'node', [worker], {
            cwd: root,
            windowsHide: true,
            stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
          });
          plugin.publishing = child;
          status.textContent = '正在启动发布检查…';
          let log = '';
          child.stderr.on('data', (data) => (log = (log + data).slice(-1600)));
          child.on('error', (e) => {
            status.textContent = e.message;
            if (plugin.publishing === child) plugin.publishing = null;
          });
          child.on('exit', (code) => {
            if (plugin.publishing === child) plugin.publishing = null;
            if (code && !delivered) status.textContent = log || '发布进程异常退出，请检查远端状态';
          });
          child.on('message', (msg) => {
            if (msg.error) {
              status.textContent = msg.error;
              if (closed) new Notice(msg.error);
              return;
            }
            if (msg.sha) {
              delivered = true;
              remember(plugin, file, slug, text, markdown).catch((e) => new Notice(e.message));
              new Notice('已推送 ' + msg.sha.slice(0, 8));
              if (!closed) void track(msg.repo, msg.sha);
              return;
            }
            if (closed) return;
            if (msg.status) status.textContent = msg.status;
            if (!msg.ready) return;
            status.textContent = '构建通过 · ' + msg.repo + ' / master @ ' + msg.base.slice(0, 8);
            info.createEl('p', {
              text: 'src/content/blog/' + slug + '.md · 附件 ' + assets.length + ' 个',
            });
            for (const asset of assets) info.createDiv({ text: path.basename(asset.source) });
            info.createEl('pre', { text: msg.diff || '仅附件变更', cls: 'mashiro-diff' });
            check.remove();
            const push = buttons.createEl('button', { text: '确认推送并部署', cls: 'mod-cta' });
            push.onclick = () => {
              if (stale() || !child.connected) {
                status.textContent = '请关闭并重新检查';
                return;
              }
              push.disabled = true;
              pushing = true;
              child.send({ action: 'push' });
            };
          });
          child.send({ action: 'prepare', slug, markdown, assets });
        } catch (e) {
          status.textContent = e.message;
        }
      };
      modal.onClose = () => {
        closed = true;
        clearTimeout(timer);
        if (child?.connected && !pushing) child.disconnect();
      };
      modal.open();
    },
  });
  plugin.register(() => {
    if (plugin.publishing?.connected) plugin.publishing.disconnect();
  });
}

function registerAction(plugin, command) {
  plugin.actions ??= {};
  plugin.actions[command.id] = command;
  plugin.addCommand(command);
}
function digest(text) {
  return require('node:crypto')
    .createHash('sha256')
    .update(text.replace(/\r\n/g, '\n'))
    .digest('hex');
}
function binding(plugin, file) {
  const record = plugin.settings.sync?.[file.path];
  return record?.root === plugin.settings.root ? record : null;
}
function remember(plugin, file, slug, local, remote) {
  plugin.settings.sync ??= {};
  plugin.settings.sync[file.path] = {
    root: plugin.settings.root,
    slug,
    local: digest(local),
    remote: digest(remote),
  };
  return plugin.saveData(plugin.settings);
}
function syncState(local, remote, record) {
  if (local == null) return '仅远端';
  if (remote == null) return record ? '远端未找到' : '仅本地';
  const a = digest(local),
    b = digest(remote);
  if (a === b) return '一致';
  if (!record) return '待核对';
  if (record.local === a) return record.remote === b ? '一致' : '远端更新';
  return record.remote === b ? '本地修改' : '双方修改';
}
function difference(left, right) {
  const a = left.replace(/\r\n/g, '\n').split('\n'),
    b = right.replace(/\r\n/g, '\n').split('\n');
  let start = 0;
  while (start < a.length && a[start] === b[start]) start++;
  let endA = a.length,
    endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) {
    endA--;
    endB--;
  }
  return (
    [
      ...a.slice(start, endA).map((s) => '- ' + s),
      ...b.slice(start, endB).map((s) => '+ ' + s),
    ].join('\n') || '正文相同'
  );
}
function fetchSnapshot(plugin) {
  const { node, root } = plugin.settings;
  const base = plugin.app.vault.adapter.getBasePath();
  validate(root, base);
  return new Promise((resolve, reject) => {
    const child = spawn(node || 'node', [path.join(base, plugin.manifest.dir, 'publisher.cjs')], {
      cwd: root,
      windowsHide: true,
      stdio: ['ignore', 'ignore', 'pipe', 'ipc'],
    });
    let log = '';
    child.stderr.on('data', (chunk) => (log = (log + chunk).slice(-1000)));
    child.on('error', reject);
    child.once('message', (data) => (data.error ? reject(Error(data.error)) : resolve(data)));
    child.on('exit', () => reject(Error(log || '无法获取远端文章')));
    child.send({ action: 'snapshot' });
  });
}
function installManager(plugin) {
  const { app } = plugin;
  watchCategories(plugin);
  const open = () => new ArticleManager(plugin).open();
  plugin.addCommand({ id: 'articles', name: '博客文章管理', callback: open });
  plugin.addCommand({ id: 'organize', name: '整理文章目录', callback: () => organize(plugin) });
  plugin.addRibbonIcon('library', '博客文章管理', open);
  plugin.registerEvent(
    app.vault.on('rename', (file, old) => {
      const sync = plugin.settings.sync;
      if (sync?.[old]) {
        sync[file.path] = sync[old];
        delete sync[old];
        void plugin.saveData(plugin.settings);
      }
    })
  );
  plugin.registerEvent(
    app.vault.on('delete', (file) => {
      if (plugin.settings.sync?.[file.path]) {
        delete plugin.settings.sync[file.path];
        void plugin.saveData(plugin.settings);
      }
    })
  );
}

class ArticleManager extends Modal {
  constructor(plugin) {
    super(plugin.app);
    this.plugin = plugin;
    this.rows = [];
    this.root = plugin.settings.root;
  }
  onOpen() {
    this.titleEl.setText('博客文章管理');
    this.modalEl.addClass('mashiro-manager');
    const el = this.contentEl;
    const bar = el.createDiv({ cls: 'mashiro-tags' });
    this.search = bar.createEl('input', {
      attr: { type: 'search', placeholder: '搜索标题、路径、分类或标签' },
    });
    this.search.oninput = () => this.draw();
    this.filter = bar.createEl('select');
    for (const option of [
      '全部',
      '草稿',
      '非草稿',
      '仅本地',
      '仅远端',
      '待核对',
      '一致',
      '本地修改',
      '远端更新',
      '双方修改',
      '远端未找到',
      '同名冲突',
    ])
      this.filter.createEl('option', { text: option });
    this.filter.onchange = () => this.draw();
    this.category = bar.createEl('select', { attr: { 'aria-label': '文章分类' } });
    this.category.onchange = () => this.draw();
    bar.createEl('button', { text: '整理目录' }).onclick = () =>
      organize(this.plugin, () => this.load(false));
    bar.createEl('button', { text: '新建文章', cls: 'mod-cta' }).onclick = () => {
      this.close();
      this.plugin.actions['new-post'].callback();
    };
    this.refresh = bar.createEl('button', { text: '刷新远端' });
    this.refresh.onclick = () => this.load(true);
    this.status = el.createEl('p');
    this.list = el.createDiv();
    this.load(false);
  }
  async load(fetchRemote) {
    this.refresh.disabled = true;
    this.status.setText(fetchRemote ? '正在读取 origin/master…' : '正在读取本地文章…');
    try {
      if (this.root !== this.plugin.settings.root) throw Error('仓库已切换，请重新打开');
      if (fetchRemote) this.snapshot = await fetchSnapshot(this.plugin);
      const { vault, metadataCache } = this.app;
      const groups = new Map();
      for (const file of vault.getMarkdownFiles()) {
        const record = binding(this.plugin, file);
        let meta = metadataCache.getFileCache(file)?.frontmatter;
        if (record) {
          try {
            meta = frontmatter(await vault.cachedRead(file)).data;
          } catch {
            meta = { title: file.basename };
          }
        }
        if (!record && (!meta?.title || !meta.category || !meta.pubDate)) continue;
        const slug = record?.slug ?? file.basename.toLowerCase();
        if (!groups.has(slug)) groups.set(slug, []);
        groups.get(slug).push({ file, record, meta });
      }
      const remote = new Map((this.snapshot?.articles || []).map((item) => [item.slug, item.text]));
      const rows = [];
      for (const slug of new Set([...groups.keys(), ...remote.keys()])) {
        const locals = groups.get(slug) || [{}];
        for (const { file, record, meta } of locals) {
          const other = remote.get(slug);
          let data = meta;
          if (!data)
            try {
              data = frontmatter(other).data;
            } catch {
              data = { title: slug };
            }
          const text = file && this.snapshot ? await vault.cachedRead(file) : undefined;
          const state =
            locals.length > 1
              ? '同名冲突'
              : this.snapshot
                ? syncState(text, other, record)
                : '未比对';
          rows.push({ file, slug, other, text, state, data: data || {} });
        }
      }
      this.rows = rows.sort((a, b) => String(b.data.pubDate).localeCompare(String(a.data.pubDate)));
      const selected = this.category.value;
      this.category.empty();
      this.category.createEl('option', {
        text: '全部分类 (' + rows.length + ')',
        attr: { value: '' },
      });
      try {
        this.categories = taxonomy(this.root).categories;
      } catch {
        this.categories = {};
      }
      const counts = new Map(Object.keys(this.categories).map((id) => [id, 0]));
      for (const row of rows) {
        const id = String(row.data.category || '?');
        counts.set(id, (counts.get(id) || 0) + 1);
      }
      for (const [id, n] of counts)
        this.category.createEl('option', {
          text: (this.categories[id] || id) + ' (' + n + ')',
          attr: { value: id },
        });
      if (counts.has(selected)) this.category.value = selected;
      this.draw();
    } catch (e) {
      this.status.setText(e.message);
    } finally {
      this.refresh.disabled = false;
    }
  }
  draw() {
    const q = this.search.value.trim().toLowerCase(),
      filter = this.filter.value;
    this.list.empty();
    let count = 0;
    for (const row of this.rows) {
      const { data, file, state, slug, other } = row;
      if (this.category.value && String(data.category || '?') !== this.category.value) continue;
      const draft = data.isDraft ? '草稿' : '非草稿';
      if (!['全部', draft, state].includes(filter)) continue;
      const tags = Array.isArray(data.tags) ? data.tags.join(' · ') : '';
      if (
        ![data.title, slug, file?.path, this.categories[data.category] || data.category, tags]
          .join(' ')
          .toLowerCase()
          .includes(q)
      )
        continue;
      count++;
      const card = this.list.createDiv({ cls: 'mashiro-article' });
      const head = card.createDiv({ cls: 'mashiro-line' });
      head.createEl('strong', { text: String(data.title || slug) });
      head.createSpan({ text: draft + ' · ' + state });
      card.createDiv({
        text: [file?.path || slug + '.md', this.categories[data.category] || data.category, tags]
          .filter(Boolean)
          .join('  /  '),
      });
      const buttons = card.createDiv({ cls: 'mashiro-tags' });
      if (file) {
        for (const [id, label] of [
          ['', '打开'],
          ['post-fields', '属性'],
          ['revisions', '修订 (' + (data.revisions?.length || 0) + ')'],
          ['preview', '预览'],
          ['publish', '发布'],
        ]) {
          if (
            id === 'publish' &&
            (['同名冲突', '双方修改', '远端更新', '待核对'].includes(state) || data.isDraft)
          )
            continue;
          buttons.createEl('button', { text: label }).onclick = async () => {
            try {
              this.close();
              const leaf = this.app.workspace.getLeaf('tab');
              await leaf.openFile(file, { state: { mode: 'source' } });
              if (!id) return;
              const view = leaf.view;
              if (!(view instanceof MarkdownView) || view.file !== file)
                throw Error('请在编辑模式打开文章');
              await this.plugin.actions[id].editorCallback(view.editor, view);
            } catch (e) {
              new Notice(e.message);
            }
          };
        }
      }
      if (other != null)
        buttons.createEl('button', { text: file ? '比较与同步' : '查看与导入' }).onclick = () =>
          this.compare(row);
    }
    this.status.setText(
      count +
        ' / ' +
        this.rows.length +
        ' 篇 · ' +
        (this.snapshot
          ? 'master @ ' + this.snapshot.sha.slice(0, 8)
          : '本地列表，点击刷新远端进行比对')
    );
  }
  compare(row) {
    const { file, text, other, slug, state } = row;
    const modal = new Modal(this.app);
    modal.titleEl.setText(slug + ' · ' + state);
    const el = modal.contentEl;
    el.createEl('p', {
      text: file
        ? '− 本地内容　＋ 远端内容（显示首尾差异之间的范围）'
        : '按远端文章分类导入 Blog/Posts，保留原有资源链接。',
    });
    el.createEl('pre', { cls: 'mashiro-diff', text: file ? difference(text, other) : other });
    const buttons = el.createDiv({ cls: 'mashiro-tags' });
    const action = (label, task) => {
      const button = buttons.createEl('button', { text: label });
      button.onclick = async () => {
        if (this.busy) return;
        this.busy = true;
        try {
          if (this.root !== this.plugin.settings.root) throw Error('仓库已切换');
          await task();
          modal.close();
          await this.load(false);
        } catch (e) {
          new Notice(e.message);
        } finally {
          this.busy = false;
        }
      };
    };
    const vault = this.app.vault;
    const create = async (copy) => {
      const dir = copy
        ? 'Blog/Incoming'
        : categoryDir(taxonomy(this.root), frontmatter(other).data.category);
      const target =
        dir + '/' + slug + (copy ? '-' + this.snapshot.sha.slice(0, 8) + '.txt' : '.md');
      await prepareTarget(vault, target);
      const imported = await vault.create(target, other);
      if (!copy) await remember(this.plugin, imported, slug, other, other);
      new Notice('已保存 ' + target);
    };
    if (!file) action('确认导入', () => create(false));
    else {
      action('另存远端副本', () => create(true));
      if (state === '一致' && !binding(this.plugin, file)) {
        action('记录同步基线', async () => {
          if ((await vault.read(file)) !== text) throw Error('笔记已更改，请重新比对');
          await remember(this.plugin, file, slug, text, other);
        });
      }
      if (state === '远端更新') {
        el.createEl('p', {
          text: '应用将替换整篇笔记，包括私有属性与双链。原文会先备份到 Blog/Backups。',
        });
        action('备份并应用远端版本', async () => {
          if (this.app.workspace.getLeavesOfType('markdown').some((l) => l.view.file === file))
            throw Error('请先关闭该笔记的编辑窗口，再刷新远端');
          const latest = await fetchSnapshot(this.plugin);
          if (latest.articles.find((a) => a.slug === slug)?.text !== other)
            throw Error('远端已变化，请重新比对');
          const category = frontmatter(other).data.category;
          const target = categoryDir(taxonomy(this.root), category) + '/' + file.name;
          if (file.path !== target) await prepareTarget(vault, target);
          if (!vault.getAbstractFileByPath('Blog/Backups'))
            await vault.createFolder('Blog/Backups');
          await vault.create('Blog/Backups/' + slug + '-' + Date.now() + '.txt', text);
          await vault.process(file, (current) => {
            if (
              current !== text ||
              this.app.workspace.getLeavesOfType('markdown').some((l) => l.view.file === file)
            )
              throw Error('本地内容或窗口已变化，请重新比对');
            return other;
          });
          if (file.path !== target) await moveArticle(this.app, file, target, category);
          await remember(this.plugin, file, slug, await vault.read(file), other);
        });
      }
    }
    modal.open();
  }
}

function categoryDir(terms, id) {
  if (typeof id !== 'string' || !Object.hasOwn(terms.categories, id))
    throw Error('未注册分类：' + id);
  const folder = terms.categories[id].slice(0, -(' · ' + id).length).trim();
  if (
    !folder ||
    /^[.]|[\\/:*?"<>|\x00-\x1f]|[.]$|^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i.test(folder)
  )
    throw Error('分类名称不能用作目录：' + folder);
  return 'Blog/Posts/' + folder;
}
async function prepareTarget(vault, target) {
  if (vault.getAbstractFileByPath(target) || (await vault.adapter.exists(target)))
    throw Error('目标已存在，未覆盖：' + target);
  const dir = target.slice(0, target.lastIndexOf('/'));
  if (!vault.getAbstractFileByPath(dir)) await vault.createFolder(dir);
}
async function moveArticle(app, file, target, category) {
  const { vault } = app;
  if (file.path === target) return;
  await prepareTarget(vault, target);
  const current = frontmatter(await vault.read(file)).data;
  if (current.category !== category || !current.title || !current.pubDate)
    throw Error('文章属性已变化，请重新整理');
  await app.fileManager.renameFile(file, target);
}
function planFolders(files, terms, metaFor, exists) {
  const plans = [];
  const counts = new Map();
  for (const file of files) {
    const meta = metaFor(file);
    if (!meta?.title || !meta.pubDate || !meta.category) continue;
    const row = { file, from: file.path, category: meta.category };
    try {
      row.target = categoryDir(terms, meta.category) + '/' + file.name;
      if (row.from === row.target) continue;
      row.key = row.target.normalize('NFC').toLowerCase();
      counts.set(row.key, (counts.get(row.key) || 0) + 1);
      if (exists(row.target)) row.error = '目标已存在';
    } catch (e) {
      row.error = e.message;
    }
    plans.push(row);
  }
  for (const row of plans) if (counts.get(row.key) > 1) row.error = '多个来源指向同一文件';
  return plans;
}
function organize(plugin, after) {
  const { app } = plugin;
  const root = plugin.settings.root;
  const { vault, metadataCache } = app;
  let plans;
  try {
    validate(root, vault.adapter.getBasePath());
    plans = planFolders(
      vault.getMarkdownFiles(),
      taxonomy(root),
      (f) => metadataCache.getFileCache(f)?.frontmatter,
      (p) => vault.getAbstractFileByPath(p)
    );
  } catch (e) {
    return new Notice(e.message);
  }
  if (!plans.length) return new Notice('没有需要移动的博客文章');
  const modal = new Modal(app),
    el = modal.contentEl;
  modal.titleEl.setText('整理文章目录');
  el.createEl('p', {
    text: '范围为当前 Vault 的全部博客文章。仅移动勾选项，文件名及发布路径保持不变。关联链接按 Obsidian 设置更新。',
  });
  const list = el.createDiv({ cls: 'mashiro-plan' });
  const status = el.createEl('p');
  const controls = el.createDiv({ cls: 'mashiro-tags' });
  const cancel = controls.createEl('button', { text: '取消' });
  cancel.onclick = () => modal.close();
  const apply = controls.createEl('button', { cls: 'mod-cta' });
  const refresh = () => {
    const n = plans.filter((p) => p.box.checked).length;
    apply.setText('确认移动 ' + n + ' 篇');
    apply.disabled = !n;
    status.setText(
      '已选 ' + n + ' 篇 · 冲突或无效分类 ' + plans.filter((p) => p.error).length + ' 篇'
    );
  };
  for (const row of plans) {
    const label = list.createEl('label');
    row.box = label.createEl('input', { attr: { type: 'checkbox' } });
    row.box.checked = !row.error;
    row.box.disabled = !!row.error;
    row.box.onchange = refresh;
    row.note = label.createSpan({
      text:
        row.from + (row.target ? ' → ' + row.target : '') + (row.error ? ' · ' + row.error : ''),
    });
  }
  refresh();
  let stopped = false;
  modal.onClose = () => {
    stopped = true;
  };
  apply.onclick = async () => {
    if (plugin.organizing || root !== plugin.settings.root)
      return new Notice('已有整理任务或仓库已切换，请重新打开');
    plugin.organizing = true;
    try {
      apply.disabled = true;
      cancel.setText('停止后续移动');
      for (const row of plans) row.box.disabled = true;
      let moved = 0,
        failed = 0;
      for (const row of plans) {
        if (stopped) break;
        if (!row.box.checked || row.error) continue;
        try {
          if (row.file.path !== row.from || vault.getAbstractFileByPath(row.from) !== row.file)
            throw Error('来源已变化');
          await moveArticle(app, row.file, row.target, row.category);
          row.note.setText('已移动 · ' + row.target);
          moved++;
        } catch (e) {
          failed++;
          row.note.setText(row.from + ' · 未移动：' + e.message);
        }
      }
      const summary = '已移动 ' + moved + ' 篇，失败 ' + failed + ' 篇';
      status.setText(summary);
      new Notice(summary);
      cancel.setText('关闭');
      apply.remove();
      if (after) await after();
    } finally {
      plugin.organizing = false;
    }
  };
  modal.open();
}

// Follow direct YAML edits only for articles already in a managed category.
// Initial indexing and unrelated changes must never reorganize an existing Vault.
function watchCategories(plugin) {
  const { app } = plugin,
    known = new WeakMap(),
    pending = new Map();
  let active = true;
  app.workspace.onLayoutReady(() => {
    if (!active) return;
    for (const f of app.vault.getMarkdownFiles()) {
      const category = app.metadataCache.getFileCache(f)?.frontmatter?.category;
      if (category) known.set(f, category);
    }
  });
  plugin.registerEvent(
    app.metadataCache.on('changed', (file, _text, cache) => {
      const meta = cache.frontmatter,
        previous = known.get(file);
      if (!meta?.category || !meta.title || !meta.pubDate) return;
      known.set(file, meta.category);
      if (!previous || previous === meta.category || !file.path.startsWith('Blog/Posts/')) return;
      const prior = pending.get(file);
      if (prior) clearTimeout(prior.timer);
      const from = file.path,
        original = prior?.original || previous;
      const timer = setTimeout(async () => {
        pending.delete(file);
        if (
          !active ||
          file.path !== from ||
          plugin.organizing ||
          app.vault.getAbstractFileByPath(from) !== file
        )
          return;
        try {
          const terms = taxonomy(plugin.settings.root);
          if (from !== categoryDir(terms, original) + '/' + file.name) return;
          const target = categoryDir(terms, meta.category) + '/' + file.name;
          if (target !== from) await moveArticle(app, file, target, meta.category);
        } catch (e) {
          new Notice('未自动归类：' + e.message);
        }
      }, 1200);
      pending.set(file, { timer, original });
    })
  );
  plugin.register(() => {
    active = false;
    for (const { timer } of pending.values()) clearTimeout(timer);
    pending.clear();
  });
}
