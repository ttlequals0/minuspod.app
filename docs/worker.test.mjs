import { expect, it } from 'vitest';
import worker from './worker.mjs';

const env = {
  ASSETS: {
    async fetch(req) {
      const path = new URL(req.url).pathname;
      if (path === '/docs/index.md') return new Response('# Overview', { headers: { 'Content-Type': 'text/markdown' } });
      if (path === '/docs/installation.md') return new Response('# Installation', { headers: { 'Content-Type': 'text/markdown' } });
      if (path === '/docs/installation/') return new Response('<html>', { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
      return new Response('missing', { status: 404 });
    },
  },
};
const get = (path, accept) => worker.fetch(new Request(`https://minuspod.app/docs${path}`, { headers: { Accept: accept } }), env);

it('wires negotiation and page headers around the asset binding', async () => {
  expect(await (await get('/installation/', 'text/markdown')).text()).toBe('# Installation');
  const html = await get('/installation/', 'text/html');
  expect(html.headers.has('Vary')).toBe(false);
  expect(html.headers.get('Link')).toContain('</docs/installation.md>; rel="alternate"');
  expect(await (await get('/', 'text/markdown')).text()).toBe('# Overview');
  expect(await (await get('', 'text/markdown')).text()).toBe('# Overview');
  const missing = await get('/nope/', 'text/markdown');
  expect(missing.status).toBe(404);
  expect(missing.headers.has('Link')).toBe(false);
});

it('redirects the repo-only pages that old links still ask for', async () => {
  for (const path of ['/videos/', '/videos']) {
    const res = await get(path, 'text/html');
    expect([res.status, res.headers.get('Location')]).toEqual([301, 'https://minuspod.app/gallery/']);
  }
  const res = await get('/contributing/', 'text/markdown');
  expect([res.status, res.headers.get('Location')]).toEqual([301, 'https://github.com/ttlequals0/MinusPod/blob/main/docs/CONTRIBUTING.md']);
  expect((await get('/videos/extra/', 'text/html')).status).toBe(404);
  const docs = 'https://github.com/ttlequals0/MinusPod/blob/main/docs';
  for (const [path, to] of [
    ['/specs/2026-11-10-llm-optional-design/', `${docs}/specs/2026-11-10-llm-optional-design.md`],
    ['/Specs/sub/note/', `${docs}/specs/sub/note.md`],
    ['/specs/', 'https://github.com/ttlequals0/MinusPod/tree/main/docs/specs'],
    ['/releasing/', `${docs}/releasing.md`],
    ['/demo-changelog', `${docs}/demo-changelog.md`],
  ]) {
    expect((await get(path, 'text/html')).headers.get('Location')).toBe(to);
  }
  expect((await get('/releasing/x/', 'text/html')).status).toBe(404);
});

it('sends the root-only files to the landing site', async () => {
  for (const [path, file] of [['/robots.txt', 'robots.txt'], ['/llms.txt', 'llms.txt'], ['/Robots.txt', 'robots.txt']]) {
    const res = await get(path, 'text/plain');
    expect([res.status, res.headers.get('Location')]).toEqual([301, `https://minuspod.app/${file}`]);
  }
});
