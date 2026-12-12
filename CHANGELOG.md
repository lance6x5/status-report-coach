# Changelog

All notable changes to Statuscraft (repo: `status-report-coach`) are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

## [1.1.0] - 2026-12-11

### Changed
- New look: the forecast desk. Project health now reads like a TV weather report. Green, Amber and Red appear as Sunny (on track), Cloudy (at risk) and Storm (blocked), always with a weather symbol and words, in the editor, the saved-reports list and the preview. Copied and exported reports still say Green, Amber and Red.
- Forecast blue, sun yellow, storm slate and crisp white, with a matching dark theme (the late-night bulletin). Isobar contour lines run behind the header and the empty screens. Headings use Encode Sans Expanded and the interface uses Encode Sans, both bundled with the app (nothing is downloaded).
- Your notes come first: the notes box now sits at the top of the Write page, with report details (project, period, audience) and style (tone, length, status, template) grouped below it. Tone and length are one-tap choices instead of drop-downs.
- Clearer next step: without an AI key, "Copy prompt" and "Paste AI reply" are the main buttons; with a key, "Generate report…" is. The other paths stay one click away.
- The overall status is now four labelled choices (On track, At risk, Blocked, Not set) beside a large weather symbol, with the AI's suggestion right under it.
- Bullet tools use drawn icons with 44px touch targets and stay quiet until you point at or tab into a bullet, so the report reads like a report. A new bullet gets the cursor straight away.
- Friendlier empty states: the report panel explains the three steps and the forecast symbols and offers sample notes; an empty saved-reports list says what will appear there.
- On phones the menu scrolls sideways in one row instead of wrapping, and the report view buttons collapse to icons.
- New app icon and logo: a sun behind a cloud that carries two report lines.

### Added
- Outlook strip: the next five dated milestones found in your report ("Dry run on Dec 14", "Decision needed by Friday"), each with its weekday, how far away it is and a forecast taken from its wording. Worked out on your device.
- Preview: a read-only bulletin view of the finished report, with the forecast, the one-line summary as a caption, every section and the outlook, so you can check it before copying.
- Copy with formatting: copies the report as rich text with real headings and bullet lists for Outlook, Teams and Word (plain text is included for apps that don't take formatting).
- Ctrl+Enter (Cmd+Enter on Mac) in the notes box generates the report, or copies the prompt when no key is set.
- Unit tests for date finding, the outlook, the status wording check and the formatted copy.


## [1.0.1] - 2026-12-02

### Security
- Fixed GHSA-g3hv-75wg-m249 (minimatch, build tooling only): the precache glob used by vite-plugin-pwa / workbox-build now resolves to glob 14.0.7 with minimatch 11.0.10 via npm `overrides` (glob 11 does not work with minimatch 11, so glob itself is lifted).
- The glob upgrade also clears GHSA-3g3m-2fjr-6pw4 (glob) and GHSA-ghv9-86vm-4v8m (cross-spawn, no longer installed); `npm audit` reports 0 vulnerabilities.
- Build tooling floors raised to vite ^7.3.8 and vite-plugin-pwa ^1.3.0. No runtime dependency changes; nothing in the shipped app changes apart from the version number.

## [1.0.0] - 2026-11-27

### Added
- Status report coach: paste rough notes with optional project, reporting period, overall status (Green/Amber/Red) and audience, and get an outcome-first report with Overall Status, Highlights, Lowlights, Risks & Mitigations, Asks/Decisions Needed and Next Steps.
- Tone (Executive, Team, Partner) and length (Brief, Standard, Detailed) controls, AI RAG suggestion with rationale, and an on-device quick RAG check.
- "Improve this bullet" with 2 to 3 alternative phrasings; editable, movable and deletable bullets; side-by-side view of original notes and report.
- Copy as plain text for Outlook, Teams and Word (no markdown symbols), copy as a tab-separated table for Excel and email, and Markdown export.
- Editable report templates (section names, order, guidance, rules) with three built-ins; save, duplicate, import and export as JSON.
- Saved reports in the browser and "Start from last week's report".
- No-key fallback: "Copy prompt" for any AI chat tool and "Paste AI reply" to turn the answer into an editable report.
- Bring-your-own-key AI calls (Anthropic, OpenAI, Gemini, OpenRouter, local Ollama), reusing Promptvault's provider code: memory-only keys by default, opt-in remember per provider, Forget key / Forget all, masked keys, per-provider key isolation, Refresh models and custom model ids. Every request shows exactly what will be sent first, and streams with a Stop button.
- Persistent safety banner and a "Redact names" helper that swaps names and emails for placeholders before sending, with a local "Put real names back".
- JSON backup export/import (merge or replace) and "Reset all data" with confirmation.
- Branding: Statuscraft logo (a report card with RAG status dots), favicon, PWA icons (192, 512, maskable, Apple touch) and a teal and ember palette for light and dark mode.
- Installable, offline-capable PWA with an "Install app" button in the header (shown only when the browser can install it; iPhone and iPad get Add to Home Screen steps).
- Strict production Content Security Policy: connect-src allows only the site, the four provider APIs, a local Ollama server and the visit counter.
- In-app Feedback menu that opens pre-filled GitHub issue forms (bug report and feature request), plus CONTRIBUTING.md with the triage flow.
- Anonymous visit counter in the footer via [Abacus](https://github.com/JasonLovesDoggo/abacus): one hit per session, never sends notes, reports, names or keys. Skipped on localhost and when Do Not Track or Global Privacy Control is on.
- Studio credit in the footer (Silverlight DevTech mark, copyright, license link, "More apps" link to https://lance6x5.github.io/), `LICENSE.md` (PolyForm Noncommercial 1.0.0), and README License and Trademarks sections.
- Unit tests for providers and key isolation, prompt assembly, reply parsing (JSON and plain text), plain-text / TSV / Markdown output, redaction, the RAG check, templates, backups, the send preview, feedback URLs and the visit counter.

[Unreleased]: https://github.com/lance6x5/status-report-coach/compare/v1.1.0...HEAD
[1.1.0]: https://github.com/lance6x5/status-report-coach/compare/v1.0.1...v1.1.0
[1.0.1]: https://github.com/lance6x5/status-report-coach/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/lance6x5/status-report-coach/releases/tag/v1.0.0
