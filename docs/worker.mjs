import { REPO_ONLY, REPO_URL } from '../shared/repo.mjs';
import { DOCS_BASE, LANDING_SITE } from '../shared/social.mjs';
import { negotiate, pageHeaders } from '../shared/worker/agent.mjs';

const REPO_DOCS = `${REPO_URL}/blob/main/docs`;

// files that exist once, on the landing site; the old docs host still gets asked for them
const ROOT_ONLY = ['robots.txt', 'llms.txt'];

// old links to repo-only pages: the videos go to the gallery, the rest to GitHub
function moved(rel) {
  const [top, ...rest] = rel.split('/');
  const entry = REPO_ONLY.find((e) => e.replace(/\.md$/, '').toLowerCase() === top.toLowerCase());
  if (!entry) return;
  if (entry === 'videos' || entry.endsWith('.md')) {
    if (rest.length) return;
    return entry === 'videos' ? `${LANDING_SITE}/gallery/` : `${REPO_DOCS}/${entry}`;
  }
  return rest.length ? `${REPO_DOCS}/${entry}/${rest.join('/')}.md` : `${REPO_URL}/tree/main/docs/${entry}`;
}

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const rel = pathname.slice(DOCS_BASE.length + 1).replace(/\/$/, '');
    const file = rel.toLowerCase();
    const to = ROOT_ONLY.includes(file) ? `${LANDING_SITE}/${file}` : moved(rel);
    if (to) return Response.redirect(to, 301);
    return (await negotiate(request, env, DOCS_BASE)) ?? pageHeaders(await env.ASSETS.fetch(request), pathname, request.headers.get('Accept'), DOCS_BASE);
  },
};
