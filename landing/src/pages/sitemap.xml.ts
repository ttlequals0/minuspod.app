import type { APIRoute } from 'astro';
import { sitemapXml } from '../../../shared/sitemap.mjs';
import { sitePages } from '../lib/site-pages';

export const GET: APIRoute = async ({ site }) => new Response(sitemapXml(await sitePages(site!)));
