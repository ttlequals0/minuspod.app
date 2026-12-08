// RFC 9727 API catalog, served at /.well-known/api-catalog by the landing site; _headers sets the linkset+json type
import { DOCS_SITE } from './social.mjs';

export const CATALOG = {
  linkset: [
    {
      anchor: `${DOCS_SITE}/api-and-webhooks/`,
      'service-desc': [
        { href: `${DOCS_SITE}/openapi.yaml`, type: 'application/yaml' },
        { href: `${DOCS_SITE}/openapi.json`, type: 'application/json' },
      ],
      'service-doc': [{ href: `${DOCS_SITE}/api-and-webhooks/`, type: 'text/html' }],
    },
  ],
};

const link = (rel, { href, type }) => `<${href}>; rel="${rel}"${rel === 'service-desc' ? `; type="${type}"` : ''}`;

// the Link header every HTML page carries; the Markdown twin is added per page
export const LINKS = [
  '</.well-known/api-catalog>; rel="api-catalog"',
  ...CATALOG.linkset.flatMap((entry) => ['service-desc', 'service-doc'].flatMap((rel) => entry[rel].map((target) => link(rel, target)))),
];

// Astro static endpoint: emits the file, the host adds the content type
export const GET = () => new Response(JSON.stringify(CATALOG, null, 2) + '\n');
