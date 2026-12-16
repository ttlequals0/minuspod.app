import { REPO_URL } from '../shared/repo.mjs';
import { DOCS_BASE, LANDING_SITE } from '../shared/social.mjs';
import { negotiate, pageHeaders } from '../shared/worker/agent.mjs';

// pages kept only in the repo (REPO_ONLY in prepare-docs) that old links still request
const MOVED = {
  '/videos': `${LANDING_SITE}/gallery/`,
  '/contributing': `${REPO_URL}/blob/main/docs/CONTRIBUTING.md`,
};

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    const moved = MOVED[pathname.slice(DOCS_BASE.length).replace(/\/$/, '')];
    if (moved) return Response.redirect(moved, 301);
    return (await negotiate(request, env, DOCS_BASE)) ?? pageHeaders(await env.ASSETS.fetch(request), pathname, request.headers.get('Accept'), DOCS_BASE);
  },
};
