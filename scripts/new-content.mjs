#!/usr/bin/env node
/**
 * Create a post or a note with frontmatter the content schema accepts, so writing starts at the
 * body instead of at the metadata.
 *
 *   node scripts/new-content.mjs post
 *   node scripts/new-content.mjs note
 *
 * Flags:
 *   --check           print the categories and tags parsed from src/config/site.ts as JSON
 *   --out-dir <dir>   write into <dir> instead of src/content (used by the tests)
 *
 * The taxonomy is read from src/config/site.ts with a conservative parser, not imported: Node
 * cannot load that TypeScript module directly. `src/lib/__tests__/authoring.test.ts` compares the
 * parsed lists with the real exports, so a change in the file format fails `npm test` instead of
 * silently offering stale IDs.
 */
import { spawnSync } from 'node:child_process';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import { stdin, stdout } from 'node:process';

const ROOT = resolve(import.meta.dirname, '..');
const SITE_FILE = join(ROOT, 'src', 'config', 'site.ts');
/** Asia/Shanghai has no daylight saving, so a fixed offset is exact. */
const TIME_ZONE = 'Asia/Shanghai';
const OFFSET = '+08:00';
const DEV_ORIGIN = 'http://localhost:4321';
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const CONTENT = {
  post: { dir: join(ROOT, 'src', 'content', 'blog'), url: (id) => `/post/${id}/` },
  note: { dir: join(ROOT, 'src', 'content', 'notes'), url: (id) => `/notes/#note-${id}` },
};

/** `{ id: 'Writing', name: '写作' }` entries inside one `indexTerms([...])` call. */
export function readTaxonomy(source) {
  const termsOf = (name) => {
    const block = source.match(new RegExp(`export const ${name} = indexTerms\\(\\[([\\s\\S]*?)\\]\\);`));
    if (!block) throw new Error(`无法从 src/config/site.ts 读取 ${name}，请确认导出写法没有改动。`);
    const terms = [...block[1].matchAll(/\{\s*id:\s*'([A-Za-z]+)'\s*,\s*name:\s*'([^']*)'\s*\}/g)].map(
      ([, id, label]) => ({ id, label: label.trim() }),
    );
    if (!terms.length) throw new Error(`src/config/site.ts 中的 ${name} 没有解析到任何条目。`);
    return terms;
  };
  return { categories: termsOf('CATEGORIES'), tags: termsOf('TAGS') };
}

/** Single-quoted YAML: only ' needs escaping, and a line break would end the scalar. */
export function quote(value) {
  return `'${value.replace(/[\r\n]+/g, ' ').replaceAll("'", "''")}'`;
}

/** Keep ASCII words from the title as a starting point; Chinese titles fall back to the date. */
export function suggestSlug(title, date) {
  const words = title.toLowerCase().match(/[a-z0-9]+/g) ?? [];
  return words.length ? words.slice(0, 6).join('-') : date;
}

/** Notes are named after their date; a second note on the same day gets -2, -3, … */
export function uniqueNoteId(base, taken) {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

export function postDocument({ title, description, date, category, tags }) {
  const lines = ['---', `title: ${quote(title)}`];
  const summary = description.trim();
  if (summary) lines.push(`description: ${quote(summary)}`);
  lines.push(
    `pubDate: '${date}'`,
    `category: '${category}'`,
    `tags: [${tags.map(quote).join(', ')}]`,
    'isDraft: true',
    '---',
    '',
  );
  return `${lines.join('\n')}\n`;
}

export function noteDocument({ date, time, title, tags, offset = OFFSET }) {
  const lines = ['---', `pubDate: '${date}T${time}:00${offset}'`];
  const heading = title?.trim();
  if (heading) lines.push(`title: ${quote(heading)}`);
  if (tags.length) lines.push(`tags: [${tags.map(quote).join(', ')}]`);
  lines.push('isDraft: true', '---', '');
  return `${lines.join('\n')}\n`;
}

function shanghaiNow() {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date());
  const get = (type) => parts.find((part) => part.type === type)?.value ?? '';
  return { date: `${get('year')}-${get('month')}-${get('day')}`, time: `${get('hour')}:${get('minute')}` };
}

// ---------------------------------------------------------------------------------------------
// CLI
// ---------------------------------------------------------------------------------------------

function runCli(argv) {
  const options = { kind: 'post', check: false, outDir: '' };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--check') options.check = true;
    else if (arg === '--out-dir') {
      options.outDir = argv[++i] ?? '';
      if (!options.outDir) {
        console.error('--out-dir 需要一个目录参数。');
        process.exitCode = 1;
        return;
      }
    }
    else if (arg === 'post' || arg === 'note') options.kind = arg;
    else if (arg === '--help' || arg === '-h') {
      console.log('用法：node scripts/new-content.mjs [post|note] [--check] [--out-dir <dir>]');
      return;
    } else {
      console.error(`未知参数：${arg}`);
      process.exitCode = 1;
      return;
    }
  }

  let taxonomy;
  try {
    taxonomy = readTaxonomy(readFileSync(SITE_FILE, 'utf8'));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
    return;
  }
  const { categories, tags } = taxonomy;

  if (options.check) {
    console.log(JSON.stringify({ categories, tags }, null, 2));
    return;
  }

  const termOf = (token, terms) =>
    /^\d+$/.test(token) ? terms[Number(token) - 1]?.id : terms.find((term) => term.id.toLowerCase() === token.toLowerCase())?.id;

  function readTags(raw, minimum) {
    const ids = [];
    for (const token of raw.split(/[,，、\s]+/).filter(Boolean)) {
      const id = termOf(token, tags);
      if (!id) return { error: `没有这个标签：${token}` };
      if (!ids.includes(id)) ids.push(id);
    }
    if (ids.length < minimum) return { error: `至少要选 ${minimum} 个标签。` };
    if (ids.length > 3) return { error: '一篇文章最多 3 个标签。' };
    return { ids };
  }

  const listChoices = (terms) => {
    const width = Math.max(...terms.map((term) => term.id.length));
    terms.forEach((term, index) => {
      console.log(`  ${String(index + 1).padStart(2)}) ${term.id.padEnd(width)}  ${term.label}`);
    });
  };

  const existingIds = (dir) => {
    try {
      return new Set(
        readdirSync(dir)
          .filter((file) => /\.mdx?$/.test(file))
          .map((file) => file.replace(/\.mdx?$/, '').toLowerCase()),
      );
    } catch {
      return new Set();
    }
  };

  const rl = createInterface({ input: stdin, output: stdout });

  // Answers are queued instead of asking one at a time: pasted or piped input arrives in one
  // chunk, and `rl.question` would drop every line that is not the one it is waiting for.
  const queued = [];
  const waiting = [];
  let closed = false;
  rl.on('line', (line) => {
    const resolveNext = waiting.shift();
    if (resolveNext) resolveNext(line);
    else queued.push(line);
  });
  rl.on('close', () => {
    closed = true;
    while (waiting.length) waiting.shift()(undefined);
  });
  const nextLine = () => {
    if (queued.length) return Promise.resolve(queued.shift());
    if (closed) return Promise.resolve(undefined);
    return new Promise((resolveNext) => waiting.push(resolveNext));
  };

  /** Ask until `validate` accepts the answer (Enter uses `fallback`). Undefined means EOF. */
  async function ask(message, { fallback = '', validate } = {}) {
    for (;;) {
      rl.setPrompt(message);
      rl.prompt();
      const answer = await nextLine();
      if (answer === undefined) return undefined;
      const value = answer.trim() || fallback;
      const error = validate?.(value);
      if (!error) return value;
      console.log(`  ${error}`);
    }
  }

  function write({ kind, id, content }) {
    const dir = options.outDir || CONTENT[kind].dir;
    const file = join(dir, `${id}.md`);
    mkdirSync(dir, { recursive: true });
    // wx: never overwrite an existing file, even one that appeared while prompting.
    writeFileSync(file, content, { encoding: 'utf8', flag: 'wx' });

    console.log(`\n已创建 ${relative(process.cwd(), file) || file}`);
    console.log(`预览 ${DEV_ORIGIN}${CONTENT[kind].url(id)}（先运行 npm.cmd run dev）`);
    console.log(
      kind === 'post'
        ? '用 ## 分章，正文首段会自动成为摘要；写完把 isDraft 改成 false 即发布。'
        : '把 isDraft 改成 false 即发布；日期时间取自 Asia/Shanghai。',
    );
    if (process.env.TERM_PROGRAM === 'vscode') {
      const command = process.platform === 'win32' ? 'code.cmd' : 'code';
      spawnSync(command, ['-r', file], { stdio: 'ignore', shell: process.platform === 'win32' });
    }
  }

  async function createPost(now) {
    console.log('新建文章');
    const title = await ask('标题：', { validate: (value) => (value ? '' : '标题不能为空。') });
    if (title === undefined) return console.error('已取消。');
    const description = await ask('摘要（回车留空，缺省时自动取正文首段）：');
    if (description === undefined) return console.error('已取消。');

    const dir = options.outDir || CONTENT.post.dir;
    const taken = existingIds(dir);
    let fallback = suggestSlug(title, now.date);
    let slug;
    for (;;) {
      slug = await ask(`文件名 / URL 后缀（回车用 ${fallback || '…'}）：`, {
        fallback,
        validate: (value) => (SLUG.test(value) ? '' : '只能用小写英文字母、数字和短横线，例如 esp32-spi-oled。'),
      });
      if (slug === undefined) return console.error('已取消。');
      if (!taken.has(slug)) break;
      console.log(`  ${slug} 已存在，换一个。`);
      fallback = '';
    }

    console.log('分类：');
    listChoices(categories);
    const defaultCategory = categories.find((term) => term.id === 'Writing')?.id ?? categories[0].id;
    const category = await ask(`分类序号或 ID（回车用 ${defaultCategory}）：`, {
      fallback: defaultCategory,
      validate: (value) => (termOf(value, categories) ? '' : '请填序号或已注册的分类 ID。'),
    });
    if (category === undefined) return console.error('已取消。');

    console.log('标签（1–3 个）：');
    listChoices(tags);
    const rawTags = await ask('标签序号或 ID，逗号分隔：', { validate: (value) => readTags(value, 1).error ?? '' });
    if (rawTags === undefined) return console.error('已取消。');

    write({
      kind: 'post',
      id: slug,
      content: postDocument({
        title,
        description,
        date: now.date,
        category: termOf(category, categories),
        tags: readTags(rawTags, 1).ids,
      }),
    });
  }

  async function createNote(now) {
    console.log('新建随笔');
    const title = await ask('标题（回车留空）：');
    if (title === undefined) return console.error('已取消。');
    console.log('标签（可留空，最多 3 个）：');
    listChoices(tags);
    const rawTags = await ask('标签序号或 ID，逗号分隔：', { validate: (value) => readTags(value, 0).error ?? '' });
    if (rawTags === undefined) return console.error('已取消。');
    const suffix = await ask('文件名后缀（回车只用日期，便于固定链接）：', {
      validate: (value) => (value === '' || SLUG.test(value) ? '' : '只能用小写英文字母、数字和短横线。'),
    });
    if (suffix === undefined) return console.error('已取消。');

    const base = suffix ? `${now.date}-${suffix}` : now.date;
    const id = uniqueNoteId(base, existingIds(options.outDir || CONTENT.note.dir));
    write({ kind: 'note', id, content: noteDocument({ ...now, title, tags: readTags(rawTags, 0).ids }) });
  }

  const now = shanghaiNow();
  const run = options.kind === 'post' ? createPost : createNote;
  run(now).finally(() => rl.close());
}

// Case-insensitive compare: Windows paths differ in case between the command line and disk.
if (process.argv[1]?.toLowerCase() === import.meta.filename.toLowerCase()) {
  runCli(process.argv.slice(2));
}
