import { test, expect } from 'vitest';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { EXCLUDED_SHOTS, GALLERY_ORDER, VIDEO_ORDER, extractPitch, groupScreenshots, homeMarkdown, landingShots, missingCuts, pngSize, posterStale, videoDate } from './prepare-landing.mjs';
import { parseVideoTable } from './lib/videos.mjs';
import { mainDir } from './lib/main-dir.mjs';

const readme = readFileSync(`${mainDir()}/docs/videos/README.md`, 'utf8');

const row = (title, name, secs, desc) => `| ${title} | [a](minuspod-${name}.mp4) | [b](minuspod-${name}-landscape.mp4) | ${secs} s | ${desc} |`;
const header = '| Video | Portrait | Landscape | Length | What it shows |\n|---|---|---|---|---|\n';

test('parses table rows into names, titles, seconds and plain descriptions', () => {
  const rows = parseVideoTable(`${header}${row('UI tour', 'demo', 108, 'Dashboard and [more](../web-interface.md).')}\n${row('How it works', 'how-it-works', 107, 'One episode.')}\n`);
  expect(rows).toEqual([
    { name: 'demo', title: 'UI tour', seconds: 108, description: 'Dashboard and more.' },
    { name: 'how-it-works', title: 'How it works', seconds: 107, description: 'One episode.' },
  ]);
});

test('trims a trailing source-path sentence from a description', () => {
  const rows = parseVideoTable(`${header}${row('Modes', 'modes', 73, 'Five modes. Animated, source in [modes/](modes/).')}\n`);
  expect(rows[0].description).toBe('Five modes.');
});

test('the upstream video table is well formed', () => {
  const rows = parseVideoTable(readme);
  expect(rows.length).toBeGreaterThan(0);
  for (const r of rows) {
    expect(r.name).toBeTruthy();
    expect(r.title).toBeTruthy();
    expect(r.description).toBeTruthy();
    expect(Number.isInteger(r.seconds) && r.seconds > 0).toBe(true);
    expect(existsSync(`${mainDir()}/docs/videos/minuspod-${r.name}-landscape.mp4`)).toBe(true);
    expect(r.description.endsWith('/.')).toBe(false);
  }
});

test('extracts the pitch paragraph and strips markup', () => {
  const pitch = extractPitch('# T\n\nbadge\n\nMinusPod is a **self-hosted** server\nfor [podcasts](x.md) <br>.\n\nNext.\n');
  expect(pitch).toBe('MinusPod is a self-hosted server for podcasts .');
});

test('the upstream pitch is a plain non-empty paragraph', () => {
  const pitch = extractPitch(readFileSync(`${mainDir()}/README.md`, 'utf8'));
  expect(pitch.length).toBeGreaterThan(0);
  expect(pitch).not.toMatch(/\[[^\]]*\]\([^)]*\)/);
  expect(pitch).not.toContain('<');
});

test('pairs desktop and mobile screenshots, labels them and puts whole-app views first', () => {
  const groups = groupScreenshots(['zz-new.png', 'ad-editor-desktop.png', 'ad-editor-mobile.png', 'dashboard-desktop-nord.png', 'dashboard-mobile-nord.png', 'dashboard-themes.png', 'podcasting-2.0-validator.png']);
  expect(groups).toEqual([
    { label: 'Dashboard themes', files: [{ file: 'dashboard-themes.png', kind: 'single' }] },
    { label: 'Ad editor', files: [{ file: 'ad-editor-desktop.png', kind: 'desktop' }, { file: 'ad-editor-mobile.png', kind: 'mobile' }] },
    { label: 'Dashboard (Nord theme)', files: [{ file: 'dashboard-desktop-nord.png', kind: 'desktop' }, { file: 'dashboard-mobile-nord.png', kind: 'mobile' }] },
    { label: 'Podcasting 2.0 validator', files: [{ file: 'podcasting-2.0-validator.png', kind: 'single' }] },
    { label: 'Zz new', files: [{ file: 'zz-new.png', kind: 'single' }] },
  ]);
});

test('landingShots keeps app PNGs and drops excluded captures', () => {
  expect(landingShots(['ad-editor-desktop.png', 'dashboard-desktop-nord.png', 'dashboard-mobile-nord.png', 'podcasting-2.0-validator.png', 'notes.txt'])).toEqual(['ad-editor-desktop.png']);
});

// Unlisted upstream items still render after the listed ones, so a new video or screenshot never breaks the build.
test('the order lists and exclusions name only upstream screenshots and video table rows', () => {
  const files = readdirSync(`${mainDir()}/docs/screenshots`);
  for (const f of EXCLUDED_SHOTS) expect(files).toContain(f);
  const keys = groupScreenshots(landingShots(files)).map((g) => g.files[0].file.replace(/-(desktop|mobile)(?=-|\.png$)/, '').replace(/\.png$/, ''));
  expect([...GALLERY_ORDER].filter((k) => !keys.includes(k))).toEqual([]);
  const names = parseVideoTable(readFileSync(`${mainDir()}/docs/videos/README.md`, 'utf8')).map((r) => r.name);
  expect([...VIDEO_ORDER].filter((n) => !names.includes(n))).toEqual([]);
});

test('pngSize reads the header and rejects a file without the PNG signature', () => {
  const dir = mkdtempSync(join(tmpdir(), 'png-'));
  const png = Buffer.alloc(24);
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).copy(png);
  png.writeUInt32BE(640, 16);
  png.writeUInt32BE(480, 20);
  writeFileSync(join(dir, 'a.png'), png);
  writeFileSync(join(dir, 'b.png'), Buffer.alloc(24));
  expect(pngSize(join(dir, 'a.png'))).toEqual({ w: 640, h: 480 });
  expect(() => pngSize(join(dir, 'b.png'))).toThrow(/b\.png.*PNG/);
});

test('posterStale is false only for a poster newer than its source', () => {
  const dir = mkdtempSync(join(tmpdir(), 'poster-'));
  const mp4 = join(dir, 'a.mp4');
  const jpg = join(dir, 'a.jpg');
  writeFileSync(mp4, '');
  expect(posterStale(mp4, jpg)).toBe(true);
  writeFileSync(jpg, '');
  utimesSync(mp4, 1000, 1000);
  utimesSync(jpg, 2000, 2000);
  expect(posterStale(mp4, jpg)).toBe(false);
  utimesSync(mp4, 3000, 3000);
  expect(posterStale(mp4, jpg)).toBe(true);
});

test('missingCuts names the portrait or landscape file a table row lacks', () => {
  const rows = [{ name: 'a' }, { name: 'b' }];
  expect(missingCuts(rows, ['minuspod-a.mp4', 'minuspod-a-landscape.mp4', 'minuspod-b-landscape.mp4'])).toEqual(['minuspod-b.mp4']);
  expect(missingCuts(rows, ['minuspod-a.mp4', 'minuspod-a-landscape.mp4', 'minuspod-b.mp4', 'minuspod-b-landscape.mp4'])).toEqual([]);
});

test('videoDate asks git for the last commit of the landscape cut', () => {
  const calls = [];
  const exec = (cmd, args) => {
    calls.push([cmd, ...args]);
    return '2026-11-06T17:18:56-05:00\n';
  };
  expect(videoDate('/main', 'demo', exec)).toBe('2026-11-06T17:18:56-05:00');
  expect(calls).toEqual([['git', '-C', '/main', 'log', '-1', '--format=%cI', '--', 'docs/videos/minuspod-demo-landscape.mp4']]);
});

test('a video without a commit is dated by its file', () => {
  const main = mkdtempSync(join(tmpdir(), 'video-date-'));
  const mp4 = join(main, 'docs/videos/minuspod-demo-landscape.mp4');
  mkdirSync(join(main, 'docs/videos'), { recursive: true });
  writeFileSync(mp4, '');
  utimesSync(mp4, new Date('2026-11-01T00:00:00Z'), new Date('2026-11-01T00:00:00Z'));
  expect(videoDate(main, 'demo', () => '\n')).toBe('2026-11-01T00:00:00.000Z');
});

const README = ['intro', '', 'https://github.com/user-attachments/assets/aaa', '', '## Features', '', '**Ad detection**', '- Cuts ads. [How it works](docs/how-it-works.md#detect), [patterns](patterns/README.md), [Workflows](https://docs.minuspod.app/workflows/#modes)', '', '## How it works', '', 'One episode:', '', 'https://github.com/user-attachments/assets/bbb', '', '## Quick start', '', '| You have | Start here |', '|---|---|', '| A Mac | [Mac app](#mac-app) |', '', '- Docker, or the [old Mac link](#run-it-on-a-mac). See [Quick start](#quick-start) and [detection](#ad-detection).', '', '### Docker', '', '```bash', '**not a heading**', '```', '', '### Mac app', '', 'Open the app.', '', '## License', '', 'MIT'].join('\n');

test('homeMarkdown keeps the listed README sections with site links and poster links', () => {
  const md = homeMarkdown(README, [{ name: 'how-it-works', title: 'How it works' }]);
  expect(md.startsWith('## Features\n\n### Ad detection\n')).toBe(true);
  expect(md).toContain('[How it works](https://minuspod.app/docs/how-it-works/#detect), [patterns](https://github.com/ttlequals0/MinusPod/blob/main/patterns/README.md)');
  expect(md).toContain('[Workflows](https://minuspod.app/docs/workflows/#modes)');
  expect(md).toContain('[![Play video: How it works](https://minuspod.app/videos/how-it-works-landscape.jpg)](https://minuspod.app/watch/how-it-works/)');
  expect(md).toContain('```bash\n**not a heading**\n```');
  expect(md).toContain('[old Mac link](https://github.com/ttlequals0/MinusPod#run-it-on-a-mac). See [Quick start](#quick-start) and [detection](#ad-detection).');
  expect(md).toContain('| A Mac | [Mac app](#mac-app) |');
  expect(md).toContain('### Mac app\n\nOpen the app.');
  expect(md).not.toMatch(/intro|License|MIT|user-attachments/);
});

test('homeMarkdown links Mac app step 1 to the DMG when the release has one', () => {
  const step = '1. Download `MinusPod-<version>-arm64.dmg` from the newest release on the [Releases page](https://github.com/ttlequals0/MinusPod/releases) that has one.';
  const readme = README.replace('Open the app.', step);
  const rows = [{ name: 'how-it-works', title: 'How it works' }];
  const url = 'https://github.com/ttlequals0/MinusPod/releases/download/v2.105.8/MinusPod-2.105.8-arm64.dmg';
  expect(homeMarkdown(readme, rows, url)).toContain(`1. Download [MinusPod-2.105.8-arm64.dmg](${url}).`);
  expect(homeMarkdown(readme, rows)).toContain(step);
});

test('homeMarkdown fails on a missing section or an unmapped video', () => {
  expect(() => homeMarkdown(README.replace('## Quick start', '## Start'), [{ name: 'how-it-works', title: 't' }])).toThrow(/sections not found: Quick start/);
  expect(() => homeMarkdown(README, [])).toThrow(/no video for the README section "How it works"/);
});
