<p align="center"><img src="public/logo.svg" alt="Statuscraft logo" width="460"></p>

# Statuscraft

**Rough notes in. Clear status out.**

![Visits](https://abacus.jasoncameron.dev/get/lance6x5.github.io/status-report-coach/shield)

A **Silverlight DevTech** project · © 2026 Silverlight DevTech. Source-available under the [PolyForm Noncommercial License 1.0.0](LICENSE.md).

More apps: https://lance6x5.github.io/

Statuscraft (repo: `status-report-coach`) is a status report coach. Paste rough project notes, bullet fragments or meeting jottings, and it turns them into a clear, **outcome-first** status report: every bullet leads with the result or business impact, then the activity. It runs entirely in your browser (React + Vite) and is hosted on GitHub Pages. There is no backend and no account.

**Live app:** https://lance6x5.github.io/status-report-coach/

> **Safety:** Don't paste confidential or employer-restricted information. Follow your organization's AI policy. (The app shows this banner on every page.)

## Features

- **Input:** rough notes plus optional project name, reporting period, overall status (Green / Amber / Red) and audience. A "Try sample notes" button shows how it works.
- **Structured output:** Overall Status (one line), Highlights, Lowlights, Risks & Mitigations, Asks/Decisions Needed and Next Steps. Dates, owners and numbers are kept when present; the AI is told never to invent them.
- **Controls:** audience tone (Executive, Team, Partner) and length (Brief, Standard, Detailed).
- **Status as a forecast:** Green / Amber / Red are shown as Sunny (on track), Cloudy (at risk) and Storm (blocked), always with a weather symbol and words. Copied and exported reports keep the plain Green / Amber / Red wording.
- **RAG status suggestion** with a short rationale from the AI, plus an instant on-device "early forecast" (keyword based, with the notes that triggered it). Your own status choice always wins.
- **Outlook strip:** the next five dated milestones found in your report ("Dry run on Dec 14", "Decision by Friday"), each with a forecast from its wording. Read on your device.
- **Preview:** a read-only bulletin view of the finished report (forecast, summary caption, sections and outlook) to check it before you copy.
- **Improve this bullet:** per-bullet button that asks for 2 to 3 alternative phrasings; pick one to replace the bullet.
- **Compare with notes:** original notes next to the generated report. Every bullet is editable, movable and deletable, and you can add bullets.
- **Copy for Outlook / Teams / Word:** plain text with "•" bullets and **no markdown symbols** (no `#`, `*`, `_`, backticks or `|`).
- **Copy with formatting:** rich text with real headings and bullet lists for Outlook, Teams and Word (plain text is included as a fallback).
- **Copy as table (Excel):** a tab-separated Section / Item table that pastes into Excel cells and email. Cells never start like a formula.
- **Export Markdown** (`.md` file).
- **Templates:** editable section names, order, guidance and writing rules. Three built-ins (Standard weekly, Executive one-pager, Team sprint update). Save, duplicate, import and export as JSON.
- **Saved reports** in your browser, and **"Start from last week's report"**, which pre-fills the notes with the most recent saved report so you only update what changed.
- **No-key fallback:** **Copy prompt** builds the full instruction prompt plus your notes for any AI chat tool; **Paste AI reply** turns the answer (plain text, markdown or JSON) back into an editable report.
- **Redact names:** finds email addresses, @mentions, names you list and likely person names, lets you review them, and swaps them for placeholders like `[NAME 1]` and `[EMAIL 1]` before anything is sent. After generating, **Put real names back** restores them on your device. The mapping is kept in memory only.
- **Your data:** JSON backup export / import (merge or replace) of saved reports and custom templates, and "Reset all data" with a typed confirmation.
- **Install app** button (when your browser supports installing), installable offline-capable PWA, light and dark mode (the dark one is the "late-night bulletin"), mobile-first layout that works at 375px, labelled and keyboard-navigable controls with visible focus, 44px touch targets, and Ctrl+Enter (Cmd+Enter on Mac) in the notes to generate or copy the prompt. Self-hosted Encode Sans and Encode Sans Expanded fonts; no font CDN.

## Bring your own key (BYOK)

Statuscraft can call an AI model directly from your browser using **your own API key**. Supported providers (the provider code is shared with [Promptvault](https://lance6x5.github.io/prompt-library/)):

| Provider | Requests go to | Default model |
| --- | --- | --- |
| Anthropic (Claude) | `api.anthropic.com` | `claude-sonnet-5-5` |
| OpenAI (GPT) | `api.openai.com` | `gpt-6.2-sol` |
| Google Gemini | `generativelanguage.googleapis.com` | `gemini-3.8-flash` |
| OpenRouter (Llama, Mistral, DeepSeek, Qwen…) | `openrouter.ai` | `openrouter/auto` |
| Ollama (local, no key) | `localhost:11434` | `llama3.2` |

- Use **Refresh models** in AI settings to load the live model list for your key, or type a custom model id. Max tokens is adjustable (default 2048).
- **Before every request** a preview shows exactly what will be sent: destination host, model, masked key, the instructions (system message), your text (user message) and the raw request body. Nothing is sent until you press **Send**.
- Responses stream in, with a **Stop** button.
- Errors are explained clearly: invalid key, rate limit, quota exceeded, model not found, provider overloaded, network failure.
- Ollama runs models on your own computer. Start it with `OLLAMA_ORIGINS=https://lance6x5.github.io ollama serve` so the browser may connect.
- Statuscraft does not download or run any AI model itself, and no model weights are involved.

## Security

- **Keys are yours and stay in your browser.** By default a key is kept in memory only and cleared when the tab closes. "Remember on this device" is opt-in per provider and stores the key in `localStorage`, with a warning that anyone with access to the browser (including extensions) could read it. **Forget key** and **Forget all keys** remove them. Keys are shown masked (last 4 characters only).
- **Each key is only ever sent to its own provider's API host.** A unit test checks that every provider only contacts its documented host and never carries another provider's key.
- The Anthropic call uses the `anthropic-dangerous-direct-browser-access: true` header, which Anthropic requires for browser (CORS) requests. The risk is that a key used in browser code is visible to that browser; that is acceptable here only because the key is the user's own and is never shipped in the app.
- **Create a dedicated API key with a spending limit** for use in Statuscraft.
- **Never commit keys or secrets.** There are none in this repo (tests use obviously fake strings like `test-anthropic-not-real-aaaa`). `.gitignore` covers `.env` and `.env.*`.
- The production **Content Security Policy** limits network connections (`connect-src`) to exactly: the site itself, the four provider API hosts, a local Ollama server (`http://localhost:11434`, `http://127.0.0.1:11434`) and the anonymous visit counter (`https://abacus.jasoncameron.dev`). No wildcards. Scripts load only from the site itself.
- Backups never contain API keys or settings.

## Privacy & analytics

Your notes, reports and templates are stored only in your browser (IndexedDB and localStorage). They leave your device **only when you press Send**, and then only to the AI provider you chose, exactly as shown in the preview. Copy prompt, Paste AI reply, Redact names and the quick RAG check run entirely on your device.

The only other outside request is an anonymous visit counter, shown in the app footer:

- One anonymous page-load count per browser session, via the open-source [Abacus](https://github.com/JasonLovesDoggo/abacus) counter. Later loads in the same session only read the total.
- The request is always the same fixed URL (`/hit/lance6x5.github.io/status-report-coach`). It **never** includes notes, reports, names or keys. It is sent without cookies or credentials and with `referrerPolicy: no-referrer`.
- No cookies and no personal data are stored. [Do Not Track](https://developer.mozilla.org/docs/Web/HTTP/Headers/DNT) and [Global Privacy Control](https://globalprivacycontrol.org/) are respected (nothing is counted), and local development is never counted.
- Like any web request, the call reveals your IP address to the counter service.
- The count is approximate (it includes bots and is not unique visitors) and public (see the badge above).

## Feedback & issues

Found a bug or have an idea? Use the **Feedback** menu in the app footer, or go to the [Issues page](https://github.com/lance6x5/status-report-coach/issues):

- [Report a bug](https://github.com/lance6x5/status-report-coach/issues/new?template=bug_report.yml)
- [Request a feature](https://github.com/lance6x5/status-report-coach/issues/new?template=feature_request.yml)

The in-app links open a pre-filled GitHub issue form. They include only the app version and your browser, never your notes, reports or keys. A free GitHub account is required. See [CONTRIBUTING.md](CONTRIBUTING.md) for how issues are triaged.

## Versioning

Statuscraft follows [Semantic Versioning](https://semver.org/):

- **MAJOR**: a breaking data or schema change (e.g. saved reports, templates or backups need migration).
- **MINOR**: new features.
- **PATCH**: bug fixes.

The current version is shown in the app footer. All changes are listed in [CHANGELOG.md](CHANGELOG.md).

## Local development

```bash
npm install
npm run dev      # start the dev server at http://localhost:5173/status-report-coach/
npm test         # run the Vitest unit tests once
npm run build    # production build into dist/
npm run preview  # serve the production build locally
```

## Deployment (GitHub Pages)

`.github/workflows/deploy.yml` runs on every push to `main`, and you can also start it by hand (workflow_dispatch). It installs dependencies with `npm ci`, runs the tests, builds the app and deploys it using `actions/configure-pages`, `actions/upload-pages-artifact` and `actions/deploy-pages`.

**One-time setup:** Repo Settings → Pages → Source: **"GitHub Actions"**.

If you fork the repo under a different name, change `base` in `vite.config.js` (and `start_url`/`scope` in the PWA manifest) to `/<your-repo-name>/`.

## Project structure

```
src/
  lib/          pure logic: prompt (prompt assembly), report (parsing + validation), format
                (plain text / TSV / markdown / HTML), templates, redact, rag (quick check), outlook
                (dated milestones), history,
                backup, db (IndexedDB/localStorage), preview (what will be sent), settings,
                keyStore, csp, providers/ (Anthropic, OpenAI, Gemini, OpenRouter, Ollama),
                feedback, visits
  components/   React views: WritePage, ReportEditor, BroadcastView, Forecast (weather symbols,
                isobars, outlook strip), Icons, RedactPanel, SendPreview, Dialogs,
                ReportsPage, TemplatesPage, SettingsPage, ModelFields, DataPage, AboutPage,
                Header, Footer, FeedbackMenu, VisitCounter, StudioCredit
  fonts/        Encode Sans (400, 600) and Encode Sans Expanded (500, 700), latin woff2
  install.js    "Install app" button
  App.jsx       state + hash routing (#/, #/reports, #/templates, #/settings, #/data, #/about)
tests/          Vitest unit tests (providers + key isolation, prompt assembly, reply parsing,
                plain-text / TSV / markdown / HTML output, redaction, RAG check, outlook dates,
                templates, backups,
                send preview, feedback URLs, visit counter)
```

## License

Statuscraft is **source-available**, not open source in the OSI sense. It is licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE.md) (SPDX: `PolyForm-Noncommercial-1.0.0`).

- **Free for noncommercial use:** personal, educational, research, nonprofit and other noncommercial use is allowed under the license terms.
- **Commercial use needs a separate license:** this includes selling it, hosting it as a paid service, or using it inside a business product. Commercial licenses are available from Silverlight DevTech; to ask, open a [GitHub issue on this repo](https://github.com/lance6x5/status-report-coach/issues).
- **Redistribution:** anyone who shares a copy must keep [LICENSE.md](LICENSE.md) and its `Required Notice:` line.

Third-party dependencies keep their own licenses (see [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md)).

## Trademarks

Statuscraft and its logo are trademarks of Silverlight DevTech. The license covers the code only, not the names or logos, so forks must use a different name and logo.
