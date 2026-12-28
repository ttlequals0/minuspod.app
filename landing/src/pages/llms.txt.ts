import type { APIRoute } from 'astro';
import { pitch } from '../generated/pitch.json';
import { SITE_NAME } from '../../../shared/social.mjs';
import { guide } from '../lib/guide';

// https://llmstxt.org
export const GET: APIRoute = ({ site }) => new Response([`# ${SITE_NAME}`, '', `> ${pitch}`, '', guide(site!)].join('\n') + '\n');
