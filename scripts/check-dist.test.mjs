import { test, expect } from 'vitest';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { agentProblems, check, collectSlugs, idsIn, pagePath, sidebarProblems, workerFirstProblems } from './check-dist.mjs';

function tree(files) {
  const root = mkdtempSync(join(tmpdir(), 'dist-'));
  for (const [p, body] of Object.entries(files)) {
    mkdirSync(dirname(join(root, p)), { recursive: true });
    writeFileSync(join(root, p), body);
  }
  return root;
}

test('collectSlugs returns only page slugs', () => {
  const sidebar = [
    'top',
    {
      label: 'Group',
      items: [
        'a',
        { slug: 'b' },
        { label: 'Ext', link: 'https://example.com/' },
        { label: 'Auto', autogenerate: { directory: 'specs' } },
        { label: 'Nested', items: ['c'] },
      ],
    },
  ];
  expect(collectSlugs(sidebar)).toEqual(['top', 'a', 'b', 'specs', 'c']);
});

test('idsIn ignores data-id attributes', () => {
  expect([...idsIn('<h2 id="real">x</h2><div data-id="fake"></div><p\tid="tab">')]).toEqual(['real', 'tab']);
});

test('sidebarProblems reports both missing pages and pages without an entry', () => {
  const dist = tree({
    'index.html': '',
    '404.html': '',
    'a/index.html': '',
    'orphan/index.html': '',
    'specs/index.html': '',
    'specs/x/index.html': '',
    'pagefind/pagefind.js': '',
    '_astro/a.css': '',
    'images/a.svg': '',
  });
  expect(sidebarProblems(['a', 'gone', 'specs'], dist)).toEqual(['sidebar: gone', 'sidebar missing: orphan']);
});

test('check resolves mapped cross-host URLs against their dist dir', () => {
  const landing = tree({ 'videos/a.mp4': '', 'index.html': '<h2 id="top">x</h2>' });
  const docs = tree({
    'index.html': [
      '<video poster="https://minuspod.app/videos/a.mp4" src="https://minuspod.app/videos/missing.mp4"></video>',
      '<a href="https://minuspod.app/#top">ok</a>',
      '<a href="https://minuspod.app/#nope">bad</a>',
      '<a href="https://example.com/x">external</a>',
    ].join('\n'),
  });
  const problems = check(docs, new Map([['https://minuspod.app', landing]]));
  expect(problems).toHaveLength(2);
  expect(problems[0]).toMatch(/src="https:\/\/minuspod\.app\/videos\/missing\.mp4"$/);
  expect(problems[1]).toMatch(/href="https:\/\/minuspod\.app\/#nope"$/);
});

test('check resolves a bare-fragment link on another host against that host index', () => {
  const landing = tree({ 'index.html': '<h2 id="top">x</h2>' });
  const docs = tree({
    'index.html': '<h2 id="local">x</h2><a href="https://minuspod.app#top">ok</a><a href="https://minuspod.app#local">bad</a>',
  });
  const problems = check(docs, new Map([['https://minuspod.app', landing]]));
  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/href="https:\/\/minuspod\.app#local"$/);
});

test('check validates og:image and twitter:image content', () => {
  const dist = tree({
    'a.png': '',
    'index.html': [
      '<meta property="og:image" content="/a.png">',
      '<meta name="twitter:image" content="/missing.png">',
      '<meta property="og:title" content="/not-a-file">',
    ].join('\n'),
  });
  const problems = check(dist);
  expect(problems).toHaveLength(1);
  expect(problems[0]).toMatch(/content="\/missing\.png"$/);
});

test('sidebarProblems reports a missing dist dir', () => {
  expect(sidebarProblems(['a'], '/nonexistent-dist-dir')).toEqual(['sidebar: /nonexistent-dist-dir missing']);
});

test('check resolves a trailing-slash URL to a flat html file', () => {
  const docs = tree({ '404.html': '<link rel="canonical" href="https://docs.example/404/">' });
  expect(check(docs, new Map([['https://docs.example', docs]]))).toEqual([]);
});

test('check resolves links to a site mounted under a path of its host', () => {
  const docs = tree({ 'docs/index.html': '<h2 id="top"></h2><a href="/docs/api/">a</a><a href="https://site.example/">home</a>', 'docs/api/index.html': '' });
  const landing = tree({ 'index.html': '<a href="https://site.example/docs/api/">a</a><a href="https://site.example/docs#top">b</a><a href="https://site.example/docs/nope/">c</a>' });
  const hosts = new Map([['https://site.example/docs', docs], ['https://site.example', landing]]);
  expect(check(docs, hosts)).toEqual([]);
  expect(check(landing, hosts)).toEqual([expect.stringContaining('href="https://site.example/docs/nope/"')]);
});

test('pagePath maps built files to the URL they answer to', () => {
  expect(pagePath('/d', '/d/index.html')).toBe('/');
  expect(pagePath('/d', '/d/gallery/index.html')).toBe('/gallery/');
  expect(pagePath('/d', '/d/specs/demo/index.html')).toBe('/specs/demo/');
  expect(pagePath('/d', '/d/flat.html')).toBe('/flat/');
});

const CATALOG = JSON.stringify({
  linkset: [{ anchor: 'https://docs.example/api/', 'service-desc': [{ href: 'https://docs.example/openapi.yaml' }], 'service-doc': [{ href: 'https://docs.example/api/' }] }],
});
const HEADERS = '/.well-known/api-catalog\n  Content-Type: application/linkset+json\n';
const SITEMAP = '<urlset><url><loc>https://site.example/</loc></url><url><loc>https://site.example/gallery/</loc></url></urlset>';
const WRANGLER = '{\n  // comment with a "quote" and https://x.example/\n  "assets": { "run_worker_first": ["/*", "!/_astro/*", "!/*.txt", "!/videos/*.jpg"] }\n}\n';
// the dist sits next to its wrangler.jsonc, as in the repo
const site = (extra = {}) =>
  join(
    tree(
      Object.fromEntries(
        Object.entries({
          'dist/index.html': '',
          'dist/gallery/index.html': '',
          'dist/404.html': '',
          'dist/index.md': '',
          'dist/gallery.md': '',
          'dist/robots.txt': 'User-agent: *\nContent-Signal: search=yes\n\nSitemap: https://site.example/sitemap.xml\n',
          'dist/sitemap.xml': SITEMAP,
          'dist/.well-known/api-catalog': CATALOG,
          'dist/_headers': HEADERS,
          'dist/llms.txt': '# Site\n\n- [Gallery](/gallery.md): g\n- [API](https://docs.example/api/)\n- [Repo](https://github.com/x/y)\n',
          'dist/hello.txt': '# Hello\nA site.\n\n# Rules\n- Search: yes\n\n# Guide\n- [Gallery](/gallery.md): g\n',
          'dist/_astro/a.css': '',
          'dist/videos/a.jpg': '',
          'wrangler.jsonc': WRANGLER,
          ...extra,
        }).filter(([, body]) => body !== null),
      ),
    ),
    'dist',
  );
const docsDist = tree({ 'index.html': '', 'api/index.html': '', 'openapi.yaml': '' });
const hosts = new Map([['https://docs.example', docsDist]]);

test('agentProblems is clean for a complete site', () => {
  expect(agentProblems(site(), 'https://site.example', hosts)).toEqual([]);
  expect(agentProblems(site({ 'dist/sitemap-0.xml': SITEMAP }), 'https://site.example', hosts)).toEqual([]);
});

test('agentProblems checks a mounted site in its directory and robots.txt at the host root', () => {
  const DOCS_LOCS = '<url><loc>https://site.example/docs/</loc></url><url><loc>https://site.example/docs/api/</loc></url>';
  const root = site({
    'dist/robots.txt': 'Content-Signal: search=yes\nSitemap: https://site.example/sitemap.xml\nSitemap: https://site.example/docs/sitemap.xml\n',
    'dist/sitemap.xml': SITEMAP.replace('</urlset>', `${DOCS_LOCS}</urlset>`),
  });
  const mounted = (extra = {}) =>
    join(
      tree(Object.fromEntries(Object.entries({
        'dist/docs/index.html': '',
        'dist/docs/api/index.html': '',
        'dist/docs/index.md': '',
        'dist/docs/api.md': '',
        'dist/docs/sitemap.xml': `<urlset>${DOCS_LOCS}</urlset>`,
        'dist/docs/_astro/a.css': '',
        'wrangler.jsonc': '{ "assets": { "run_worker_first": ["/*", "!/docs/_astro/*", "!/docs/*.xml"] } }',
        ...extra,
      }).filter(([, body]) => body !== null))),
      'dist',
    );
  const at = (dist, rootDist = root) => agentProblems(dist, 'https://site.example/docs', new Map([['https://site.example/docs', dist], ['https://site.example', rootDist]]));
  expect(at(mounted())).toEqual([]);
  expect(at(mounted(), site())).toEqual([
    'agent: robots.txt lacks the Sitemap line',
    'agent: the host sitemap.xml lacks https://site.example/docs/',
    'agent: the host sitemap.xml lacks https://site.example/docs/api/',
  ]);
  // the host sitemap may list the mounted pages, but only ones that exist
  const hosts = (dist) => new Map([['https://site.example/docs', dist], ['https://site.example', root]]);
  expect(agentProblems(root, 'https://site.example', hosts(mounted()))).toEqual([]);
  expect(agentProblems(root, 'https://site.example', hosts(mounted({ 'dist/docs/api/index.html': null, 'dist/docs/api.md': null })))).toEqual(['agent: sitemap.xml lists https://site.example/docs/api/']);
  expect(agentProblems(root, 'https://site.example', hosts(mounted({ 'dist/docs/api/index.html': '<meta name="robots" content="noindex">' })))).toEqual(['agent: sitemap.xml lists noindex page https://site.example/docs/api/']);
  expect(at(mounted({ 'wrangler.jsonc': '{ "assets": { "run_worker_first": ["!/docs/*.svg", "!/docs/pagefind/*"] } }' }))).toEqual([
    'agent: run_worker_first excludes nothing with !/docs/*.svg',
    'agent: run_worker_first excludes nothing with !/docs/pagefind/*',
  ]);
});

test('agentProblems wants a noindex page out of the sitemap', () => {
  const hidden = { 'dist/old/index.html': '<meta name="robots" content="noindex, follow"/>', 'dist/old.md': '' };
  expect(agentProblems(site(hidden), 'https://site.example', hosts)).toEqual([]);
  expect(agentProblems(site({ ...hidden, 'dist/old/index.html': "<meta content='noindex' name='robots'>" }), 'https://site.example', hosts)).toEqual([]);
  expect(agentProblems(site({ ...hidden, 'dist/old/index.html': '<meta name="description" content="noindex">' }), 'https://site.example', hosts)).toEqual(['agent: sitemap.xml missing /old/']);
  const listed = SITEMAP.replace('</urlset>', '<url><loc>https://site.example/old/</loc></url></urlset>');
  expect(agentProblems(site({ ...hidden, 'dist/sitemap.xml': listed }), 'https://site.example', hosts)).toEqual(['agent: sitemap.xml lists noindex page /old/']);
});

test('agentProblems reports each missing piece', () => {
  const dist = site({
    'dist/extra/index.html': '',
    'dist/robots.txt': 'User-agent: *\n',
    'dist/sitemap.xml': '<urlset><url><loc>https://site.example/</loc></url><url><loc>https://site.example/gone/</loc></url></urlset>',
    'dist/sitemap-0.xml': SITEMAP,
    'dist/.well-known/api-catalog': JSON.stringify({ linkset: [{ anchor: 'https://docs.example/nope/', 'service-doc': [{ href: '/x' }] }] }),
    'dist/_headers': '/*\n  X: y\n',
    'dist/llms.txt': '- [Gone](/gone.md)\n- [](https://docs.example/api/)\n- [undefined](https://docs.example/nope.md)\n',
    'dist/videos/a.jpg': null,
  });
  expect(agentProblems(dist, 'https://site.example', hosts).sort()).toEqual([
    'agent: _headers lacks the api-catalog Content-Type',
    'agent: api-catalog entry lacks service-desc',
    'agent: api-catalog href /x',
    'agent: api-catalog href https://docs.example/nope/',
    'agent: llms.txt href /gone.md',
    'agent: llms.txt href https://docs.example/nope.md',
    'agent: llms.txt link to https://docs.example/api/ has no title',
    'agent: llms.txt link to https://docs.example/nope.md has no title',
    'agent: no markdown twin for /extra/',
    'agent: robots.txt lacks Content-Signal',
    'agent: robots.txt lacks the Sitemap line',
    'agent: run_worker_first excludes nothing with !/videos/*.jpg',
    'agent: sitemap-0.xml and sitemap.xml differ on https://site.example/gallery/',
    'agent: sitemap-0.xml and sitemap.xml differ on https://site.example/gone/',
    'agent: sitemap.xml lists https://site.example/gone/',
    'agent: sitemap.xml missing /extra/',
    'agent: sitemap.xml missing /gallery/',
  ]);
});

test('agentProblems reports a missing dist and an empty linkset', () => {
  expect(agentProblems('/nonexistent-dist-dir', 'https://site.example')).toEqual(['agent: /nonexistent-dist-dir missing']);
  expect(agentProblems(site({ 'dist/.well-known/api-catalog': '{"linkset":[]}' }), 'https://site.example', hosts)).toEqual(['agent: api-catalog linkset is empty']);
  expect(agentProblems(site({ 'dist/llms.txt': null }), 'https://site.example', hosts)).toEqual(['agent: llms.txt missing']);
});

test('agentProblems checks hello.txt against its spec and the dist', () => {
  expect(agentProblems(site({ 'dist/hello.txt': null }), 'https://site.example', hosts)).toEqual(['agent: hello.txt missing']);
  const hello = '# Site\n\n# Rules\n- Search: no\n\n# Guide\n- [Gone](/gone.md)\n- [](https://docs.example/api/)\n';
  expect(agentProblems(site({ 'dist/hello.txt': hello }), 'https://site.example', hosts).sort()).toEqual([
    'agent: hello.txt does not start with # Hello',
    'agent: hello.txt href /gone.md',
    'agent: hello.txt link to https://docs.example/api/ has no title',
  ]);
});

test('workerFirstProblems flags exclusions that match nothing in the dist', () => {
  const dist = tree({ 'index.html': '', 'robots.txt': '', 'images/a.svg': '', 'flat.txt': '' });
  const config = join(dist, 'w.jsonc');
  writeFileSync(config, '{ "assets": { "run_worker_first": ["/*", "!/images/*", "!/*.txt", "!/brand/*", "!/*.xml", "!/images/*.png", "!/odd", "!/flat.txt", "!/a/**/b"] } }');
  expect(workerFirstProblems(dist, config)).toEqual([
    'agent: run_worker_first excludes nothing with !/brand/*',
    'agent: run_worker_first excludes nothing with !/*.xml',
    'agent: run_worker_first excludes nothing with !/images/*.png',
    'agent: run_worker_first excludes nothing with !/odd',
  ]);
});
