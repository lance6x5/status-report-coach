# Third-party notices

Statuscraft's own code, logo, icons, templates and prompts are original works of Silverlight DevTech (see [LICENSE.md](LICENSE.md)).
The bring-your-own-key provider code (`src/lib/providers/`, `src/lib/keyStore.js`, `src/lib/settings.js` and the settings / model-picker components) is reused from [Promptvault](https://github.com/lance6x5/prompt-library), also by Silverlight DevTech under the same license.

## Runtime dependencies (bundled into the built app)

| Package | License |
| --- | --- |
| [react](https://github.com/facebook/react) | MIT |
| [react-dom](https://github.com/facebook/react) | MIT |
| [workbox](https://github.com/GoogleChrome/workbox) (service worker, via vite-plugin-pwa) | MIT |

## Build-time tools (not shipped)

vite (MIT), @vitejs/plugin-react (MIT), vite-plugin-pwa (MIT), vitest (MIT).

## Fonts

Two type families are self-hosted in `src/fonts/` (latin subset, woff2, taken from the @fontsource 5.x packages) and bundled into the app; no font CDN is used.
Both are licensed under the [SIL Open Font License 1.1](https://openfontlicense.org/) (Copyright 2012-2020 The Encode Project Authors, Reserved Font Name "Encode Sans").

| File | Family, weight | SHA-256 |
| --- | --- | --- |
| encode-sans-latin-400-normal.woff2 | Encode Sans 400 | f4a2bace72868d363c2d8cfdd1ee86641c526d96fe0f7c52d7283e1cb228985f |
| encode-sans-latin-600-normal.woff2 | Encode Sans 600 | c3361d1e514703bd28305b6463711ee58c2b93ad15f501cb79cad76475d94b61 |
| encode-sans-expanded-latin-500-normal.woff2 | Encode Sans Expanded 500 | a52976df49cacd57158ac89fd4d1f8368fb9349e2d3fd00a6f38799b4b97de2f |
| encode-sans-expanded-latin-700-normal.woff2 | Encode Sans Expanded 700 | 67aab29b2580a2ee61e19eed37df380f6e455f32c283f36789c1759c5db4a555 |

## AI models

Statuscraft does not bundle, download or run any AI model. When you choose to send a request, it goes to the AI provider you picked (Anthropic, OpenAI, Google Gemini, OpenRouter, or a local Ollama server) using your own API key, under that provider's terms.

## Services

- [Abacus](https://github.com/JasonLovesDoggo/abacus) (open source) hosts the anonymous visit counter. See "Privacy & analytics" in the README.
