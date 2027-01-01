// The Developer section of the docs: pages for people who run a Culvert or AdSieve server or
// build against one. They stay out of the docs search until the visitor asks for them.
export const DEVELOPER_SLUG = 'developer';
// the Pagefind filter every docs page is tagged with, and its two values
export const AUDIENCE_FILTER = 'audience';
export const isDeveloperSlug = (slug) => slug === DEVELOPER_SLUG || slug.startsWith(`${DEVELOPER_SLUG}/`);
export const audience = (slug) => (isDeveloperSlug(slug) ? 'developer' : 'user');

// MinusPod docs pages (by page key) that are published in the Developer section.
export const MAIN_DEVELOPER = { 'admin-dashboard': 'Admin dashboard', 'admin-dashboard-changelog': 'Admin dashboard changelog' };

// Server repos published under /developer/<key>/: every docs/*.md but the files in skip, with
// index as the overview page. The root README is the index because it has the logo; Culvert's
// docs/README.md is a contents list the sidebar replaces.
export const DEVELOPER_REPOS = {
  culvert: { name: 'Culvert', env: 'CULVERT_REPO_DIR', dir: '.culvert', index: 'README.md', skip: /^(README|audit-.*|build-plan|releasing|status)\.md$/ },
  adsieve: { name: 'AdSieve', env: 'ADSIEVE_REPO_DIR', dir: '.adsieve', index: 'README.md', skip: /^(minuspod-app-steps-.*|status)\.md$/ },
};

// repo path -> slug for one server repo, given the file names under its docs/
export function developerPages(key, names) {
  const { index, skip } = DEVELOPER_REPOS[key];
  const root = `${DEVELOPER_SLUG}/${key}`;
  const docs = names.filter((n) => n.endsWith('.md') && !skip.test(n)).map((n) => `docs/${n}`);
  return Object.fromEntries(
    [index, ...docs.filter((p) => p !== index).sort()].map((p) => [p, { slug: p === index ? root : `${root}/${p.slice('docs/'.length, -3).toLowerCase()}` }]),
  );
}

// The page title names the server, because "Glossary" and "API" exist in the main docs too. The
// sidebar label under the server's group is the heading without the name, or the file name when
// the heading has it ("Culvert design" -> "Design").
export function developerFrontmatter(key, title, repoPath) {
  const { name, index } = DEVELOPER_REPOS[key];
  if (repoPath === index) return { title, sidebar: { label: 'Overview', order: 0 } };
  if (!title.includes(name)) return { title: `${name}: ${title}`, sidebar: { label: title } };
  const label = repoPath.slice('docs/'.length, -3).replaceAll('-', ' ');
  return { title, sidebar: { label: label[0].toUpperCase() + label.slice(1) } };
}

export function developerSidebar() {
  return {
    label: 'Developer docs',
    items: [
      ...Object.entries(DEVELOPER_REPOS).map(([key, { name }]) => ({ label: name, items: [{ autogenerate: { directory: `${DEVELOPER_SLUG}/${key}` } }] })),
      ...Object.entries(MAIN_DEVELOPER).map(([key, label]) => ({ slug: `${DEVELOPER_SLUG}/${key}`, label })),
    ],
  };
}
