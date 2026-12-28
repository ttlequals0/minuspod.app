import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { isMain } from './lib/cli.mjs';
import { ATTR_RE, isExternalHref, srcsetUrls } from './lib/md.mjs';
import { markdownPath } from '../shared/worker/agent.mjs';
import { DOCS_BASE } from '../shared/social.mjs';

function walk(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = join(dir, e.name);
    if (e.isDirectory()) return e.name === 'pagefind' ? [] : walk(p);
    return e.name.endsWith('.html') ? [p] : [];
  });
}

const fileCache = new Map();
function isFile(p) {
  if (!fileCache.has(p)) fileCache.set(p, existsSync(p) && statSync(p).isFile());
  return fileCache.get(p);
}

const safeDecode = (s) => {
  try {
    return decodeURIComponent(s);
  } catch {
    return null;
  }
};
const ENTITIES = { amp: '&', quot: '"', '#39': "'" };
const decode = (s) => s.replace(/&(amp|quot|#39);/g, (m, e) => ENTITIES[e]);

export const idsIn = (html) => new Set([...html.matchAll(/(?:^|\s)id="([^"]*)"/g)].map((m) => m[1]));

const idCache = new Map();
function idsOf(file) {
  if (!idCache.has(file)) idCache.set(file, idsIn(readFileSync(file, 'utf8')));
  return idCache.get(file);
}

function values(attr, raw) {
  const v = decode(raw).trim();
  if (attr !== 'srcset') return [v];
  return srcsetUrls(v);
}

function resolveTarget(distDir, pageFile, urlPath) {
  const base = urlPath.startsWith('/') ? join(distDir, urlPath) : resolve(dirname(pageFile), urlPath);
  return [base, join(base, 'index.html'), `${base.replace(/\/$/, '')}.html`].find(isFile);
}

// Returns [distDir, local path] for a root-relative, relative or mapped-host URL, or null to skip it.
// A mapped origin may carry a path (a site mounted under one); the first match wins.
function locate(value, root, hosts) {
  for (const [origin, dir] of hosts) {
    if (value === origin || value.startsWith(`${origin}/`) || value.startsWith(`${origin}#`)) {
      const rest = value.slice(origin.length);
      return [resolve(dir), basePath(origin) + (rest.startsWith('#') ? `/${rest}` : rest || '/')];
    }
  }
  return isExternalHref(value) ? null : [root, value];
}

// the path a site is mounted under, '' at the root of its host
const basePath = (origin) => new URL(origin).pathname.replace(/\/$/, '');

const META_IMAGE = /<meta\b[^>]*>/g;
const META_IMAGE_KEY = /\b(?:property="og:image"|name="twitter:image")/;

function* references(html) {
  for (const [, attr, raw] of html.matchAll(ATTR_RE)) yield [attr, raw];
  for (const [tag] of html.matchAll(META_IMAGE)) {
    const content = META_IMAGE_KEY.test(tag) && /\bcontent="([^"]*)"/.exec(tag);
    if (content) yield ['content', content[1]];
  }
}

export function check(distDir, hosts = new Map()) {
  const root = resolve(distDir);
  const problems = [];
  for (const page of walk(root)) {
    const html = readFileSync(page, 'utf8');
    for (const [attr, raw] of references(html)) {
      for (const value of values(attr, raw)) {
        if (!value || value === '#') continue;
        const located = locate(value, root, hosts);
        if (!located) continue;
        const [dir, local] = located;
        const hash = local.indexOf('#');
        const urlPath = (hash === -1 ? local : local.slice(0, hash)).replace(/\?.*$/, '');
        const fragment = safeDecode(hash === -1 ? '' : local.slice(hash + 1));
        const target = urlPath ? resolveTarget(dir, page, urlPath) : page;
        const ok = fragment !== null && target && (!fragment || (target.endsWith('.html') && idsOf(target).has(fragment)));
        if (!ok) problems.push(`${relative(process.cwd(), page)}: ${attr}="${value}"`);
      }
    }
  }
  return problems;
}

export function collectSlugs(items) {
  return items.flatMap((item) => {
    if (typeof item === 'string') return [item];
    if (item.items) return collectSlugs(item.items);
    return [item.slug ?? item.autogenerate?.directory].filter(Boolean);
  });
}

export function sidebarProblems(slugs, distDir) {
  const root = resolve(distDir);
  if (!existsSync(root)) return [`sidebar: ${distDir} missing`];
  const listed = new Set(slugs);
  const pages = readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && isFile(join(root, e.name, 'index.html')))
    .map((e) => e.name)
    .sort();
  return [
    ...slugs.filter((slug) => !isFile(join(root, slug, 'index.html'))).map((slug) => `sidebar: ${slug}`),
    ...pages.filter((p) => !listed.has(p)).map((p) => `sidebar missing: ${p}`),
  ];
}

// the page URL path a built html file answers to, under auto-trailing-slash
export function pagePath(root, file) {
  const rel = relative(root, file).split(sep).join('/');
  if (rel === 'index.html') return '/';
  return `/${rel.replace(/(^|\/)index\.html$/, '$1').replace(/\.html$/, '/')}`;
}

// JSONC: drop comments outside strings
const stripJsonc = (text) => text.replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (m, str) => str ?? '');

// a robots meta tag carrying noindex, whatever the attribute order or quoting
const NOINDEX_RE = /<meta\s(?=[^>]*\bname=["']robots["'])[^>]*\bcontent=["'][^"']*noindex/i;

const locsIn = (xml) => new Set([...xml.matchAll(/<loc>([^<]*)<\/loc>/g)].map((m) => m[1]));

// every run_worker_first exclusion must still match something in the dist
export function workerFirstProblems(distDir, config) {
  const root = resolve(distDir);
  const top = readdirSync(root);
  const problems = [];
  for (const pattern of JSON.parse(stripJsonc(readFileSync(config, 'utf8'))).assets?.run_worker_first ?? []) {
    if (!pattern.startsWith('!/')) continue;
    const m = /^!\/((?:[^/*]+\/)*)\*(?:\.(\w+))?$/.exec(pattern);
    // other glob shapes are not checked; a pattern without one names a file
    if (!m && pattern.includes('*')) continue;
    const [, dir, ext] = m ?? [];
    const names = dir ? (isFile(join(root, dir)) || !existsSync(join(root, dir)) ? null : readdirSync(join(root, dir))) : top;
    const hit = m ? names && (!ext || names.some((n) => n.endsWith(`.${ext}`))) : isFile(join(root, pattern.slice(2)));
    if (!hit) problems.push(`agent: run_worker_first excludes nothing with ${pattern}`);
  }
  return problems;
}

// robots.txt, sitemap.xml, Markdown twins and the API catalog for one site at its origin. A site
// mounted under a path is built into that directory of its dist, and its host's root site carries
// the robots.txt and the API catalog.
export function agentProblems(distDir, origin, hosts = new Map()) {
  const root = resolve(distDir);
  const host = new URL(origin).origin;
  const base = basePath(origin);
  const hostDir = base ? hosts.get(host) : root;
  if (!existsSync(root)) return [`agent: ${distDir} missing`];
  const problems = [];
  const read = (rel, dir = root) => (isFile(join(dir, rel)) ? readFileSync(join(dir, rel), 'utf8') : null);
  const robots = (hostDir && read('robots.txt', hostDir)) ?? '';
  if (!robots.includes(`Sitemap: ${origin}/sitemap.xml`)) problems.push('agent: robots.txt lacks the Sitemap line');
  if (!/^Content-Signal: /m.test(robots)) problems.push('agent: robots.txt lacks Content-Signal');

  const files = walk(root).filter((p) => !p.endsWith('404.html'));
  const pages = new Set(files.map((p) => pagePath(root, p)));
  const noindex = new Set(files.filter((p) => NOINDEX_RE.test(readFileSync(p, 'utf8'))).map((p) => pagePath(root, p)));
  const locs = locsIn(read(`${base}/sitemap.xml`) ?? '');
  for (const p of pages) {
    if (noindex.has(p)) {
      if (locs.has(host + p)) problems.push(`agent: sitemap.xml lists noindex page ${p}`);
    } else if (!locs.has(host + p)) problems.push(`agent: sitemap.xml missing ${p}`);
    if (!isFile(join(root, markdownPath(p, base)))) problems.push(`agent: no markdown twin for ${p}`);
  }
  for (const loc of locs) {
    // a page of a site mounted on this host is looked up in that site's dist
    const [dir, local] = locate(loc, root, hosts) ?? [];
    const mounted = dir && dir !== root;
    const found = mounted ? resolveTarget(dir, join(dir, 'index.html'), local) : loc.startsWith(host) && pages.has(loc.slice(host.length));
    if (!found) problems.push(`agent: sitemap.xml lists ${loc}`);
    else if (mounted && NOINDEX_RE.test(readFileSync(found, 'utf8'))) problems.push(`agent: sitemap.xml lists noindex page ${loc}`);
  }
  // the sitemap at the root of the host lists a mounted site's pages too
  if (base) {
    const hostLocs = locsIn((hostDir && read('sitemap.xml', hostDir)) ?? '');
    for (const loc of locs.difference(hostLocs)) problems.push(`agent: the host sitemap.xml lacks ${loc}`);
  }
  // Starlight writes its own sitemap-0.xml; the two must agree
  const auto = read(`${base}/sitemap-0.xml`);
  if (auto) for (const loc of locsIn(auto).symmetricDifference(locs)) problems.push(`agent: sitemap-0.xml and sitemap.xml differ on ${loc}`);

  let catalog;
  try {
    if (!base) catalog = JSON.parse(read('.well-known/api-catalog') ?? '');
  } catch {
    problems.push('agent: .well-known/api-catalog missing or not JSON');
  }
  if (catalog && !catalog.linkset?.length) problems.push('agent: api-catalog linkset is empty');
  for (const entry of catalog?.linkset ?? []) {
    for (const rel of ['service-desc', 'service-doc']) if (!entry[rel]?.[0]?.href) problems.push(`agent: api-catalog entry lacks ${rel}`);
    const hrefs = [entry.anchor, ...['service-desc', 'service-doc'].flatMap((rel) => (entry[rel] ?? []).map((l) => l.href))];
    for (const href of hrefs.filter(Boolean)) {
      const located = locate(href, root, hosts);
      if (located && !resolveTarget(located[0], join(root, 'index.html'), located[1])) problems.push(`agent: api-catalog href ${href}`);
    }
  }
  // llms.txt and hello.txt sit at the root of the host; their links to mapped hosts must be built files
  if (!base) {
    const [, hello] = ['llms.txt', 'hello.txt'].map((name) => {
      const text = read(name);
      if (text === null) problems.push(`agent: ${name} missing`);
      for (const [, title, href] of (text ?? '').matchAll(/\[([^\]]*)\]\(([^)]*)\)/g)) {
        const located = locate(href, root, hosts);
        if (!title || title === 'undefined') problems.push(`agent: ${name} link to ${href} has no title`);
        if (located && !resolveTarget(located[0], join(root, 'index.html'), located[1])) problems.push(`agent: ${name} href ${href}`);
      }
      return text;
    });
    if (hello !== null && !hello.startsWith('# Hello\n')) problems.push('agent: hello.txt does not start with # Hello');
  }
  if (!base && !/^\/\.well-known\/api-catalog\n\s+Content-Type: application\/linkset\+json/m.test(read('_headers') ?? '')) problems.push('agent: _headers lacks the api-catalog Content-Type');
  const config = join(root, '..', 'wrangler.jsonc');
  if (isFile(config)) problems.push(...workerFirstProblems(root, config));
  return problems;
}

async function main() {
  let positionals = [];
  let opts = {};
  let bad = false;
  try {
    ({ positionals, values: opts } = parseArgs({
      allowPositionals: true,
      options: { sidebar: { type: 'string' }, host: { type: 'string', multiple: true } },
    }));
  } catch {
    bad = true;
  }
  const hosts = new Map();
  // longest origin first, so a site mounted under a path is matched before its host
  for (const h of (opts.host ?? []).toSorted((a, b) => b.length - a.length)) {
    const [origin, dir] = h.split('=');
    if (origin && dir) hosts.set(origin.replace(/\/$/, ''), dir);
    else bad = true;
  }
  if (!positionals.length || bad) {
    console.error('usage: node scripts/check-dist.mjs <distDir>... [--sidebar <astro.config.mjs>] [--host <origin>=<distDir>]...');
    process.exit(2);
  }
  const dirs = positionals.filter((d) => {
    if (existsSync(d)) return true;
    console.log(`skipping missing dist dir: ${d}`);
    return false;
  });
  if (!dirs.length) {
    console.log('no dist dir found');
    process.exit(1);
  }
  const problems = dirs.flatMap((d) => check(d, hosts));
  for (const [origin, dir] of hosts) problems.push(...agentProblems(dir, origin, hosts));
  if (opts.sidebar) {
    const { SIDEBAR } = await import(pathToFileURL(resolve(opts.sidebar)).href);
    problems.push(...sidebarProblems(collectSlugs(SIDEBAR), join(positionals[0], DOCS_BASE)));
  }
  for (const p of problems) console.log(p);
  console.log(`${problems.length} problems`);
  process.exit(problems.length ? 1 : 0);
}

if (isMain(import.meta.url)) {
  await main();
}
