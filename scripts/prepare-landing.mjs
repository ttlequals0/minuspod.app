import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { isMain, resetDir } from './lib/cli.mjs';
import { mainDir, repoRoot } from './lib/main-dir.mjs';
import { git, lastCommitDates } from './lib/git.mjs';
import { parseVideoTable } from './lib/videos.mjs';
import { loadSiteTitles } from './lib/site-titles.mjs';
import { writeIco } from './lib/ico.mjs';
import { HEADING, LINK_RE, fenceMask, headingSlug, sectionOf, stripMarkdown } from './lib/md.mjs';
import { VIDEO_LINE, rewriteLink } from './prepare-docs.mjs';
import { BENCHMARK_PAGES } from '../shared/benchmark-pages.mjs';
import { REPO_URL } from '../shared/repo.mjs';
import { DOCS_SITE, LANDING_SITE } from '../shared/social.mjs';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const humanize = (t) => cap(t.replace(/-/g, ' '));

// the validator capture is a third-party site, not the app; the Nord dashboard repeats the dashboard
export const EXCLUDED_SHOTS = new Set(['podcasting-2.0-validator.png', 'dashboard-desktop-nord.png', 'dashboard-mobile-nord.png']);
export const landingShots = (files) => files.filter((f) => f.endsWith('.png') && !EXCLUDED_SHOTS.has(f));

// whole-app views first, then feature screens; unlisted screenshots follow in name order, unlisted videos in table order
export const GALLERY_ORDER = ['dashboard', 'dashboard-themes', 'feed-detail', 'episode-detail', 'queue', 'history', 'stats',
  'ads-detected', 'ad-editor', 'sponsors', 'patterns', 'cue-matches', 'cue-templates', 'cue-editor', 'settings', 'cover-art-badge'];
export const VIDEO_ORDER = ['demo', 'getting-started', 'how-it-works', 'processing-modes', 'review-queue', 'patterns', 'audio-cues', 'local-feeds', 'providers', 'podcasting-2', 'youtube'];
const rank = (order, k) => {
  const i = order.indexOf(k);
  return i === -1 ? order.length : i;
};

export function groupScreenshots(files) {
  const groups = new Map();
  for (const f of [...files].sort()) {
    const m = /^(.+?)-(desktop|mobile)(?:-(.+))?\.png$/.exec(f);
    const base = m ? (m[3] ? `${m[1]}-${m[3]}` : m[1]) : f.replace(/\.png$/, '');
    if (!groups.has(base)) {
      const label = m?.[3] ? `${humanize(m[1])} (${cap(m[3])} theme)` : humanize(base);
      groups.set(base, { label, files: [] });
    }
    groups.get(base).files.push({ file: f, kind: m ? m[2] : 'single' });
  }
  // insertion order is already alphabetical, so the stable sort keeps unlisted groups in name order
  return [...groups.entries()].sort(([a], [b]) => rank(GALLERY_ORDER, a) - rank(GALLERY_ORDER, b)).map(([, g]) => g);
}

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function pngSize(path) {
  const b = Buffer.alloc(24);
  const fd = openSync(path, 'r');
  const n = readSync(fd, b, 0, 24, 0);
  closeSync(fd);
  if (n < 24 || !b.subarray(0, 8).equals(PNG_SIGNATURE)) throw new Error(`${path} is not a PNG file`);
  return { w: b.readUInt32BE(16), h: b.readUInt32BE(20) };
}

// repeat until stable so a tag split by another tag cannot survive one pass
function stripTags(text) {
  let prev;
  do {
    prev = text;
    text = text.replace(/<[^>]*>/g, '');
  } while (text !== prev);
  return text;
}

export function extractPitch(readme) {
  const para = readme.split(/\n\s*\n/).find((p) => p.trim().startsWith('MinusPod '));
  if (!para) throw new Error('Pitch paragraph starting with "MinusPod" not found');
  return stripMarkdown(stripTags(para).replace(/\s*\n\s*/g, ' ').trim());
}

// README sections the home page shows, and the video each one embeds
export const HOME_SECTIONS = { Features: null, 'How it works': 'how-it-works', 'Quick start': 'getting-started' };
const README = { repo: 'main', base: '', pages: BENCHMARK_PAGES };

// a poster that links to the watch page, not a player: the home page is not a watch page
const posterLink = ({ name, title }) => `[![Play video: ${title}](${LANDING_SITE}/videos/${name}-landscape.jpg)](${LANDING_SITE}/watch/${name}/)`;

// the docs' former host, which now answers every path with a redirect to DOCS_SITE
const OLD_DOCS_HOST = /^https:\/\/docs\.minuspod\.app(?=\/|$)/;

// repo links become docs or GitHub links; the docs rewriter answers with paths on the docs host.
// An anchor to a README section the home page leaves out goes to the README on GitHub.
const readmeLinks = (line, anchors) =>
  line.replace(LINK_RE, (m, bang, label, href, title = '') => {
    if (href.startsWith('#') && !anchors.has(href.slice(1))) return `${bang}[${label}](${REPO_URL}${href}${title})`;
    const target = rewriteLink(href.replace(OLD_DOCS_HOST, DOCS_SITE), 'README.md', README);
    return target === null ? label : `${bang}[${label}](${target.startsWith('/') ? DOCS_SITE + target : target}${title})`;
  });

// the README cannot name a version; the site knows the DMG
const MAC_DOWNLOAD_STEP = /^1\. Download `MinusPod-<version>-arm64\.dmg`/;

export function homeMarkdown(readme, rows, macDownloadUrl = null) {
  const lines = readme.split('\n');
  const fenced = fenceMask(lines);
  const sections = sectionOf(lines, fenced);
  const anchors = new Set();
  const shown = lines.map((line, i) => {
    if (!Object.hasOwn(HOME_SECTIONS, sections[i])) return null;
    if (fenced[i]) return line;
    // a bold line of its own names a feature group
    const text = line.replace(/^\*\*(.+)\*\*$/, '### $1');
    const h = HEADING.exec(text);
    if (h) anchors.add(headingSlug(h[1]));
    return text;
  });
  const out = [];
  shown.forEach((line, i) => {
    const section = sections[i];
    if (line === null) return;
    if (fenced[i]) return out.push(line);
    if (VIDEO_LINE.test(line.trim())) {
      const row = rows.find((r) => r.name === HOME_SECTIONS[section]);
      if (!row) throw new Error(`prepare-landing: no video for the README section "${section}"`);
      return out.push(posterLink(row));
    }
    if (macDownloadUrl && MAC_DOWNLOAD_STEP.test(line)) return out.push(`1. Download [${macDownloadUrl.split('/').pop()}](${macDownloadUrl}).`);
    out.push(readmeLinks(line, anchors));
  });
  const missing = Object.keys(HOME_SECTIONS).filter((s) => !sections.includes(s));
  if (missing.length) throw new Error(`prepare-landing: README sections not found: ${missing.join(', ')}`);
  return out.join('\n').trim() + '\n';
}

const BRAND = ['logo.svg', 'logo-dark.svg', 'favicon.svg', 'apple-touch-icon.png'];

export const posterStale = (mp4, jpg) => !existsSync(jpg) || statSync(jpg).mtimeMs <= statSync(mp4).mtimeMs;

// the player derives the portrait file from the landscape link, so every table row needs both cuts
export const missingCuts = (rows, files) =>
  rows.flatMap((r) => [`minuspod-${r.name}.mp4`, `minuspod-${r.name}-landscape.mp4`]).filter((f) => !files.includes(f));

// when the landscape cut last changed; a cut not committed yet in a local checkout is dated by its file
export function videoDate(main, name, exec = execFileSync) {
  const file = `docs/videos/minuspod-${name}-landscape.mp4`;
  return git(exec, main, 'log', '-1', '--format=%cI', '--', file) || statSync(resolve(main, file)).mtime.toISOString();
}

function poster(mp4, jpg) {
  if (!posterStale(mp4, jpg)) return false;
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1', '-i', mp4, '-frames:v', '1', '-q:v', '3', jpg], { stdio: 'pipe' });
  return true;
}

if (isMain(import.meta.url)) {
  const root = repoRoot;
  const main = mainDir();
  const out = (p) => resetDir(resolve(root, 'landing', p));
  // Posters are cached outside the emptied output dir so a rerun skips ffmpeg.
  const posterCache = resolve(root, 'node_modules/.cache/minuspod-posters');
  mkdirSync(posterCache, { recursive: true });
  const videosOut = out('public/videos');
  const shotsOut = out('public/screenshots');
  const brandOut = out('public/brand');
  const genOut = out('src/generated');

  const videosSrc = `${main}/docs/videos`;
  const mp4s = readdirSync(videosSrc).filter((f) => f.endsWith('.mp4'));
  let rendered = 0;
  for (const f of mp4s) {
    copyFileSync(`${videosSrc}/${f}`, `${videosOut}/${f}`);
    const m = /^minuspod-(.+?)(-landscape)?\.mp4$/.exec(f);
    if (!m) continue;
    const jpg = `${m[1]}-${m[2] ? 'landscape' : 'portrait'}.jpg`;
    if (poster(`${videosSrc}/${f}`, `${posterCache}/${jpg}`)) rendered++;
    copyFileSync(`${posterCache}/${jpg}`, `${videosOut}/${jpg}`);
  }

  const shots = landingShots(readdirSync(`${main}/docs/screenshots`));
  for (const f of shots) copyFileSync(`${main}/docs/screenshots/${f}`, `${shotsOut}/${f}`);
  const groups = groupScreenshots(shots).map((g) => ({
    label: g.label,
    files: g.files.map((f) => ({ ...f, ...pngSize(`${shotsOut}/${f.file}`) })),
  }));
  for (const f of BRAND) copyFileSync(`${main}/frontend/public/${f}`, `${brandOut}/${f}`);
  // at the root, where clients that ignore the icon link look for it
  await writeIco(`${main}/frontend/public/favicon.svg`, resolve(root, 'landing/public/favicon.ico'));

  const rows = parseVideoTable(readFileSync(`${videosSrc}/README.md`, 'utf8'));
  const missing = missingCuts(rows, mp4s);
  if (missing.length) throw new Error(`prepare-landing: missing video cuts: ${missing.join(', ')}`);
  rows.sort((a, b) => rank(VIDEO_ORDER, a.name) - rank(VIDEO_ORDER, b.name));
  // also rejects a shallow clone, which would date every video by its only commit
  const commitDates = lastCommitDates(main, ['README.md', 'docs/videos', 'docs/screenshots']);
  for (const r of rows) r.uploadDate = videoDate(main, r.name);
  // what the watch page and its gallery card show to readers and search engines
  const titles = loadSiteTitles(main).videos;
  for (const r of rows) {
    r.pageTitle = titles[r.name]?.title ?? r.title;
    r.summary = titles[r.name]?.description ?? r.description;
  }
  const lastmod = {
    index: commitDates.get('README.md'),
    gallery: [...commitDates].filter(([f]) => f.startsWith('docs/')).map(([, day]) => day).sort().at(-1),
    ...Object.fromEntries(rows.map((r) => [`watch/${r.name}`, r.uploadDate])),
  };
  writeFileSync(`${genOut}/lastmod.json`, JSON.stringify(lastmod, null, 2) + '\n');
  writeFileSync(`${genOut}/videos.json`, JSON.stringify(rows, null, 2) + '\n');
  writeFileSync(`${genOut}/screenshots.json`, JSON.stringify(groups, null, 2) + '\n');
  const readme = readFileSync(`${main}/README.md`, 'utf8');
  const pitch = extractPitch(readme);
  const statsFile = resolve(repoRoot, 'shared/generated/repo-stats.json');
  const macDownloadUrl = existsSync(statsFile) ? JSON.parse(readFileSync(statsFile, 'utf8')).release?.macDownloadUrl : null;
  writeFileSync(`${genOut}/home.md`, homeMarkdown(readme, rows, macDownloadUrl));
  writeFileSync(`${genOut}/pitch.json`, JSON.stringify({ pitch }, null, 2) + '\n');
  console.log(`prepare-landing: ${mp4s.length} videos (${rendered} posters rendered), ${shots.length} screenshots in ${groups.length} groups, ${BRAND.length} brand files, ${rows.length} table rows`);
}
