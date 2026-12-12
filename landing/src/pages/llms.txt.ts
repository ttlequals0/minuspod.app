import type { APIRoute } from 'astro';
import videos from '../generated/videos.json';
import { pitch } from '../generated/pitch.json';
import docsPages from '../../../shared/generated/docs-pages.json';
import { REPO_URL } from '../../../shared/repo.mjs';
import { DOCS_BASE, SITE_NAME } from '../../../shared/social.mjs';
import { markdownPath } from '../../../shared/worker/agent.mjs';
import { watchPath } from '../lib/video';

// https://llmstxt.org: a page is linked by its Markdown twin
export const GET: APIRoute = ({ site }) => {
  const item = (title: string, path: string, note?: string) => `- [${title}](${new URL(path, site).href})${note ? `: ${note}` : ''}`;
  const docs = docsPages
    .map((p) => ({ ...p, line: item(p.title, markdownPath(`${DOCS_BASE}/${p.name}`, DOCS_BASE), p.description) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const group = (p: { name: string }) => /^(api|benchmarks)(\/|$)/.exec(p.name)?.[1] ?? 'guides';
  const { api = [], benchmarks = [], guides = [] } = Object.groupBy(docs, group);
  const section = (title: string, lines: string[]) => ['', `## ${title}`, '', ...lines];
  const lines = [
    `# ${SITE_NAME}`,
    '',
    `> ${pitch}`,
    ...section('Start here', [
      item('Home page', markdownPath('/'), 'What MinusPod does, a tour of the web UI and the frequently asked questions'),
      item('Source and releases', REPO_URL),
      item('Live demo', 'https://demo.minuspod.app/', 'The web UI over recorded data'),
    ]),
    ...section('Docs', guides.map((p) => p.line)),
    ...section('API reference', [
      ...api.map((p) => p.line),
      item('OpenAPI spec (YAML)', `${DOCS_BASE}/openapi.yaml`),
      item('OpenAPI spec (JSON)', `${DOCS_BASE}/openapi.json`),
    ]),
    ...section('Videos', videos.map((v) => item(v.pageTitle, markdownPath(watchPath(v.name)), v.summary))),
    ...section('Optional', [...benchmarks.map((p) => p.line), item('Gallery', markdownPath('/gallery/'), 'Every video and screenshot of the web UI')]),
  ];
  return new Response(lines.join('\n') + '\n');
};
