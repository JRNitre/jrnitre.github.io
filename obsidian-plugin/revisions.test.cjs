// Run from the blog root after pnpm install. Mock Obsidian's YAML adapter.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const yaml = require(require.resolve('yaml', { paths: ['./node_modules/.pnpm'] }));
const source = fs.readFileSync('obsidian-plugin/main.js', 'utf8');
const stub = {
  Plugin: class {},
  ItemView: class {},
  PluginSettingTab: class {},
  Modal: class {},
  parseYaml: yaml.parse,
  stringifyYaml: yaml.stringify,
};
const { readPost, revise, nextVersion, prepare } = new Function(
  'module',
  'require',
  source + '\nreturn {readPost,revise,nextVersion,prepare}'
)({}, (id) => (id === 'obsidian' ? stub : require(id)));
const example = fs.readFileSync('src/content/blog/hello.md', 'utf8');
const post = readPost(example);
assert.equal(nextVersion(post.records), '1.2');
const change = { version: '1.2', date: '2027-01-01', changes: ['说明: 测试', '第二条'] };
function apply(text, index, item) {
  const before = readPost(text);
  const lines = text.split('\n');
  lines.splice(
    1,
    before.raw.split('\n').length - 1,
    ...revise(before, index, item).split('\n').slice(0, -1)
  );
  return lines.join('\n');
}
const added = apply(example, 2, change);
assert.equal(readPost(added).data.updatedDate, change.date);
assert.deepEqual(readPost(prepare(added, 'test')).records[2], change);
assert.equal(
  added.split('\n---\n').slice(1).join('\n'),
  example.split('\n---\n').slice(1).join('\n')
);
const edited = apply(added, 2, { ...change, date: '2026-12-20' });
assert.equal(readPost(edited).data.updatedDate, '2026-12-30');
const removed = apply(edited, 1, null);
assert.equal(readPost(removed).data.updatedDate, '2026-12-20');
const empty = apply(apply(removed, 1, null), 0, null);
assert.equal(readPost(empty).data.updatedDate, undefined);
assert.equal(readPost(empty).data.revisions, undefined);
assert.equal(nextVersion(readPost(empty).records), '1.0');
assert.deepEqual(readPost(apply(empty, 0, change)).records, [change]);
assert.throws(() => revise(post, 2, { ...change, version: 'v1.1' }), /重复/);
assert.throws(() => revise(post, 2, { ...change, date: '2026-12-01' }), /早于/);
assert.throws(() => revise(post, 2, { ...change, changes: [' '] }), /说明/);
assert.throws(() => revise(post, 2, { ...change, date: '2027-02-29' }), /有效/);
assert.equal(readPost('---\ntitle: 普通笔记\n---\n正文'), undefined);
console.log('PASS revision CRUD, dates, validation, preview metadata and body preservation');
const { taxonomy, articlePatch, patchFields, convertNote } = new Function(
  'module',
  'require',
  source + '\nreturn {taxonomy,articlePatch,patchFields,convertNote}'
)({}, (id) => (id === 'obsidian' ? stub : require(id)));
const terms = taxonomy('.');
assert.ok(terms.categories.Graphics && terms.tags.Vulkan);
const form = {
  title: '新标题',
  description: '',
  heroImage: '',
  tags: ['Cpp', 'Vulkan', ''],
  category: 'Graphics',
  createdDate: '2026-12-12',
  pubDate: '2026-12-13',
  updatedDate: '',
  isDraft: true,
  aiAssisted: false,
};
const patch = articlePatch(form, post.data, terms);
assert.equal(patch.updatedDate, '2026-12-30');
assert.deepEqual(yaml.parse(patchFields(post, Object.keys(form), patch)).revisions, post.records);
assert.throws(() => articlePatch({ ...form, tags: ['Cpp', 'Cpp'] }, post.data, terms), /重复/);
assert.throws(() => articlePatch({ ...form, category: 'X' }, post.data, terms), /分类/);
const image = {
  name: 'apple-touch-icon.png',
  basename: 'apple-touch-icon',
  path: 'public/apple-touch-icon.png',
};
const app = {
  vault: { adapter: { getBasePath: () => process.cwd() } },
  metadataCache: {
    getFirstLinkpathDest: (k) => (k.endsWith(image.name) ? image : k === 'test' ? note : null),
  },
};
const note = { basename: 'test', path: 'test.md', extension: 'md' };
const converted = convertNote(
  app,
  '.',
  note,
  [
    '[[vulkan|图形]] [[不存在]]',
    '![[apple-touch-icon.png|300]]',
    '![图](apple-touch-icon.png)',
    '~~~md',
    '[[vulkan]]',
    '~~~',
    '`[[vulkan]]`',
  ].join('\n')
);
assert.equal(converted.assets.length, 1);
assert.equal(converted.warnings.length, 1);
assert.ok(converted.markdown.includes('[图形](/post/vulkan/)'));
assert.ok(converted.markdown.includes('width="300"'));
assert.ok(converted.markdown.includes('![图](/mashiro-assets/'));
assert.equal(converted.markdown.split('[[vulkan]]').length, 3);
assert.equal(convertNote(app, '.', note, example).warnings.length, 0);
console.log('PASS metadata, repository taxonomy, links, assets, code and warning checks');
const { publication } = new Function('module', 'require', source + '\nreturn {publication}')(
  {},
  (id) => (id === 'obsidian' ? stub : require(id))
);
for (const tags of [[], ['Cpp', 'Markdown', 'Code', 'Math']]) {
  assert.deepEqual(articlePatch({ ...form, tags }, post.data, terms).tags, tags);
}
const noTags =
  '---\ntitle: No tags\ncategory: Guides\npubDate: 2026-12-13\nprivate: hidden\n---\n\n[[test]]';
assert.ok(readPost(noTags));
assert.deepEqual(readPost(prepare(noTags, 'test')).data.tags, []);
const published = publication(app, '.', note, noTags, 'test');
assert.ok(published.markdown.includes('/post/test/'));
assert.ok(!published.markdown.includes('private:'));
assert.equal(readPost(published.markdown).data.isDraft, false);
assert.throws(
  () => publication(app, '.', note, noTags.replace('private: hidden', 'isDraft: true'), 'test'),
  /草稿/
);
assert.throws(() => publication(app, '.', note, noTags, '../test'), /路径/);
console.log('PASS optional tags, publication metadata, draft and path checks');
const { syncState, difference, remember, binding } = new Function(
  'module',
  'require',
  source + '\nreturn {syncState,difference,remember,binding}'
)({}, (id) => (id === 'obsidian' ? stub : require(id)));
const plugin = { settings: { root: 'local' }, saveData: () => {} };
remember(plugin, note, 'test', 'A', 'B');
const record = binding(plugin, note);
for (const [a, b, base, state] of [
  ['A', 'B', record, '一致'],
  ['C', 'B', record, '本地修改'],
  ['A', 'C', record, '远端更新'],
  ['C', 'D', record, '双方修改'],
  ['A', 'B', null, '待核对'],
  ['A\r\n', 'A\n', null, '一致'],
  [null, 'B', null, '仅远端'],
  ['A', null, record, '远端未找到'],
  ['A', null, null, '仅本地'],
])
  assert.equal(syncState(a, b, base), state);
assert.equal(difference('a\nb\nc', 'a\nd\nc'), '- b\n+ d');
plugin.settings.root = 'other';
assert.equal(binding(plugin, note), null);
console.log('PASS sync state matrix, comparison and repository isolation');

const { categoryDir, planFolders, moveArticle, installManager } = new Function(
  'module',
  'require',
  source + '\nreturn {categoryDir,planFolders,moveArticle,installManager}'
)({}, (id) => (id === 'obsidian' ? stub : require(id)));
const dir = categoryDir(terms, 'Graphics');
assert.equal(dir, 'Blog/Posts/计算机图形学');
assert.throws(() => categoryDir(terms, 'missing'), /未注册/);
assert.throws(() => categoryDir({ categories: { Bad: '../bad · Bad' } }, 'Bad'), /目录/);
const files = [
  'vulkan.md',
  'old/one.md',
  'other/ONE.md',
  'private.md',
  'Blog/Posts/计算机图形学/done.md',
  'blocked.md',
].map((p) => ({ path: p, name: p.split('/').pop() }));
const plans = planFolders(
  files,
  terms,
  (f) =>
    f.name === 'private.md' ? {} : { title: 'A', pubDate: '2026-12-13', category: 'Graphics' },
  (p) => p.endsWith('blocked.md')
);
assert.equal(plans.length, 4);
assert.equal(plans.filter((p) => p.error).length, 3);
assert.equal(plans[0].target, dir + '/vulkan.md');
(async () => {
  const events = {},
    folders = new Set(),
    article = files[0];
  const mock = {
    vault: {
      on: (k, fn) => (events[k] = fn),
      getAbstractFileByPath: (p) => folders.has(p),
      adapter: { exists: async (p) => folders.has(p) },
      createFolder: async (p) => folders.add(p),
      read: async () => example.replace('Guides', 'Graphics'),
    },
    workspace: { onLayoutReady() {} },
    metadataCache: { on() {} },
    fileManager: {
      renameFile: async (f, target) => {
        const old = f.path;
        f.path = target;
        folders.add(target);
        events.rename(f, old);
      },
    },
  };
  const p = {
    app: mock,
    settings: { root: 'repo' },
    register() {},
    registerEvent() {},
    addCommand() {},
    addRibbonIcon() {},
    saveData() {},
  };
  installManager(p);
  remember(p, article, 'stable-slug', 'local', 'remote');
  await moveArticle(mock, article, plans[0].target, 'Graphics');
  assert.equal(binding(p, article).slug, 'stable-slug');
  assert.equal(article.path, dir + '/vulkan.md');
  await assert.rejects(moveArticle(mock, files[1], article.path, 'Graphics'), /已存在/);
  await assert.rejects(moveArticle(mock, files[1], dir + '/one.md', 'Guides'), /已变化/);
  console.log(
    'PASS categories, migration exclusions, duplicate detection, rename binding and stale edits'
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
