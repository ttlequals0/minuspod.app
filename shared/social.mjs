// Where the two sites live and the social card image they share: the landing's demo video poster.
export const SITE_NAME = 'MinusPod';
// the <title> text: the site name is appended unless the title already carries it
export const titleTag = (title) => (title.includes(SITE_NAME) ? title : `${title} | ${SITE_NAME}`);
export const LANDING_SITE = 'https://minuspod.app';
// the docs are their own Worker, routed under this path on the landing host
export const DOCS_BASE = '/docs';
export const DOCS_SITE = LANDING_SITE + DOCS_BASE;
export const SOCIAL_IMAGE_PATH = '/videos/demo-landscape.jpg';
export const SOCIAL_IMAGE_URL = new URL(SOCIAL_IMAGE_PATH, LANDING_SITE).href;
export const SOCIAL_IMAGE_ALT = 'The MinusPod web UI showing an episode with its ad segments marked';
// prepare-landing writes videos.json; the poster exists only when the demo video does
export const hasSocialImage = (videos) => videos.some((v) => v.name === 'demo');
