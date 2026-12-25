import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { isMain } from './lib/cli.mjs';
import { repoRoot } from './lib/main-dir.mjs';
import { REPO } from '../shared/repo.mjs';

const githubHeaders = (token) => {
  const headers = { Accept: 'application/vnd.github+json', 'User-Agent': 'minuspod.app-build' };
  if (token) headers.Authorization = `Bearer ${token}`;
  return headers;
};

// GitHub requires a User-Agent. Without a token the limit is 60 requests an hour per address, shared by every job on a runner.
export async function fetchRepoStats(fetchFn = fetch, token = process.env.GITHUB_TOKEN) {
  const res = await fetchFn(`https://api.github.com/repos/${REPO}`, { headers: githubHeaders(token), signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status} for ${REPO}`);
  const { stargazers_count: stars, forks_count: forks } = await res.json();
  if (!Number.isInteger(stars) || !Number.isInteger(forks)) throw new Error(`GitHub API payload for ${REPO} has no counts`);
  return { stars, forks };
}

const isHttps = (u) => typeof u === 'string' && u.startsWith('https://');

// GitHub's /releases/latest returns the newest published non-prerelease (stable) release.
export async function fetchLatestRelease(fetchFn = fetch, token = process.env.GITHUB_TOKEN) {
  const res = await fetchFn(`https://api.github.com/repos/${REPO}/releases/latest`, { headers: githubHeaders(token), signal: AbortSignal.timeout(5_000) });
  if (!res.ok) throw new Error(`GitHub API answered ${res.status} for ${REPO} latest release`);
  const { tag_name: tag, html_url: url, assets } = await res.json();
  if (typeof tag !== 'string' || !tag.trim() || !isHttps(url)) throw new Error(`GitHub API payload for ${REPO} latest release is incomplete`);
  const list = Array.isArray(assets) ? assets.filter((a) => typeof a?.name === 'string' && isHttps(a?.browser_download_url)) : [];
  const dmg = list.find((a) => /-arm64\.dmg$/i.test(a.name)) ?? list.find((a) => /\.dmg$/i.test(a.name));
  const cleanTag = tag.trim();
  return {
    tag: cleanTag,
    version: cleanTag.replace(/^v/i, ''),
    url,
    macDownloadUrl: dmg ? dmg.browser_download_url : null,
  };
}

if (isMain(import.meta.url)) {
  // a GitHub hiccup must not block a deploy: each piece falls back independently
  const [statsResult, releaseResult] = await Promise.allSettled([fetchRepoStats(), fetchLatestRelease()]);
  let stats = { stars: null, forks: null };
  if (statsResult.status === 'fulfilled') stats = statsResult.value;
  else console.warn(`repo-stats: ${statsResult.reason.message}; the footer falls back to a plain GitHub link`);
  let release = null;
  if (releaseResult.status === 'fulfilled') release = releaseResult.value;
  else console.warn(`repo-stats: ${releaseResult.reason.message}; the hero falls back to the releases page`);
  const out = resolve(repoRoot, 'shared/generated/repo-stats.json');
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, JSON.stringify({ ...stats, release }, null, 2) + '\n');
  if (stats.stars !== null) console.log(`repo-stats: ${REPO} ${stats.stars} stars, ${stats.forks} forks`);
  if (release !== null) console.log(`repo-stats: ${REPO} latest stable ${release.tag}${release.macDownloadUrl ? ' (with Mac DMG)' : ' (no Mac DMG)'}`);
}
