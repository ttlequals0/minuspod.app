import { DOCS_SITE } from '../../../shared/social.mjs';

// Answers restate the MinusPod README and docs; `more` links the page with the detail.
export const faq = [
  {
    q: 'What is MinusPod?',
    a: 'MinusPod is a self-hosted server that removes ads from podcasts and YouTube shows. You give it an RSS feed, playlist or channel, and it serves a new feed with the ads cut out.',
    more: { label: 'How it works', href: `${DOCS_SITE}/how-it-works/` },
  },
  {
    q: 'Which podcast apps does it work with?',
    a: 'Any podcast app that can subscribe to a feed by URL. Apps that fetch feeds on your device, such as AntennaPod, work with a home network or VPN address. Apps that fetch from their own servers, such as Pocket Casts, Overcast and Castro, need a feed address reachable from the internet. Spotify and Amazon Music cannot follow a feed by URL.',
    more: { label: 'Local access', href: `${DOCS_SITE}/security-and-storage/#local-access` },
  },
  {
    q: 'Do I need a GPU?',
    a: 'No. An NVIDIA GPU speeds up local transcription, but the CPU image runs on amd64 and arm64 hosts without one. Transcription can also go to a remote API.',
    more: { label: 'Installation', href: `${DOCS_SITE}/installation/` },
  },
  {
    q: 'Do I need an LLM or an API key?',
    a: 'MinusPod is built to find ads with an LLM, so plan on a provider: a hosted API or a local Ollama model. Without one, it cuts only ads it already knows.',
    more: { label: 'Running without an LLM', href: `${DOCS_SITE}/llm-providers/#running-without-an-llm` },
  },
  {
    q: 'Which LLM providers can I use?',
    a: 'Anthropic, OpenRouter, Ollama, System One, or any OpenAI-compatible endpoint. You can switch providers while the server runs and set a different model for each stage.',
    more: { label: 'LLM providers', href: `${DOCS_SITE}/llm-providers/` },
  },
  {
    q: 'Does it work with YouTube?',
    a: 'Yes. MinusPod turns a YouTube playlist or channel into a podcast feed. The audio comes through yt-dlp and community SponsorBlock marks decide the cuts. The feature is off by default.',
    more: { label: 'YouTube feeds', href: `${DOCS_SITE}/youtube-feeds/` },
  },
  {
    q: 'Does it catch every ad?',
    a: 'No. A cut can miss part of an ad, or take a few seconds of the show beside one. A cut that trips a hold rule stays in the audio until you approve it.',
    more: { label: 'Limitations', href: `${DOCS_SITE}/limitations/` },
  },
  {
    q: 'What if it misses an ad or cuts part of the show?',
    a: 'For a missed ad, use Add ad on the episode page. It creates a pattern that matches later episodes. For a wrong cut, press Not ad and then Recut now, which needs the retained original audio.',
    more: { label: 'Troubleshooting', href: `${DOCS_SITE}/troubleshooting/` },
  },
  {
    q: 'What does it cost?',
    a: 'MinusPod is free and MIT licensed. You pay your LLM provider if you choose a paid one. Local transcription and a local Ollama model run on your own hardware.',
    more: { label: 'LLM pricing', href: `${DOCS_SITE}/llm-providers/#llm-pricing` },
  },
  {
    q: 'Can I try it before installing?',
    a: 'Yes. The hosted demo is a read-only copy of the web UI that runs on recorded data.',
    more: { label: 'Open the demo', href: 'https://demo.minuspod.app/' },
  },
];
