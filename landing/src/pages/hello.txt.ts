import type { APIRoute } from 'astro';
import robots from '../../public/robots.txt?raw';
import { pitch } from '../generated/pitch.json';
import { guide } from '../lib/guide';
import { sitePages } from '../lib/site-pages';

// https://hellotxt.org/spec/
const USES = { 'ai-train': 'Training', 'ai-input': 'Answers', search: 'Search' };

export const GET: APIRoute = async ({ site }) => {
  const map = (await sitePages(site!)).map(({ loc, lastmod }) => `- ${loc}${lastmod ? ` ${lastmod.slice(0, 10)}` : ''} en`);
  // Rules come from the Content-Signal line of robots.txt
  const signal = /^Content-Signal: (.*)$/m.exec(robots)![1];
  const rules = Object.entries(USES).flatMap(([key, use]) => {
    const value = new RegExp(`\\b${key}=(yes|no)`).exec(signal)?.[1];
    return value ? [`- ${use}: ${value}`] : [];
  });
  const lines = [
    '# Hello',
    pitch,
    'This site includes the documentation, the demo videos, and a link to the live demo.',
    '',
    '# Rules',
    ...rules,
    '',
    '# Connect',
    `- api-catalog ${new URL('/.well-known/api-catalog', site).href} The REST API of a self-hosted MinusPod server, not of this site`,
    '',
    '# Guide',
    guide(site!),
    '',
    '# Map',
    ...map,
  ];
  return new Response(lines.join('\n') + '\n');
};
