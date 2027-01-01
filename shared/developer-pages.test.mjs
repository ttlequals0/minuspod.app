import { expect, test } from 'vitest';
import { audience, developerFrontmatter, developerPages, developerSidebar } from './developer-pages.mjs';

test('a server repo publishes its docs but the maintainer files, with the index as the section root', () => {
  const names = ['README.md', 'api.md', 'DEPLOYMENT.md', 'status.md', 'build-plan.md', 'audit-2026-12-21.md', 'releasing.md', 'notes.txt'];
  expect(developerPages('culvert', names)).toEqual({
    'README.md': { slug: 'developer/culvert' },
    'docs/DEPLOYMENT.md': { slug: 'developer/culvert/deployment' },
    'docs/api.md': { slug: 'developer/culvert/api' },
  });
  expect(developerPages('adsieve', ['api.md', 'status.md', 'minuspod-app-steps-1-2.md'])).toEqual({
    'README.md': { slug: 'developer/adsieve' },
    'docs/api.md': { slug: 'developer/adsieve/api' },
  });
});

test('a developer page title names its server and the sidebar label does not', () => {
  expect(developerFrontmatter('culvert', 'Glossary', 'docs/glossary.md')).toEqual({ title: 'Culvert: Glossary', sidebar: { label: 'Glossary' } });
  expect(developerFrontmatter('culvert', 'Culvert design', 'docs/design.md')).toEqual({ title: 'Culvert design', sidebar: { label: 'Design' } });
  expect(developerFrontmatter('adsieve', 'AdSieve', 'README.md')).toEqual({ title: 'AdSieve', sidebar: { label: 'Overview', order: 0 } });
});

test('the sidebar lists one group per server, then the MinusPod developer pages', () => {
  expect(developerSidebar()).toEqual({
    label: 'Developer docs',
    items: [
      { label: 'Culvert', items: [{ autogenerate: { directory: 'developer/culvert' } }] },
      { label: 'AdSieve', items: [{ autogenerate: { directory: 'developer/adsieve' } }] },
      { slug: 'developer/admin-dashboard', label: 'Admin dashboard' },
      { slug: 'developer/admin-dashboard-changelog', label: 'Admin dashboard changelog' },
    ],
  });
});

test('only pages under the developer section are tagged for developers', () => {
  expect(['developer/culvert/api', 'developer/culvert/', 'developer', 'culvert', 'developers-guide', ''].map(audience)).toEqual(['developer', 'developer', 'developer', 'user', 'user', 'user']);
});
