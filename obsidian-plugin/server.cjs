// Run under external Node, away from Electron's native module ABI.
const fs = require('node:fs');
const path = require('node:path');
const { tmpdir } = require('node:os');
const { createRequire } = require('node:module');
const { pathToFileURL } = require('node:url');
const { setTimeout: delay } = require('node:timers/promises');

const root = process.cwd();
const temp = fs.mkdtempSync(path.join(tmpdir(), 'mashiro-blog-'));
const modules = path.join(temp, 'node_modules');
const draft = path.join(temp, 'src/content/blog/obsidian-preview.md');
let server,
  url,
  latest,
  busy = false,
  closing = false;

function cleanup() {
  process.chdir(root);
  if (fs.lstatSync(modules, { throwIfNoEntry: false })?.isSymbolicLink()) {
    fs.unlinkSync(modules);
  }
  fs.rmSync(temp, { recursive: true, force: true, maxRetries: 3 });
}
process.on('exit', cleanup);
async function stop() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(), 4000).unref();
  try {
    await server?.stop();
  } finally {
    process.exit();
  }
}
process.on('disconnect', stop);
process.on('SIGTERM', stop);

async function start() {
  for (const name of [
    'src',
    'public',
    'plugins',
    'typst',
    'astro.config.mjs',
    'package.json',
    'tsconfig.json',
    'tailwind.config.mjs',
  ]) {
    fs.cpSync(path.join(root, name), path.join(temp, name), { recursive: true });
  }
  fs.symlinkSync(path.join(root, 'node_modules'), modules, 'junction');
  process.chdir(temp);
  const resolve = createRequire(path.join(root, 'package.json')).resolve;
  const { dev } = await import(pathToFileURL(resolve('astro')).href);
  server = await dev({
    server: { host: '127.0.0.1', port: 4371, open: false },
    vite: { cacheDir: path.join(temp, '.vite') },
    logLevel: 'error',
  });
  url = 'http://127.0.0.1:' + server.address.port + '/post/obsidian-preview/';
}

// Only announce a page after Astro has actually rendered this edit.
async function render() {
  busy = true;
  while (latest && !closing) {
    const { id, markdown, assets = [] } = latest;
    latest = null;
    try {
      const marker = 'preview-revision-' + id;
      const source = markdown + '\n\n<span hidden id="' + marker + '"></span>\n';
      if (!server) {
        await start();
      }
      const dir = path.join(temp, 'public/mashiro-assets');
      fs.mkdirSync(dir, { recursive: true });
      const keep = new Set();
      for (const { source: input, name } of assets) {
        if (!/^[a-f0-9]{64}\.(png|jpe?g|webp|gif|avif|svg|pdf)$/.test(name))
          throw Error('不支持的附件类型');
        const dest = path.join(dir, name);
        if (!fs.existsSync(dest)) fs.copyFileSync(input, dest);
        keep.add(name);
      }
      for (const name of fs.readdirSync(dir)) {
        if (!keep.has(name)) fs.unlinkSync(path.join(dir, name));
      }
      fs.writeFileSync(draft, source);
      for (let i = 0; !latest && !closing; i++) {
        await delay(180);
        const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
        const html = await response.text();
        if (response.ok && html.includes(marker)) {
          process.send({ id, url });
          break;
        }
        if (i >= 24) throw Error('预览未更新，请检查文章属性、代码块和 Astro 日志。');
      }
    } catch (error) {
      if (!closing) process.send({ id, error: error.message });
    }
  }
  busy = false;
}
process.on('message', (message) => {
  latest = message;
  if (!busy) void render();
});
