import { describe, expect, it } from 'vitest';
import { fetchLatestRelease, fetchRepoStats } from './repo-stats.mjs';

const payload = { stargazers_count: 537, forks_count: 54, subscribers_count: 3 };
const releasePayload = {
  tag_name: 'v2.105.8',
  html_url: 'https://github.com/ttlequals0/MinusPod/releases/tag/v2.105.8',
  assets: [
    { name: 'checksums.txt', browser_download_url: 'https://github.com/ttlequals0/MinusPod/releases/download/v2.105.8/checksums.txt' },
    { name: 'MinusPod-2.105.8-arm64.dmg', browser_download_url: 'https://github.com/ttlequals0/MinusPod/releases/download/v2.105.8/MinusPod-2.105.8-arm64.dmg' },
  ],
};

// a fetch stand-in that records its calls and answers with one body
function recording(body, { ok = true, status = 200 } = {}) {
  const calls = [];
  const fetchFn = async (url, init) => {
    calls.push({ url, init });
    return { ok, status, json: async () => body };
  };
  return { calls, fetchFn };
}

describe('fetchRepoStats', () => {
  it('asks the GitHub API for the repo and keeps the two counts', async () => {
    const { calls, fetchFn } = recording(payload);
    expect(await fetchRepoStats(fetchFn, '')).toEqual({ stars: 537, forks: 54 });
    expect(calls[0].url).toBe('https://api.github.com/repos/ttlequals0/MinusPod');
    expect(calls[0].init.headers['User-Agent']).toBeTruthy();
    expect(calls[0].init.headers.Authorization).toBeUndefined();
  });

  it('sends the token as a bearer header when one is set', async () => {
    const { calls, fetchFn } = recording(payload);
    await fetchRepoStats(fetchFn, 'ghs_x');
    expect(calls[0].init.headers.Authorization).toBe('Bearer ghs_x');
  });

  it('rejects an error status and a payload without counts', async () => {
    await expect(fetchRepoStats(recording({}, { ok: false, status: 403 }).fetchFn, '')).rejects.toThrow('403');
    await expect(fetchRepoStats(recording({ message: 'Moved' }).fetchFn, '')).rejects.toThrow('no counts');
  });
});

describe('fetchLatestRelease', () => {
  it('asks the GitHub API for the latest stable release and picks the arm64 DMG', async () => {
    const { calls, fetchFn } = recording(releasePayload);
    expect(await fetchLatestRelease(fetchFn, 'ghs_x')).toEqual({
      tag: 'v2.105.8',
      version: '2.105.8',
      url: 'https://github.com/ttlequals0/MinusPod/releases/tag/v2.105.8',
      macDownloadUrl: 'https://github.com/ttlequals0/MinusPod/releases/download/v2.105.8/MinusPod-2.105.8-arm64.dmg',
    });
    expect(calls[0].url).toBe('https://api.github.com/repos/ttlequals0/MinusPod/releases/latest');
    expect(calls[0].init.headers.Authorization).toBe('Bearer ghs_x');
  });

  it('returns null macDownloadUrl when the release has no DMG asset', async () => {
    const { fetchFn } = recording({ ...releasePayload, assets: [] });
    expect(await fetchLatestRelease(fetchFn, '')).toEqual({
      tag: 'v2.105.8',
      version: '2.105.8',
      url: 'https://github.com/ttlequals0/MinusPod/releases/tag/v2.105.8',
      macDownloadUrl: null,
    });
  });

  it('rejects an error status or an incomplete release payload', async () => {
    await expect(fetchLatestRelease(recording({}, { ok: false, status: 404 }).fetchFn, '')).rejects.toThrow('404');
    await expect(fetchLatestRelease(recording({ tag_name: 'v1.0.0', html_url: 'http://insecure' }).fetchFn, '')).rejects.toThrow('incomplete');
    await expect(fetchLatestRelease(recording({ html_url: 'https://example.com' }).fetchFn, '')).rejects.toThrow('incomplete');
  });
});
