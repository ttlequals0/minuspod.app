export const REPO = 'ttlequals0/MinusPod';
export const REPO_URL = `https://github.com/${REPO}`;
// maintainer material under docs/ that the docs site leaves out
export const REPO_ONLY = ['specs', 'videos', 'CONTRIBUTING.md', 'releasing.md', 'demo-changelog.md', 'admin-dashboard.md'];

// 537 -> "537", 1234 -> "1.2K"
const compact = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const formatCount = (n) => compact.format(n);
