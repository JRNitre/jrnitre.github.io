const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { spawn } = require('node:child_process');
const path = require('node:path');
const root = path.dirname(__dirname);
const example = readFileSync(path.join(root, 'src/content/blog/hello.md'), 'utf8');
const worker = spawn(process.execPath, [path.join(__dirname, 'server.cjs')], {
  cwd: root,
  windowsHide: true,
  stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
});
const timer = setTimeout(() => {
  console.error('Preview timed out');
  worker.disconnect();
}, 150000);
let passed = false;
worker.on('exit', (code) => {
  clearTimeout(timer);
  process.exitCode = passed && code === 0 ? 0 : 1;
});
const name = 'a'.repeat(64) + '.png';
const source = path.join(root, 'public/apple-touch-icon.png');
function send(id) {
  const assets = id === 1 ? [{ name, source }] : [];
  worker.send({
    id,
    assets,
    markdown:
      example +
      '\n\nMAShiroTest' +
      id +
      (assets.length ? '\n\n![icon](/mashiro-assets/' + name + ')' : ''),
  });
}
worker.on('message', async ({ url, id, error }) => {
  try {
    assert.ifError(error);
    assert.equal(new URL(url).hostname, '127.0.0.1');
    const html = await (await fetch(url)).text();
    const image = await fetch(new URL('/mashiro-assets/' + name, url));
    if (id === 1) {
      assert.ok(html.includes(name));
      assert.deepEqual(Buffer.from(await image.arrayBuffer()), readFileSync(source));
    } else assert.equal(image.status, 404);
    for (const fragment of ['MAShiroTest' + id, 'typst-figure', 'register-map'])
      assert.ok(html.includes(fragment), fragment);
    console.log('PASS revision', id);
    if (id === 1) return send(2);
    passed = true;
  } catch (err) {
    console.error(err);
  }
  worker.disconnect();
});
send(1);
