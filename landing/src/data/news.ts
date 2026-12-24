import { DOCS_SITE } from '../../../shared/social.mjs';

// Newest first. Each line restates the MinusPod README or docs page it links.
export const news = [
  { title: 'Native Mac app', text: 'MinusPod runs natively on Apple silicon as a Mac app, without Docker.', href: '/#mac-app' },
  { title: 'New model benchmark', text: 'New models tested, among them Claude Opus 5.6, GPT-6, Gemini 4 and Jev, each scored on accuracy, cost and speed.', href: `${DOCS_SITE}/benchmarks/llm/results/` },
  { title: 'Culvert feed relay (Beta)', text: 'One setting gives a server with no inbound access a public feed address, for apps such as Pocket Casts, Overcast and Castro.', href: `${DOCS_SITE}/culvert/` },
  { title: 'AdSieve crowdsourced patterns (Beta)', text: 'Ad patterns are crowdsourced across MinusPod instances, so a known ad is cut without an LLM call.', href: `${DOCS_SITE}/adsieve/` },
];
