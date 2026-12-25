import stats from '../../../shared/generated/repo-stats.json';
import { REPO_URL } from '../../../shared/repo.mjs';

export interface ReleaseInfo {
  tag: string;
  version: string;
  url: string;
  macDownloadUrl: string | null;
}

export const release = (stats as { release?: ReleaseInfo | null }).release ?? null;
export const macDownloadUrl = release?.macDownloadUrl ?? release?.url ?? `${REPO_URL}/releases/latest`;
