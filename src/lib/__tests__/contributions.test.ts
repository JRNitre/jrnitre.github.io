import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { activityLevel, calendarDays, calendarLayout, giteaCounts, githubCounts } from '../contributions';
import { loadContributions } from '../contributions.server';

const now = new Date('2024-03-01T00:01:00Z');
const dates = calendarDays(now);
const source = { name: 'GitHub', profile: 'https://github.com/example', token: 'test-secret' } as const;
const github = {
  data: { viewer: { login: 'Example', contributionsCollection: {
    contributionCalendar: { weeks: [{ contributionDays: dates.map((date, i) => ({
      date, contributionCount: i, repository: 'private-name',
    })) }] },
  } } },
};
let directory: string;

afterEach(async () => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  if (directory) {
    await rm(directory, { recursive: true, force: true });
    directory = '';
  }
});

describe('contribution walls', () => {
  it('aligns 365 UTC dates to Sunday columns, including leap day', () => {
    expect(dates).toHaveLength(365);
    expect(dates.slice(-2)).toEqual(['2024-02-29', '2024-03-01']);
    for (let i = 0; i < 7; i++) {
      const days = calendarDays(new Date(now.getTime() + i * 86400000));
      const { offset, weeks, months } = calendarLayout(days);
      expect(weeks).toBe(53);
      expect(offset).toBe(new Date(days[0]).getUTCDay());
      expect(months.every(m => m.column >= 0 && m.column + 3 <= weeks)).toBe(true);
    }
  });

  it('keeps counts only and rejects incomplete, mismatched or errored GitHub results', () => {
    expect(githubCounts(github, 'example', dates)['2024-03-01']).toBe(364);
    expect(() => githubCounts(github, 'other', dates)).toThrow();
    expect(() => githubCounts(github, 'example', ['2023-01-01'])).toThrow();
    expect(() => githubCounts({ ...github, errors: [{}] }, 'example', dates)).toThrow();
  });

  it('adds Gitea buckets on the same UTC day and ignores dates outside the window', () => {
    const bucket = (time: string) => ({ timestamp: Date.parse(time) / 1000, contributions: 4 });
    const counts = giteaCounts([
      bucket('2024-02-29T23:45:00Z'), bucket('2024-02-29T00:00:00Z'),
      bucket('2024-03-01T00:00:00Z'), bucket('2023-01-01T00:00:00Z'),
    ], dates);
    expect(counts['2024-02-29']).toBe(8);
    expect(counts['2024-03-01']).toBe(4);
    expect(counts['2024-02-28']).toBe(0);
    expect(counts['2023-01-01']).toBeUndefined();
    expect(() => giteaCounts([{ ...bucket(dates[0]), contributions: -1 }], dates)).toThrow();
    expect(() => giteaCounts(null, dates)).toThrow();
  });

  it('distinguishes unavailable days from zero contributions and shares both scales', () => {
    expect([undefined, 0, 1, 4, 8, 13, 500].map(activityLevel)).toEqual(['unknown', 0, 1, 2, 3, 4, 4]);
  });

  it('never requests anonymous activity and avoids unsafe Gitea URLs', async () => {
    const fetch = vi.fn();
    vi.stubGlobal('fetch', fetch);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    await loadContributions({ ...source, token: '' }, now);
    await loadContributions({ ...source, name: 'Gitea', profile: 'http://git.example.org/example' }, now);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('caches only sanitized data and preserves it across failed refreshes', async () => {
    directory = await mkdtemp(join(tmpdir(), 'blog-calendar-'));
    const fetch = vi.fn().mockResolvedValueOnce(Response.json(github))
      .mockRejectedValueOnce(new Error('test-secret'));
    vi.stubGlobal('fetch', fetch);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const fresh = await loadContributions(source, now, directory);
    expect(fresh?.counts[dates[1]]).toBe(1);
    const cached = await readFile(join(directory, (await readdir(directory))[0]), 'utf8');
    expect(cached).not.toMatch(/Example|private-name|test-secret/i);
    expect(JSON.parse(cached)).toEqual(fresh);
    expect(await loadContributions(source, now, directory)).toEqual(fresh);
    expect(fetch).toHaveBeenCalledTimes(1);
    const later = new Date('2024-03-02T01:00:00Z');
    const fallback = await loadContributions(source, later, directory);
    expect(fetch).toHaveBeenCalledTimes(2);
    expect(fallback).toEqual(fresh);
    expect(fallback?.counts['2024-03-02']).toBeUndefined();
    expect(JSON.stringify(warn.mock.calls)).not.toContain('test-secret');
  });

  it('checks the Gitea account and authenticates the heatmap on a subpath', async () => {
    directory = await mkdtemp(join(tmpdir(), 'blog-calendar-'));
    const fetch = vi.fn().mockResolvedValueOnce(Response.json({ login: 'example' }))
      .mockResolvedValueOnce(Response.json([{ timestamp: now.getTime() / 1000, contributions: 6 }]));
    vi.stubGlobal('fetch', fetch);
    const result = await loadContributions({
      ...source, name: 'Gitea', profile: 'https://git.example.org/git/example',
    }, now, directory);
    expect(result?.counts['2024-03-01']).toBe(6);
    expect(fetch).toHaveBeenLastCalledWith('https://git.example.org/git/api/v1/users/example/heatmap',
      expect.objectContaining({ redirect: 'error', headers: expect.objectContaining({ Authorization: 'token test-secret' }) }));
  });
});
