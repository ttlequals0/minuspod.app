import type { APIRoute } from 'astro';
import videos from '../generated/videos.json';
import { pitch } from '../generated/pitch.json';
import home from '../generated/home.md?raw';
import { faq } from '../data/faq';
import { news } from '../data/news';
import { macDownloadUrl, release } from '../lib/release';
import { formatLength, videoUrl, watchPath } from '../lib/video';
import { REPO_URL } from '../../../shared/repo.mjs';
import { DOCS_SITE } from '../../../shared/social.mjs';

export const GET: APIRoute = ({ site }) => {
  const abs = (p: string) => new URL(p, site).href;
  const demo = videos.find((v) => v.name === 'demo');
  const lines = [
    '# MinusPod',
    '',
    pitch,
    '',
    `- Documentation: ${DOCS_SITE}/`,
    `- Model benchmark: ${DOCS_SITE}/benchmarks/llm/`,
    `- Source and releases: ${REPO_URL}`,
    ...(release ? [`- Latest stable release: v${release.version} (${release.url})`] : []),
    `- Download Mac app (Apple silicon, macOS 14+): ${macDownloadUrl}`,
    '- Demo: https://demo.minuspod.app/',
    `- Gallery: ${abs('/gallery/')}`,
  ];
  lines.push('', "## What's new", '', ...news.map(({ title, text, href }) => `- [${title}](${abs(href)}): ${text}`));
  if (demo) {
    lines.push('', '## A tour of the web UI', '', `${demo.title} (${formatLength(demo.seconds)}): ${demo.summary}`, '', `Page: ${abs(watchPath(demo.name))}`, '', `Video: ${abs(videoUrl(demo.name))}`);
  }
  lines.push('', home.trimEnd(), '', '## Frequently asked questions');
  for (const { q, a, more } of faq) lines.push('', `### ${q}`, '', `${a} [${more.label}](${more.href})`);
  return new Response(lines.join('\n') + '\n');
};
