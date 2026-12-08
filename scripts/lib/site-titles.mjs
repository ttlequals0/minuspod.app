import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { parse } from 'yaml';

export const TITLE_MAX = 70;
export const DESCRIPTION_MAX = 160;

// docs/site-titles.yaml in the main repo: { docs: { <slug>: { title, description } }, videos: { <name>: ... } }
export function loadSiteTitles(main) {
  const file = join(main, 'docs/site-titles.yaml');
  const { docs = {}, videos = {} } = existsSync(file) ? (parse(readFileSync(file, 'utf8')) ?? {}) : {};
  return { docs, videos };
}

// the <title> text: the site name is appended unless the title already carries it
export const titleTag = (title, siteName) => (title.includes(siteName) ? title : `${title} | ${siteName}`);

// entries that name no page, or whose title tag or description a search engine would cut
export function titleProblems(entries, known, siteName) {
  return Object.entries(entries).flatMap(([key, { title = '', description = '' }]) => [
    ...(known.includes(key) ? [] : [`${key}: no such page`]),
    ...(title && titleTag(title, siteName).length <= TITLE_MAX ? [] : [`${key}: title missing or over ${TITLE_MAX} characters with the site name`]),
    ...(description && description.length <= DESCRIPTION_MAX ? [] : [`${key}: description missing or over ${DESCRIPTION_MAX} characters`]),
  ]);
}
