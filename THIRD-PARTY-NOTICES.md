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

No font files are bundled and no font CDN is used: the UI uses system font stacks.

## AI models

Statuscraft does not bundle, download or run any AI model. When you choose to send a request, it goes to the AI provider you picked (Anthropic, OpenAI, Google Gemini, OpenRouter, or a local Ollama server) using your own API key, under that provider's terms.

## Services

- [Abacus](https://github.com/JasonLovesDoggo/abacus) (open source) hosts the anonymous visit counter. See "Privacy & analytics" in the README.
