import { expect, test } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { mainDir } from './main-dir.mjs';
import { loadSiteTitles, titleProblems, titleTag } from './site-titles.mjs';
import { parseVideoTable } from './videos.mjs';

test('titleTag appends the site name unless the title carries it', () => {
  expect(titleTag('Installation', 'MinusPod')).toBe('Installation | MinusPod');
  expect(titleTag('How MinusPod works', 'MinusPod')).toBe('How MinusPod works');
});

test('titleProblems reports unknown pages and text a search engine would cut', () => {
  const entries = {
    ok: { title: 'A fine title', description: 'A fine description.' },
    gone: { title: 'A fine title', description: 'A fine description.' },
    long: { title: 'x'.repeat(60), description: 'y'.repeat(161) },
    empty: {},
  };
  expect(titleProblems(entries, ['ok', 'long', 'empty'], 'MinusPod')).toEqual([
    'gone: no such page',
    'long: title missing or over 70 characters with the site name',
    'long: description missing or over 160 characters',
    'empty: title missing or over 70 characters with the site name',
    'empty: description missing or over 160 characters',
  ]);
});

test('a checkout without the titles file yields no entries', () => {
  expect(loadSiteTitles('/nonexistent-main')).toEqual({ docs: {}, videos: {} });
});

test('the upstream titles name real pages and fit a search result', () => {
  const main = mainDir();
  const { docs, videos } = loadSiteTitles(main);
  const pages = readdirSync(`${main}/docs`).filter((f) => f.endsWith('.md')).map((f) => (/^readme\.md$/i.test(f) ? 'index' : f.slice(0, -3).toLowerCase()));
  expect(titleProblems(docs, pages, 'MinusPod')).toEqual([]);
  const names = parseVideoTable(readFileSync(`${main}/docs/videos/README.md`, 'utf8')).map((r) => r.name);
  expect(titleProblems(videos, names, 'MinusPod')).toEqual([]);
  // once the file exists every video needs an entry, or its card keeps the bare name
  if (existsSync(`${main}/docs/site-titles.yaml`)) expect(names.filter((n) => !videos[n])).toEqual([]);
});
