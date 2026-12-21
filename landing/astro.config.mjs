import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import { LANDING_SITE } from '../shared/social.mjs';

// site.css stacks table rows on phones with display: block, which drops the table roles
const TABLE_ROLES = { table: 'table', thead: 'rowgroup', tbody: 'rowgroup', tr: 'row', th: 'columnheader', td: 'cell' };
const tableRoles = {
  name: 'table-roles',
  element: [{ filter: Object.keys(TABLE_ROLES), visit: (node, ctx) => ctx.setProperty(node, 'role', TABLE_ROLES[node.tagName]) }],
};

export default defineConfig({
  site: LANDING_SITE,
  // the home page's README code block is styled by site.css
  markdown: { syntaxHighlight: false, processor: satteri({ hastPlugins: [tableRoles] }) },
});
