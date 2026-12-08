import { posix } from 'node:path';
import { LINK_RE, fenceMask, linkText, sectionOf } from './md.mjs';

const cells = (line) => line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());

function tableRows(lines) {
  const start = lines.findIndex((l) => l.trim().startsWith('|'));
  if (start === -1) return [];
  const rows = [];
  for (let i = start + 2; i < lines.length && lines[i].trim().startsWith('|'); i++) rows.push(cells(lines[i]));
  return rows;
}

// rows of the first table under a level-two heading
function sectionRows(readme, heading) {
  const lines = readme.split('\n');
  const at = sectionOf(lines, fenceMask(lines)).indexOf(heading);
  return at === -1 ? [] : tableRows(lines.slice(at + 1));
}

// pageTitle and summary are what a watch page and its gallery card show to readers and search
// engines; a video without a row in that table falls back to its name and description
export function parseVideoTable(readme) {
  const pages = new Map(sectionRows(readme, 'Titles on minuspod.app').map(([title, pageTitle, summary]) => [title, { pageTitle: linkText(pageTitle ?? ''), summary: linkText(summary ?? '') }]));
  return tableRows(readme.split('\n')).flatMap((row) => {
    const m = /\(minuspod-(.+)-landscape\.mp4\)/.exec(row[2] ?? '');
    if (!m) return [];
    const title = row[0];
    const description = linkText(row[4] ?? '').replace(/(?<=\.)\s+[^.]*\/\.$/, '');
    const page = pages.get(title);
    return [{ name: m[1], title, seconds: parseInt(row[3], 10), description, pageTitle: page?.pageTitle || title, summary: page?.summary || description }];
  });
}

export function parseEmbedTable(readme) {
  return sectionRows(readme, 'Embedding in the docs').map((row) => {
    const targets = [];
    for (const m of row[1].matchAll(LINK_RE)) {
      const [path, fragment] = m[3].split('#');
      const file = posix.normalize(posix.join('videos', path));
      if (file.startsWith('..')) continue;
      targets.push({ file, fragment: fragment || null });
    }
    return { title: row[0], targets };
  });
}

export function videoIndex(readme) {
  const embeds = parseEmbedTable(readme);
  return parseVideoTable(readme).map(({ name, title }) => ({
    name,
    title,
    targets: embeds.find((e) => e.title === title)?.targets ?? [],
  }));
}
