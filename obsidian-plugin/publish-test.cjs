const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const root = process.cwd(),
  tmp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mashiro-test-'));
const git = (...args) =>
  require('node:child_process')
    .execFileSync('git', args, { encoding: 'utf8', windowsHide: true })
    .trim();
const work = path.join(tmp, 'work'),
  remote = path.join(tmp, 'remote.git'),
  modules = path.join(work, 'node_modules');
let job;
try {
  git('clone', '--quiet', root, work);
  process.chdir(work);
  git('config', 'user.name', 'Local Test');
  git('config', 'user.email', 'test@example.invalid');
  fs.copyFileSync(path.join(root, 'src/content.config.ts'), 'src/content.config.ts');
  for (const [slug, tags] of [
    ['no-tags', ''],
    ['empty-tags', 'tags: []\n'],
  ]) {
    fs.writeFileSync(
      'src/content/blog/' + slug + '.md',
      '---\ntitle: ' + slug + '\ncategory: Guides\npubDate: 2026-12-13\n' + tags + '---\n\nBody\n'
    );
  }
  git('add', 'src/content/blog');
  git('add', 'src/content.config.ts');
  if (git('diff', '--cached', '--name-only')) git('commit', '-qm', 'test fixture');
  git('clone', '--quiet', '--bare', work, remote);
  git('remote', 'set-url', 'origin', remote);
  fs.symlinkSync(path.join(root, 'node_modules'), modules, 'junction');
  const { session } = require('./publisher.cjs');
  const source = path.join(root, 'public/apple-touch-icon.png');
  const name =
    require('node:crypto').createHash('sha256').update(fs.readFileSync(source)).digest('hex') +
    '.png';
  const input = {
    slug: 'test-four',
    markdown:
      '---\ntitle: Test\ncategory: Guides\ntags: [Cpp, Markdown, Code, Math]\npubDate: 2026-12-13\nisDraft: false\n---\n\n![icon](/mashiro-assets/' +
      name +
      ')\n',
    assets: [{ source, name }],
  };
  job = session(input, console.log, true);
  assert.ok(job.diff.includes('Markdown'));
  const sha = job.push();
  assert.equal(
    git('--git-dir', remote, 'show', 'master:src/content/blog/test-four.md').replaceAll(
      '\r\n',
      '\n'
    ),
    input.markdown.trim()
  );
  const snapshot = require('./publisher.cjs').snapshot(true);
  assert.equal(snapshot.sha, sha);
  assert.equal(
    snapshot.articles.find((a) => a.slug === input.slug).text.replaceAll('\r\n', '\n'),
    input.markdown
  );
  assert.equal(git('--git-dir', remote, 'rev-parse', 'master'), sha);
  assert.equal(
    git('--git-dir', remote, 'diff', '--name-only', 'master~1', 'master').split('\n').length,
    2
  );
  assert.equal(git('status', '--porcelain'), '');
  assert.throws(() => session(input, () => {}, true), /一致/);
  console.log(
    'PASS isolated four-tag build, push, changed files, unchanged checkout and repeat detection'
  );
} finally {
  job?.close();
  process.chdir(root);
  if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) fs.unlinkSync(modules);
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 3 });
}
