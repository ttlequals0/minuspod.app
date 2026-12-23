import { DOCS_SITE } from '../../../shared/social.mjs';

// Newest first. Each line restates the MinusPod README or docs page it links.
export const news = [
  {
    title: 'Mac app',
    text: 'MinusPod runs as an ordinary app on an Apple silicon Mac, with no Docker. Open it when you want episodes processed.',
    href: '/#mac-app',
  },
  {
    title: 'December 2026 benchmark',
    text: 'The LLM benchmark was rerun on 17 ad-bearing episodes, with accuracy, cost and latency for each model.',
    href: `${DOCS_SITE}/benchmarks/llm/results/`,
  },
  {
    title: 'Culvert feed relay (Beta)',
    text: 'One setting gives a server with no inbound access a public feed address, for apps such as Pocket Casts, Overcast and Castro.',
    href: `${DOCS_SITE}/culvert/`,
  },
  {
    title: 'AdSieve shared patterns (Beta)',
    text: 'Instances share the ad patterns they learn, so a repeat ad is caught without asking a model again.',
    href: `${DOCS_SITE}/adsieve/`,
  },
];
