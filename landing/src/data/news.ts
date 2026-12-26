import { DOCS_SITE } from '../../../shared/social.mjs';

// Newest first. Each line restates the MinusPod README or docs page it links.
export const news = [
  { title: 'Native Mac app', text: 'Runs natively on Apple silicon without Docker, with BYOK or your own LLM provider.', href: '/#mac-app' },
  { title: 'Updated model benchmark', text: 'Tests Claude Opus 5.6, GPT-6, Gemini 4, Jev and other models on accuracy, cost and speed.', href: `${DOCS_SITE}/benchmarks/llm/results/` },
  { title: 'Culvert feed relay (Beta)', text: 'One setting gives a server with no inbound access a public feed address, for apps such as Pocket Casts, Overcast and Castro.', href: `${DOCS_SITE}/culvert/` },
  { title: 'AdSieve crowdsourced patterns (Beta)', text: 'Ad patterns are crowdsourced across MinusPod instances, so a known ad is cut without an LLM call.', href: `${DOCS_SITE}/adsieve/` },
];
