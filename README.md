# minuspod.app

Static sites for MinusPod: a docs site and a landing page, both built with Astro.
Content comes from a checkout of the MinusPod main repo, which is never committed here.
The one exception is the home page FAQ in `landing/src/data/faq.ts`, which is updated by hand.

## Layout

- `docs/`: Astro docs site, served at `minuspod.app/docs/` by its own Worker and built into `docs/dist/docs/`
- `landing/`: Astro landing page
- `scripts/`: prepare scripts, the main checkout helper, and the dist checker
- `.main/`: clone of MinusPod main with its history and no old blobs; the video and page dates come from the history (gitignored)
- `.jev/`: shallow clone of MinusPodJev main, the source of the Jev benchmark pages (gitignored)
- `.culvert/` and `.adsieve/`: shallow clones of Culvert main and AdSieve main, the source of the Developer docs section (gitignored)
- `shared/theme/`: the theme picker both sites use (cookie store, inline bootstrap, picker wiring)
- `shared/generated/`: `npm run generate` output (gitignored): `tokens.css` with every pair from the app's `themes.ts`, `themes.json` for the pickers, and `repo-stats.json` with the landing footer's star and fork counts and the latest stable release metadata. `docs-pages.json` holds the docs pages the landing sitemap and `llms.txt` list

Both sites show the same theme list as the app. The choice is stored in a `minuspod-theme` cookie, so the landing page and the docs open in the same pair and mode.

## Agent discovery

The sites publish a machine-readable surface, and `npm run check` fails when any of it is
missing. The docs share the landing page's host, so `robots.txt`, the IndexNow key and the API
catalog are served once, by the landing site, as is `llms.txt`:

- `robots.txt` has a Content-Signal line and points to `/sitemap.xml` and
  `/docs/sitemap.xml`. The first lists the pages of both sites, the second the docs pages
  alone. Starlight also writes its own `sitemap-index.xml`. The check fails if the three
  disagree about the docs pages.
- A page in `sitemap.xml` has a `lastmod` when its source file in the main repo has a commit
  date. On a deploy, `scripts/indexnow.mjs` compares the built `/sitemap.xml` with the live one and
  submits new and re-dated URLs to IndexNow. The key is served at `/<key>.txt`.
- Every page has a Markdown twin. The Worker answers `Accept: text/markdown` on
  `/docs/installation/` with `/docs/installation.md`. Answers to requests that mention
  `text/markdown` include `Vary: Accept`; browser responses do not, so prefetch caches can reuse them. A tab navigation
  (`Sec-Fetch-Dest: document`) always gets the HTML page, whatever its Accept header says.
- `/llms.txt` lists the docs pages, the API reference and the videos with a one-line summary each.
  A link to a page points to its Markdown twin. The file is built from `docs-pages.json` and `videos.json`.
- `/.well-known/api-catalog` points to the MinusPod OpenAPI spec (copied from the main repo to
  `minuspod.app/docs/openapi.yaml` and `openapi.json` at build time) and the API docs page. Every
  page names these and its twin in a `Link` header.
- The API reference under `minuspod.app/docs/api/` is generated from the spec at build time by
  `scripts/lib/openapi-md.mjs`: one page per tag, one for the schemas.

## Local loop

1. `npm install`
2. `npm run fetch:main` clones or refreshes `.main/`, `.jev/`, `.culvert/`, and `.adsieve/`
3. `npm run build` generates content from the checkouts and builds both sites
4. `npm test` runs the script tests

Pushes to main, docs-updated dispatches, a daily scheduled run and manual runs deploy both sites through `.github/workflows/site.yml`.

To build against other checkouts, run `MAIN_REPO_DIR=$HOME/repos/MinusPod JEV_REPO_DIR=$HOME/repos/MinusPodJev npm run build`. `CULVERT_REPO_DIR` and `ADSIEVE_REPO_DIR` do the same for Culvert and AdSieve.
