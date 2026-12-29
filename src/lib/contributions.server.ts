import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { AUTHOR } from '../config/site';
import { calendarDays, dailyCounts, githubCounts, giteaCounts, type Counts } from './contributions';

const query = `query Calendar($from: DateTime!, $to: DateTime!) {
  viewer {
    login
    contributionsCollection(from: $from, to: $to) {
      contributionCalendar { weeks { contributionDays { date contributionCount } } }
    }
  }
}`;

interface Source {
  name: 'GitHub' | 'Gitea';
  profile: string;
  token?: string;
}

interface Snapshot {
  updated: string;
  counts: Counts;
}

async function request(url: string, authorization: string, body?: string) {
  const response = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { Authorization: authorization, 'Content-Type': 'application/json' },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new Error('HTTP ' + response.status);
  return response;
}

async function refresh(source: Source, now: Date) {
  const { name, profile, token } = source;
  const days = calendarDays(now);
  const url = new URL(profile);
  const login = url.pathname.split('/').pop()!;
  if (!/^[\w.-]+$/.test(login) || url.protocol !== 'https:' || url.username || url.password ||
      url.search || url.hash) throw new Error('Invalid profile');
  if (name === 'GitHub') {
    const body = JSON.stringify({ query, variables: {
      from: days[0] + 'T00:00:00Z', to: now.toISOString(),
    } });
    const response = await request('https://api.github.com/graphql', 'Bearer ' + token, body);
    const scopes = response.headers.get('x-oauth-scopes')?.split(/,\s*/);
    if (scopes && !scopes.some(scope => scope === 'read:user' || scope === 'user')) {
      throw new Error('Missing read:user');
    }
    return githubCounts(await response.json(), login, days);
  }

  const api = new URL('./api/v1/', url).href;
  const auth = 'token ' + token;
  // Verify the viewer before accepting a potentially public-only heatmap.
  const viewer = await (await request(api + 'user', auth)).json();
  if (viewer.login.toLowerCase() !== login.toLowerCase()) throw new Error('Gitea account mismatch');
  const heatmap = await request(api + 'users/' + login + '/heatmap', auth);
  return giteaCounts(await heatmap.json(), days);
}

async function readSnapshot(path: string, now: Date): Promise<Snapshot | undefined> {
  try {
    const { updated, counts } = JSON.parse(await readFile(path, 'utf8'));
    const time = new Date(updated);
    if (time.toISOString() !== updated || time > now) return;
    return { updated, counts: dailyCounts(counts, calendarDays(time)) };
  } catch {
    return;
  }
}

// Server only. Never log API bodies, request headers, account details or raw fetch errors.
export async function loadContributions(source: Source, now: Date, dir = '.cache/contributions') {
  if (!source.profile || !source.token) {
    console.warn('[contributions] ' + source.name + ' is not configured');
    return;
  }
  const id = createHash('sha256').update(source.profile).digest('hex').slice(0, 16);
  const path = join(dir, source.name + '-' + id + '.json');
  const cached = await readSnapshot(path, now);
  const updated = now.toISOString();
  if (cached && cached.updated.slice(0, 10) === updated.slice(0, 10)
    && now.getTime() - Date.parse(cached.updated) < 3600_000) return cached;

  let counts: Counts;
  try {
    counts = await refresh(source, now);
  } catch (error) {
    const status = error instanceof Error && /^HTTP \d{3}$/.test(error.message) ? ' ' + error.message : '';
    console.warn('[contributions] ' + source.name + status + ' refresh failed');
    return cached;
  }
  const snapshot = { updated, counts };
  try {
    await mkdir(dir, { recursive: true });
    await writeFile(path, JSON.stringify(snapshot), 'utf8');
  } catch {
    console.warn('[contributions] could not cache ' + source.name);
  }
  return snapshot;
}

async function readYear() {
  const now = new Date();
  const gitea = import.meta.env.GITEA_URL?.trim().replace(/\/+$/, '');
  const providers: Source[] = [
    { name: 'GitHub', profile: AUTHOR.links.github, token: import.meta.env.CONTRIBUTIONS_GITHUB_TOKEN },
    {
      name: 'Gitea',
      profile: gitea ? gitea + '/' + (import.meta.env.GITEA_USERNAME || AUTHOR.name) : '',
      token: import.meta.env.CONTRIBUTIONS_GITEA_TOKEN,
    },
  ];
  const platforms = await Promise.all(providers.map(async source => ({
    name: source.name, snapshot: await loadContributions(source, now),
  })));
  return { days: calendarDays(now), platforms };
}

// Share one UTC window and one request per source during prerendering.
let year: ReturnType<typeof readYear> | undefined;
export function getContributionYear() {
  if (import.meta.env.DEV) return readYear();
  return year ??= readYear();
}
