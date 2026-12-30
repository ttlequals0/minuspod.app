import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { beaconToken } from '../shared/beacon.mjs';
import { collapseGroups, presentPages } from '../shared/sidebar.mjs';
import { REPO_URL } from '../shared/repo.mjs';
import { benchmarkSidebar, isNoindexPath } from '../shared/benchmark-pages.mjs';
import { developerSidebar } from '../shared/developer-pages.mjs';
import { DOCS_BASE, LANDING_SITE, SITE_NAME, SOCIAL_IMAGE_ALT, SOCIAL_IMAGE_URL, hasSocialImage } from '../shared/social.mjs';

function beaconHead() {
  const token = beaconToken(process.env.PUBLIC_CF_BEACON_TOKEN_DOCS);
  if (!token) return [];
  return [
    {
      tag: 'script',
      attrs: {
        defer: true,
        src: 'https://static.cloudflareinsights.com/beacon.min.js',
        'data-cf-beacon': JSON.stringify({ token }),
      },
    },
  ];
}

const CONTENT = new URL('./src/content/docs/', import.meta.url);
const hasPage = (slug) => ['.md', '.mdx', '/index.md'].some((ext) => existsSync(new URL(slug + ext, CONTENT)));

export const SIDEBAR = collapseGroups(presentPages([
  {
    label: 'Get started',
    items: [
      { link: '/', label: 'Overview' },
      { slug: 'installation', label: 'Installation' },
      { slug: 'docker-desktop', label: 'Docker Desktop' },
      { slug: 'apple-silicon', label: 'Apple Silicon' },
      { slug: 'environment-variables', label: 'Environment variables' },
      { slug: 'feeds-and-usage', label: 'Finding feeds and usage' },
      { slug: 'web-interface', label: 'Web interface' },
    ],
  },
  {
    label: 'Using MinusPod',
    items: [
      { slug: 'how-it-works', label: 'How it works' },
      { slug: 'workflows', label: 'Episode processing workflows' },
      { slug: 'configuration', label: 'Configuration and experiments' },
      { slug: 'audio-cues', label: 'Audio cue detection' },
      { slug: 'pattern-cleanup', label: 'Pattern cleanup' },
      { slug: 'adsieve', label: 'AdSieve (Beta)' },
      { slug: 'transcript-differential', label: 'Upstream transcript differential' },
      { slug: 'download-history', label: 'Download history' },
      { slug: 'local-feeds', label: 'Local feeds' },
      { slug: 'youtube-feeds', label: 'YouTube feeds' },
    ],
  },
  {
    label: 'Providers and transcription',
    items: [
      { slug: 'llm-providers', label: 'LLM providers' },
      { slug: 'system-one', label: 'System One' },
      { slug: 'transcription', label: 'Transcription' },
      { slug: 'transcription-openvino', label: 'Intel GPU transcription (OpenVINO)' },
      { slug: 'amd-whisper', label: 'AMD GPU transcription (ROCm)' },
      { slug: 'failover', label: 'Failover' },
    ],
  },
  {
    label: 'Integrations',
    items: [
      { slug: 'api-and-webhooks', label: 'API and webhooks' },
      { slug: 'podcasting-2.0', label: 'Podcasting 2.0' },
      { slug: 'gpodder-sync', label: 'gPodder sync' },
      { slug: 'audiobookshelf-sync', label: 'Audiobookshelf sync' },
      { slug: 'configuration-import-export', label: 'Configuration import and export' },
      { label: 'API reference', items: [{ autogenerate: { directory: 'api' } }] },
    ],
  },
  {
    label: 'Operations',
    items: [
      { slug: 'deployment', label: 'Deployment runbook' },
      { slug: 'security-and-storage', label: 'Security, storage and custom assets' },
      { slug: 'culvert', label: 'Culvert feed relay (Beta)' },
      { slug: 'container-security', label: 'Container security updates' },
      { slug: 'troubleshooting', label: 'Troubleshooting by symptom' },
    ],
  },
  {
    label: 'Reference',
    items: [
      { slug: 'feature-index', label: 'Feature index' },
      { slug: 'limitations', label: 'Limitations' },
      { slug: 'glossary', label: 'Glossary' },
    ],
  },
  benchmarkSidebar(),
  developerSidebar(),
], hasPage));

// Starlight sets twitter:card to summary_large_image without an image; the landing poster fills it
// when prepare-landing produced the demo video (landing/src/generated/videos.json).
function socialImageHead() {
  const videosFile = new URL('../landing/src/generated/videos.json', import.meta.url);
  if (!existsSync(videosFile) || !hasSocialImage(JSON.parse(readFileSync(videosFile, 'utf8')))) return [];
  return [
    { tag: 'meta', attrs: { property: 'og:image', content: SOCIAL_IMAGE_URL } },
    { tag: 'meta', attrs: { property: 'og:image:alt', content: SOCIAL_IMAGE_ALT } },
    { tag: 'meta', attrs: { name: 'twitter:image:alt', content: SOCIAL_IMAGE_ALT } },
  ];
}

export default defineConfig({
  // Starlight's search gets the PagefindUI that adds the developer docs checkbox
  vite: { resolve: { alias: [{ find: /^@pagefind\/default-ui$/, replacement: fileURLToPath(new URL('./src/lib/pagefind-ui.js', import.meta.url)) }] } },
  site: LANDING_SITE,
  base: DOCS_BASE,
  // nested, so the Worker's asset paths match the URLs
  outDir: `./dist${DOCS_BASE}`,
  integrations: [
    // replaces the sitemap Starlight would add; leaves out the noindex pages (prepare-docs)
    sitemap({ filter: (page) => !isNoindexPath(new URL(page).pathname.slice(DOCS_BASE.length)) }),
    starlight({
      routeMiddleware: './src/routeData.mjs',
      components: {
        ThemeProvider: './src/components/ThemeProvider.astro',
        ThemeSelect: './src/components/ThemeSelect.astro',
        MarkdownContent: './src/components/MarkdownContent.astro',
      },
      title: SITE_NAME,
      logo: {
        light: './src/assets/generated/logo.svg',
        dark: './src/assets/generated/logo-dark.svg',
        replacesTitle: true,
        alt: 'MinusPod',
      },
      social: [
        { icon: 'github', label: 'GitHub', href: REPO_URL },
      ],
      customCss: [
        ...[400, 500, 600, 700].map((w) => `@fontsource/roboto/${w}.css`),
        './src/styles/theme.css',
      ],
      head: [
        { tag: 'link', attrs: { rel: 'icon', href: `${DOCS_BASE}/favicon.ico`, sizes: '32x32' } },
        { tag: 'link', attrs: { rel: 'apple-touch-icon', href: `${DOCS_BASE}/apple-touch-icon.png` } },
        ...socialImageHead(),
        ...beaconHead(),
      ],
      sidebar: SIDEBAR,
    }),
  ],
});
