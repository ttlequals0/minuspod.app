import { defineRouteMiddleware } from '@astrojs/starlight/route-data';
import { AUDIENCE_FILTER, audience } from '../../shared/developer-pages.mjs';

export const onRequest = defineRouteMiddleware(({ locals }) => {
  const route = locals.starlightRoute;
  // the header logo leads to the landing page, not the docs index
  route.siteTitleHref = 'https://minuspod.app/';
  // the search leaves developer pages out by this tag (src/lib/pagefind-ui.js)
  route.head.push({ tag: 'meta', attrs: { 'data-pagefind-filter': `${AUDIENCE_FILTER}[content]`, content: audience(route.id) } });
});
