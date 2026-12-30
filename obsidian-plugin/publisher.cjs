// External Node worker. The user's checkout is never staged or switched.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const crypto = require('node:crypto');
const root = process.cwd();
function run(cwd, cmd, ...args) {
  try {
    return execFileSync(cmd, args, {
      cwd,
      encoding: 'utf8',
      windowsHide: true,
      timeout: 240000,
      maxBuffer: 16 * 1024 * 1024,
      stdio: ['ignore', 'pipe', 'pipe'],
      env: { ...process.env, GIT_TERMINAL_PROMPT: '0', ASTRO_TELEMETRY_DISABLED: '1' },
    }).trim();
  } catch (e) {
    throw Error(
      (String(e.stdout || '') + '\n' + String(e.stderr || e.message)).trim().slice(-2000)
    );
  }
}
function session({ slug, markdown, assets }, report, localTest = false) {
  if (!/^[a-z0-9][a-z0-9_-]*$/.test(slug) || slug === 'obsidian-preview')
    throw Error('无效的文章路径');
  const local = (...args) => run(root, 'git', ...args);
  const remote = local('remote', 'get-url', 'origin');
  const match = remote.match(
    /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+\/[\w.-]+?)\.git$/i
  );
  if (!match && !localTest)
    throw Error('请使用不带凭据的 GitHub HTTPS 或 SSH origin（以 .git 结尾）');
  const repo = match?.[1];
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mashiro-publish-'));
  const git = (...args) => run(temp, 'git', ...args);
  const modules = path.join(temp, 'node_modules');
  let linked = false;
  function close() {
    if (linked) {
      fs.unlinkSync(modules);
      linked = false;
    }
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
  try {
    report('正在读取远端 master');
    run(
      root,
      'git',
      'clone',
      '--depth',
      '1',
      '--single-branch',
      '--branch',
      'master',
      '--',
      remote,
      temp
    );
    const base = git('rev-parse', 'HEAD');
    const article = 'src/content/blog/' + slug + '.md';
    if (local('status', '--porcelain', '--', article))
      throw Error('本地同名文章有未提交改动，请先处理');
    if (fs.existsSync(path.join(temp, article + 'x'))) throw Error('存在同名 MDX 文章');
    const files = [article];
    // Do not follow links out of the isolated checkout.
    function write(relative, bytes) {
      let target = temp;
      for (const part of relative.split('/')) {
        target = path.join(target, part);
        if (fs.lstatSync(target, { throwIfNoEntry: false })?.isSymbolicLink())
          throw Error('不允许链接路径');
      }
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, bytes);
    }
    write(article, markdown);
    for (const { name, source } of assets) {
      if (!/^[a-f0-9]{64}\.(png|jpe?g|webp|gif|avif|svg|pdf)$/.test(name))
        throw Error('附件名无效');
      const bytes = fs.readFileSync(source);
      if (!name.startsWith(crypto.createHash('sha256').update(bytes).digest('hex')))
        throw Error('附件已变化，请重新发布');
      files.push('public/mashiro-assets/' + name);
      write(files.at(-1), bytes);
    }
    git('add', '--', ...files);
    const diff = git('diff', '--cached', '--no-color', '--', article);
    if (!git('diff', '--cached', '--name-only')) throw Error('远端内容已一致，无需发布');
    report('正在隔离构建远端博客与文章');
    for (const name of ['package.json', 'pnpm-lock.yaml']) {
      if (run(temp, 'git', 'hash-object', name) !== local('hash-object', name))
        throw Error('远端依赖不同，请先同步博客仓库并安装依赖');
    }
    fs.symlinkSync(path.join(root, 'node_modules'), modules, 'junction');
    linked = true;
    const cli = path.join(modules, 'astro/bin/astro.mjs');
    for (const cmd of ['check', 'build']) run(temp, process.execPath, cli, cmd);
    if (!fs.existsSync(path.join(temp, 'dist/post', slug, 'index.html')))
      throw Error('未生成文章页面');
    return {
      close,
      diff,
      repo,
      base,
      push() {
        report('正在提交并推送 master');
        if (git('ls-remote', 'origin', 'refs/heads/master').split(/\s/)[0] !== base)
          throw Error('远端已更新，请重新检查差异');
        const author = local('config', 'user.name'),
          email = local('config', 'user.email');
        git(
          '-c',
          'user.name=' + author,
          '-c',
          'user.email=' + email,
          'commit',
          '-m',
          'docs(blog)：发布文章 ' + slug,
          '-m',
          '实现内容：\n- 同步文章正文、属性和引用的附件\n\nAgent：MAShiro Blog | Model：无（本地插件） | 推理强度：不适用'
        );
        const sha = git('rev-parse', 'HEAD');
        git('push', 'origin', 'HEAD:refs/heads/master');
        if (git('ls-remote', 'origin', 'refs/heads/master').split(/\s/)[0] !== sha)
          throw Error('推送后远端已变化，请核对 ' + sha);
        return sha;
      },
    };
  } catch (e) {
    close();
    throw e;
  }
}
function snapshot(localTest = false) {
  const remote = run(root, 'git', 'remote', 'get-url', 'origin');
  if (
    !localTest &&
    !/^(?:https:\/\/github\.com\/|git@github\.com:)[\w.-]+\/[\w.-]+\.git$/i.test(remote)
  )
    throw Error('请检查 GitHub origin 地址');
  const temp = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'mashiro-sync-'));
  try {
    run(
      root,
      'git',
      'clone',
      '--no-checkout',
      '--depth',
      '1',
      '--single-branch',
      '--branch',
      'master',
      '--',
      remote,
      temp
    );
    const sha = run(temp, 'git', 'rev-parse', 'HEAD');
    const entries = run(temp, 'git', 'ls-tree', 'HEAD:src/content/blog').split('\n');
    const articles = [];
    for (const row of entries) {
      const m = row.match(/^100(?:644|755) blob ([a-f0-9]+)\t([a-z0-9][a-z0-9_-]*)\.md$/);
      if (!m) continue;
      const text = execFileSync('git', ['cat-file', 'blob', m[1]], {
        cwd: temp,
        encoding: 'utf8',
        windowsHide: true,
        maxBuffer: 16 * 1024 * 1024,
      });
      articles.push({ slug: m[2], text });
    }
    return { sha, articles };
  } finally {
    fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
  }
}
module.exports = { session, snapshot };
if (require.main === module) {
  let job;
  const send = (msg) => {
    if (process.connected) process.send(msg);
  };
  function finish() {
    job?.close();
    job = null;
    if (process.connected) process.disconnect();
  }
  process.on('disconnect', () => {
    job?.close();
    job = null;
  });
  process.on('message', (msg) => {
    try {
      if (msg.action === 'snapshot' && !job) {
        send(snapshot());
        finish();
      } else if (msg.action === 'prepare' && !job) {
        job = session(msg, (status) => send({ status }));
        send({ ready: true, repo: job.repo, diff: job.diff, base: job.base });
      } else if (msg.action === 'push' && job) {
        send({ sha: job.push(), repo: job.repo });
        finish();
      } else finish();
    } catch (e) {
      send({ error: e.message });
      finish();
    }
  });
}
