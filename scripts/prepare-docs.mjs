import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { isMain, resetDir } from './lib/cli.mjs';
import { developerDir, jevDir, mainDir, repoRoot } from './lib/main-dir.mjs';
import { lastCommitDates } from './lib/git.mjs';
import { ATTR_RE, HEADING, LINK_RE, NON_PROSE, fenceMask, firstH1, firstParagraph, headingSlug, isExternalHref, isNavLine, mapSrcset, describeText } from './lib/md.mjs';
import { videoIndex } from './lib/videos.mjs';
import { writeIco } from './lib/ico.mjs';
import { TITLE_MAX, loadSiteTitles } from './lib/site-titles.mjs';
import { apiPages } from './lib/openapi-md.mjs';
import { ARCHIVE_DIR, ARCHIVE_SLUG, BENCHMARK_PAGES, RESULTS_SLUG } from '../shared/benchmark-pages.mjs';
import { DEVELOPER_REPOS, DEVELOPER_SLUG, MAIN_DEVELOPER, developerFrontmatter, developerPages } from '../shared/developer-pages.mjs';
import { parse as parseYaml } from 'yaml';
import { REPO_ONLY, REPO_URL } from '../shared/repo.mjs';
import { DOCS_BASE, LANDING_SITE, titleTag } from '../shared/social.mjs';

const GH_JEV = 'https://github.com/ttlequals0/MinusPodJev';
const STATIC_DIRS = ['images', 'screenshots', 'schemas', 'examples'];
// links to repo-only material go to GitHub, or to the gallery for the videos
const repoOnly = (rel) => REPO_ONLY.some((p) => rel === p || rel.startsWith(`${p}/`));
const VIDEOS_README = 'videos/README.md';
export const VIDEO_LINE = /^https:\/\/github\.com\/user-attachments\/assets\/([\w-]+)$/;
const THEMED_PICTURE = /<picture>\s*<source\b([^>]*)>\s*<img\b([^>]*?)\s*\/?>\s*<\/picture>/g;

// Lowercased page path without .md; a trailing README names its directory. Developer pages move
// under their section.
export const pageKey = (rel) => {
  const key = rel.slice(0, -3).toLowerCase().replace(/(^|\/)readme$/, '');
  return key in MAIN_DEVELOPER ? `${DEVELOPER_SLUG}/${key}` : key;
};

// Where a page comes from: the repo, the directory its relative path is under, the page table
// for cross-links, and its slug when it does not follow from the path. Docs pages are the default.
const REPOS = {
  main: { gh: REPO_URL, assetRoot: 'benchmarks/', publicRoot: '/benchmarks/' },
  jev: { gh: GH_JEV, assetRoot: 'benchmark/', publicRoot: '/benchmarks/jev/' },
  ...Object.fromEntries(
    Object.entries(DEVELOPER_REPOS).map(([key, { name }]) => [
      key,
      { gh: `https://github.com/ttlequals0/${name}`, assetRoot: '', publicRoot: `/${DEVELOPER_SLUG}/${key}/` },
    ]),
  ),
};
const DOCS = { repo: 'main', base: 'docs', pages: BENCHMARK_PAGES };
const IMAGE = /\.(svg|png|jpe?g|webp|gif)$/i;

// Dated report directories under results/archive, newest first.
export const archiveDates = (dir) =>
  existsSync(dir)
    ? readdirSync(dir, { withFileTypes: true })
        .filter((e) => e.isDirectory() && existsSync(join(dir, e.name, 'report.md')))
        .map((e) => e.name)
        .sort()
        .reverse()
    : [];

export const archivePages = (dates) =>
  Object.fromEntries(
    dates.map((date, i) => [
      `${ARCHIVE_DIR}/${date}/report.md`,
      {
        slug: `${ARCHIVE_SLUG}/${date}`,
        title: `LLM benchmark results, ${date}`,
        description: `The LLM benchmark run of ${date}: accuracy, cost, latency and JSON compliance per model.`,
        long: true,
        sidebar: { label: date, order: i + 1 },
        noindex: true,
      },
    ]),
  );

// The archive group needs an index page; the dated reports are generated upstream without one.
export const archiveIndex = (dates) => ({
  frontmatter: {
    title: 'Past LLM benchmark runs',
    description: 'Earlier runs of the LLM benchmark, newest first.',
    slug: ARCHIVE_SLUG,
    sidebar: { label: 'Overview', order: 0 },
    noindex: true,
  },
  body: `The current run is on the [results page](${DOCS_BASE}/${RESULTS_SLUG}/).\n\n${dates.map((d) => `- [${d}](${DOCS_BASE}/${ARCHIVE_SLUG}/${d}/)`).join('\n')}\n`,
});

export function rewriteLink(href, fromRel, source = DOCS) {
  if (isExternalHref(href)) return href;
  // a same-page link whose heading is missing (old generated reports) becomes plain text
  if (href.startsWith('#')) return source.anchors && !source.anchors.has(href.slice(1)) ? null : href;
  const hash = href.indexOf('#');
  const path = hash === -1 ? href : href.slice(0, hash);
  const fragment = hash === -1 ? '' : href.slice(hash);
  if (!path) return href;
  const repoPath = posix.normalize(posix.join(source.base, posix.dirname(fromRel), path));
  // a link that climbs out of the repo (copied from another repo's layout) becomes plain text
  if (repoPath.startsWith('../')) {
    console.warn(`prepare-docs: ${fromRel}: link ${href} leaves the repo`);
    return null;
  }
  const { gh, assetRoot, publicRoot } = REPOS[source.repo];

  const page = source.pages[source.repo][repoPath.endsWith('/') ? `${repoPath}README.md` : repoPath];
  if (page) return `/${page.slug}/${fragment}`;
  // benchmark pages collect the images they show (repo path -> public path) for copying
  if (source.assets && IMAGE.test(repoPath) && repoPath.startsWith(assetRoot)) {
    const publicPath = `${publicRoot}${repoPath.slice(assetRoot.length)}`;
    source.assets.set(repoPath, publicPath);
    return `${publicPath}${fragment}`;
  }
  if (source.repo !== 'main') return `${gh}/${repoPath.endsWith('/') ? 'tree' : 'blob'}/main/${repoPath}${fragment}`;

  if (repoPath.startsWith('docs/')) {
    const rel = repoPath.slice('docs/'.length);
    if (rel === VIDEOS_README || rel === 'videos/') return `${LANDING_SITE}/gallery/`;
    if (rel.endsWith('.md') && !repoOnly(rel)) {
      const key = pageKey(rel);
      return `/${key ? `${key}/` : ''}${fragment}`;
    }
    if (STATIC_DIRS.includes(rel.split('/')[0])) return `/${rel}${fragment}`;
    if (/^videos\/[^/]+\.mp4$/.test(rel)) return `${LANDING_SITE}/${rel}`;
  } else if (repoPath === 'README.md') {
    return `${REPO_URL}#readme`;
  } else if (repoPath === 'openapi.yaml') {
    // the spec is rendered as the API reference; a schema pointer lands on its heading
    const schema = /^#\/components\/schemas\/([^/]+)$/.exec(fragment);
    return schema ? `/api/schemas/#${headingSlug(schema[1])}` : '/api/';
  }
  return `${REPO_URL}/${repoPath.endsWith('/') ? 'tree' : 'blob'}/main/${repoPath}${fragment}`;
}

function pickVideo(videos, fromRel, headingSlugNow) {
  const hits = videos
    .map((v) => ({ v, targets: v.targets.filter((t) => t.file === fromRel) }))
    .filter((h) => h.targets.length);
  if (hits.length <= 1) return hits[0]?.v;
  const bySection = hits.find((h) => h.targets.some((t) => t.fragment === headingSlugNow));
  return (bySection ?? hits.find((h) => h.targets.some((t) => t.fragment === null)))?.v;
}

const attr = (t) => t.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// a poster link, not a <video>: Google reports an embedded player on a page that is not a watch page.
// The docs script swaps in the player on click; without it the link opens the watch page.
const videoElement = ({ name, title }) =>
  `<a href="${LANDING_SITE}/watch/${name}/" data-video="${LANDING_SITE}/videos/minuspod-${name}-landscape.mp4" data-title="${attr(title)}"><img src="${LANDING_SITE}/videos/${name}-landscape.jpg" alt="Play video: ${attr(title)}" width="1920" height="1080" loading="lazy"></a>`;

// rewriteLink answers with paths from the docs root; the pages are served under DOCS_BASE
const mounted = (target) => (target?.startsWith('/') ? DOCS_BASE + target : target);

const rewriteLinks = (text, fromRel, source) =>
  text.replace(LINK_RE, (m, bang, label, href, title = '') => {
    const target = mounted(rewriteLink(href, fromRel, source));
    const inner = rewriteLinks(label, fromRel, source);
    return target === null ? inner : `${bang}[${inner}](${target}${title})`;
  });

const rewriteAttrs = (text, fromRel, source) =>
  text.replace(ATTR_RE, (m, attr, val) => {
    const link = (u) => mounted(rewriteLink(u, fromRel, source)) ?? u;
    const next = attr === 'srcset' ? mapSrcset(val, link) : link(val);
    return `${attr}="${next}"`;
  });

// Starlight's theme picker sets data-theme, which a prefers-color-scheme source ignores.
const splitThemedPictures = (text) =>
  text.replace(THEMED_PICTURE, (m, source, img) => {
    const dark = /\bsrcset="([^"]+)"/.exec(source);
    if (!/media="\(prefers-color-scheme:\s*dark\)"/.test(source) || !dark) return m;
    const alt = /\balt="[^"]*"/.exec(img)?.[0] ?? 'alt=""';
    const light = /\bclass="/.test(img) ? img.replace(/\bclass="/, 'class="dark:sl-hidden ') : `${img} class="dark:sl-hidden"`;
    return `<img${light}>\n<img ${alt} src="${dark[1]}" class="light:sl-hidden">`;
  });

const rewriteRun = (text, fromRel, source) => rewriteAttrs(rewriteLinks(splitThemedPictures(text), fromRel, source), fromRel, source);

export function transformMarkdown(src, fromRel, videos = [], source = DOCS) {
  const lines = src.split('\n');
  const fenced = fenceMask(lines);
  const h1 = firstH1(lines, fenced);
  const drop = new Set();
  if (h1) drop.add(h1.index);

  const navs = lines.flatMap((l, i) => (!fenced[i] && isNavLine(l) ? [i] : []));
  const adjacentRule = (i, step) => {
    let j = i + step;
    while (j >= 0 && j < lines.length && lines[j].trim() === '') j += step;
    return j >= 0 && j < lines.length && !fenced[j] && lines[j].trim() === '---' ? [j] : [];
  };
  for (const i of navs) {
    drop.add(i);
    for (const j of [...adjacentRule(i, 1), ...adjacentRule(i, -1)]) drop.add(j);
  }

  const isSamePageToc = (l) => {
    if (!/^\s*[-*]\s/.test(l)) return false;
    const targets = [...l.matchAll(/\]\(([^)]*)\)/g)].map((m) => m[1]);
    return targets.length > 0 && targets.every((t) => t.startsWith('#'));
  };
  const isBareLinkItem = (l) => /^\s*[-*]\s+\[[^\]]+\]\([^)]+\)\s*$/.test(l);
  const isTocItem = (l) => isSamePageToc(l) || isBareLinkItem(l);
  lines.forEach((l, i) => {
    if (fenced[i] || !/^##\s+(Contents|Table of Contents)\s*$/.test(l) || drop.has(i)) return;
    let end = i + 1;
    while (end < lines.length && !(!fenced[end] && /^#{1,6}\s/.test(lines[end])) && (!lines[end].trim() || (!fenced[end] && isTocItem(lines[end])))) end++;
    if (lines.slice(i + 1, end).some((line, k) => !fenced[i + 1 + k] && isSamePageToc(line))) {
      for (let j = i; j < end; j++) drop.add(j);
    }
  });

  const kept = lines.flatMap((text, i) => (drop.has(i) ? [] : [{ text, fenced: fenced[i] }]));

  // the paragraph above a video describes the video; the poster link already names it
  const caption = new Set();
  kept.forEach((l, i) => {
    if (l.fenced || !VIDEO_LINE.test(l.text.trim())) return;
    let j = i - 1;
    while (j >= 0 && !kept[j].text.trim()) j--;
    const block = [];
    for (; j >= 0 && kept[j].text.trim() && !kept[j].fenced; j--) block.push(j);
    if (!block.some((k) => NON_PROSE.test(kept[k].text.trim()))) block.forEach((k) => caption.add(k));
  });
  const body = kept.filter((l, i) => !caption.has(i));
  const description = describeText(firstParagraph(body.map((l) => l.text), body.map((l) => l.fenced)));
  const frontmatter = { title: h1?.text ?? '', description };
  const slug = source.slug ?? pageKey(fromRel);
  if (slug) frontmatter.slug = slug;

  let heading = '';
  const slugs = new Set();
  const out = body.map(({ text: line, fenced: isFenced }) => {
    if (isFenced) return line;
    const h = HEADING.exec(line);
    if (h) {
      heading = headingSlug(h[1]);
      slugs.add(heading);
    }
    const vid = VIDEO_LINE.exec(line.trim());
    if (vid) {
      const video = pickVideo(videos, fromRel, heading);
      if (video) return videoElement(video);
      throw new Error(`prepare-docs: ${fromRel}: no row in docs/videos/README.md for video asset ${vid[1]}`);
    }
    return line;
  });

  // Links can wrap across lines, so rewrite whole non-fenced runs. Benchmark pages (not under
  // docs/) lose same-page links to headings they lack; docs pages keep them for check-dist to report.
  if (source.base === '') source = { ...source, anchors: slugs };
  const rewritten = [];
  for (let i = 0; i < out.length; ) {
    let j = i;
    while (j < out.length && body[j].fenced === body[i].fenced) j++;
    const run = out.slice(i, j).join('\n');
    rewritten.push(body[i].fenced ? run : rewriteRun(run, fromRel, source));
    i = j;
  }

  for (const v of videos) {
    for (const t of v.targets) {
      if (t.file === fromRel && t.fragment !== null && !slugs.has(t.fragment)) {
        throw new Error(`Video target ${t.file}#${t.fragment} has no matching heading`);
      }
    }
  }

  return { frontmatter, body: rewritten.join('\n') };
}

// Search engines cut a <title> past 70 characters. Starlight appends the site name to the page
// title, so a long H1 keeps its first clause as the tab title; the H1 and the
// sidebar still show the whole heading. A clause that is itself too long, or a single word, leaves
// the title alone.
export function shortTitle(title) {
  if (titleTag(title).length <= TITLE_MAX) return null;
  const clause = title.replace(/^\w+:\s+/, '').split(/: |, | \+ | \(/)[0];
  const short = titleTag(clause.charAt(0).toUpperCase() + clause.slice(1));
  return short.length <= TITLE_MAX && clause.includes(' ') ? short : null;
}

export const renderPage = ({ frontmatter, body }) => {
  const fm = [`title: ${JSON.stringify(frontmatter.title)}`, `description: ${JSON.stringify(frontmatter.description)}`];
  if (frontmatter.slug !== undefined) fm.push(`slug: ${frontmatter.slug}`);
  if (frontmatter.lastUpdated) fm.push(`lastUpdated: ${frontmatter.lastUpdated}`);
  // a search title replaces the <title> only; the heading and the sidebar keep the page title
  const short = frontmatter.searchTitle ? titleTag(frontmatter.searchTitle) : shortTitle(frontmatter.title);
  const head = [];
  if (short) head.push('  - tag: title', `    content: ${JSON.stringify(short)}`);
  if (frontmatter.noindex) head.push('  - tag: meta', '    attrs:', '      name: robots', '      content: noindex, follow');
  if (head.length) fm.push('head:', ...head);
  if (frontmatter.sidebar) fm.push('sidebar:', ...Object.entries(frontmatter.sidebar).map(([k, v]) => `  ${k}: ${JSON.stringify(v)}`));
  // long reference pages: only the h2 per endpoint or schema in the table of contents
  if (frontmatter.tableOfContents) fm.push('tableOfContents:\n  minHeadingLevel: 2\n  maxHeadingLevel: 2');
  return `---\n${fm.join('\n')}\n---\n\n${body.replace(/^\s*\n/, '')}`;
};

export function listMarkdown(docsDir, rel = '') {
  return readdirSync(join(docsDir, rel), { withFileTypes: true }).flatMap((e) => {
    const p = rel ? `${rel}/${e.name}` : e.name;
    if (repoOnly(p)) return [];
    if (e.isDirectory()) return e.name === 'node_modules' || STATIC_DIRS.includes(p) ? [] : listMarkdown(docsDir, p);
    return e.name.endsWith('.md') ? [p] : [];
  });
}

// a written page as the landing sitemap and llms.txt list it: its route ('' is the docs index), source date and summary
export const sitemapEntry = (out, { frontmatter: { noindex, lastUpdated, title, description } }) =>
  noindex ? [] : [{ name: out.replace(/(^|\/)index\.md$|\.md$/, ''), lastmod: lastUpdated, title, description }];

const outputPath = (rel) => (/readme\.md$/i.test(rel) ? posix.join(pageKey(rel), 'index.md') : `${pageKey(rel)}.md`);

if (isMain(import.meta.url)) {
  const root = repoRoot;
  const main = mainDir();
  const docsDir = join(main, 'docs');
  const outDir = join(root, 'docs/src/content/docs');
  const videos = videoIndex(readFileSync(join(docsDir, VIDEOS_README), 'utf8'));

  resetDir(outDir);
  const listed = [];
  const write = (out, page) => {
    mkdirSync(dirname(join(outDir, out)), { recursive: true });
    writeFileSync(join(outDir, out), renderPage(page));
    listed.push(...sitemapEntry(out, page));
  };
  const dates = archiveDates(join(main, ARCHIVE_DIR));
  const pages = { main: { ...BENCHMARK_PAGES.main, ...archivePages(dates) }, jev: BENCHMARK_PAGES.jev };
  const developerDirs = Object.keys(DEVELOPER_REPOS).map((key) => [key, developerDir(key)]);
  for (const [key, dir] of developerDirs) pages[key] = developerPages(key, readdirSync(join(dir, 'docs')));
  const files = listMarkdown(docsDir);
  const titles = loadSiteTitles(main).docs;
  // shown on the page and listed as lastmod in the sitemap; the Jev clone is depth 1 and has no dates
  const commitDates = lastCommitDates(main, ['docs', ...Object.keys(pages.main)]);
  // benchmark images the docs pages show; copied once the benchmarks folder is rebuilt
  const docsAssets = new Map();
  for (const rel of files) {
    const page = transformMarkdown(readFileSync(join(docsDir, rel), 'utf8'), rel, videos, { ...DOCS, pages, assets: docsAssets });
    page.frontmatter.lastUpdated = commitDates.get(`docs/${rel}`);
    const search = titles[pageKey(rel) || 'index'];
    if (search?.title) page.frontmatter.searchTitle = search.title;
    if (search?.description) page.frontmatter.description = search.description;
    write(outputPath(rel), page);
  }

  for (const name of STATIC_DIRS) {
    const dest = join(root, 'docs/public', name);
    rmSync(dest, { recursive: true, force: true });
    if (existsSync(join(docsDir, name))) cpSync(join(docsDir, name), dest, { recursive: true });
  }

  const copyAssets = (dir, assets) => {
    for (const [asset, publicPath] of assets) {
      const dest = join(root, 'docs/public', publicPath);
      mkdirSync(dirname(dest), { recursive: true });
      cpSync(join(dir, asset), dest);
    }
  };

  // benchmark pages from both repos, with the images they reference
  rmSync(join(root, 'docs/public/benchmarks'), { recursive: true, force: true });
  let benchmarkPages = 0;
  for (const [repo, dir] of [['main', main], ['jev', jevDir()]]) {
    for (const [repoPath, cfg] of Object.entries(pages[repo])) {
      const assets = new Map();
      const page = transformMarkdown(readFileSync(join(dir, repoPath), 'utf8'), repoPath, [], { repo, base: '', slug: cfg.slug, pages, assets });
      page.frontmatter.title = cfg.title;
      if (repo === 'main') page.frontmatter.lastUpdated = commitDates.get(repoPath);
      if (cfg.description) page.frontmatter.description = cfg.description;
      if (cfg.searchTitle) page.frontmatter.searchTitle = cfg.searchTitle;
      if (cfg.long) page.frontmatter.tableOfContents = true;
      if (cfg.sidebar) page.frontmatter.sidebar = cfg.sidebar;
      if (cfg.noindex) page.frontmatter.noindex = true;
      write(`${cfg.slug}.md`, page);
      benchmarkPages++;
      copyAssets(dir, assets);
    }
  }
  copyAssets(main, docsAssets);
  write(`${ARCHIVE_SLUG}/index.md`, archiveIndex(dates));

  // the server repos of the Developer section; depth 1 clones, so no dates
  rmSync(join(root, 'docs/public', DEVELOPER_SLUG), { recursive: true, force: true });
  let developerCount = 0;
  for (const [key, dir] of developerDirs) {
    for (const [repoPath, { slug }] of Object.entries(pages[key])) {
      const assets = new Map();
      const page = transformMarkdown(readFileSync(join(dir, repoPath), 'utf8'), repoPath, [], { repo: key, base: '', slug, pages, assets });
      const isIndex = repoPath === DEVELOPER_REPOS[key].index;
      Object.assign(page.frontmatter, developerFrontmatter(key, page.frontmatter.title, repoPath));
      write(isIndex ? `${slug}/index.md` : `${slug}.md`, page);
      developerCount++;
      copyAssets(dir, assets);
    }
  }

  // the app serves its spec with the running version; the docs copy carries the release it was built from
  const version = /__version__ = "([^"]+)"/.exec(readFileSync(join(main, 'version.py'), 'utf8'))?.[1];
  if (!version) throw new Error('prepare-docs: no __version__ in version.py');
  const specText = readFileSync(join(main, 'openapi.yaml'), 'utf8').replace(/^  version: .*$/m, `  version: ${version}`);
  writeFileSync(join(root, 'docs/public/openapi.yaml'), specText);
  const spec = parseYaml(specText);
  writeFileSync(join(root, 'docs/public/openapi.json'), JSON.stringify(spec, null, 2) + '\n');
  const api = apiPages(spec, version);
  for (const page of api) write(page.path, page);

  // the landing sitemap and llms.txt list the docs pages too
  mkdirSync(join(root, 'shared/generated'), { recursive: true });
  writeFileSync(join(root, 'shared/generated/docs-pages.json'), JSON.stringify(listed, null, 2) + '\n');

  const assets = join(root, 'docs/src/assets/generated');
  mkdirSync(assets, { recursive: true });
  for (const f of ['logo.svg', 'logo-dark.svg']) cpSync(join(main, 'frontend/public', f), join(assets, f));
  for (const f of ['favicon.svg', 'apple-touch-icon.png']) cpSync(join(main, 'frontend/public', f), join(root, 'docs/public', f));
  await writeIco(join(main, 'frontend/public/favicon.svg'), join(root, 'docs/public/favicon.ico'));

  console.log(`prepare-docs: wrote ${files.length} pages, ${benchmarkPages + 1} benchmark pages, ${developerCount} developer pages and ${api.length} API reference pages`);
}
