import lastmod from '../generated/lastmod.json';
import docsPages from '../../../shared/generated/docs-pages.json';
import { DOCS_BASE } from '../../../shared/social.mjs';
import { sitemapUrls } from '../../../shared/sitemap.mjs';

type Page = { getStaticPaths: () => { params: Record<string, string> }[] };

const files = import.meta.glob<Page>('../pages/**/*.astro');

// every page of the host with its lastmod, as the sitemap and hello.txt list them
export async function sitePages(site: URL) {
  const pages = await Promise.all(
    Object.entries(files).map(async ([file, load]) => {
      const name = file.replace(/^\.\.\/pages\//, '').replace(/\.astro$/, '');
      if (name === '404') return [];
      if (!name.includes('[')) return [name];
      // a dynamic route lists one page for each path it builds
      const { getStaticPaths } = await load();
      return getStaticPaths().map(({ params }) => name.replace(/\[(?:\.\.\.)?(\w+)\]/g, (m, key) => params[key]));
    }),
  );
  // the docs are another Worker on this host; prepare-docs lists their pages
  const docs = docsPages.map(({ name, lastmod }) => [`${DOCS_BASE.slice(1)}${name && `/${name}`}`, lastmod]);
  return sitemapUrls(site, [...pages.flat(), ...docs.map(([name]) => name)], { ...lastmod, ...Object.fromEntries(docs) });
}
