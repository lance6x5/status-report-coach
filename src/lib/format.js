/**
 * Output formats for a report:
 *   toPlainText - for Outlook, Teams and Word: no markdown symbols at all
 *   toTsv       - a tab-separated table that pastes into Excel (and email) as cells
 *   toMarkdown  - the "Export Markdown" file
 */
import { cleanBullet } from './report.js';

const BULLET = '•'; // "•" is a typographic bullet, not a markdown symbol

/** Remove anything that would show up as markdown in a plain-text paste. */
export function plain(text) {
  // cleanBullet already removed leading bullet markers, headings, bold/italic and code spans.
  // Here: drop any stray * and backticks, underscores that aren't inside a word (snake_case stays),
  // headings that start the text, and | table pipes. "#123" ticket numbers are kept.
  return cleanBullet(text)
    .replace(/[*`]/g, '')
    .replace(/(^|\W)_+|_+(?=\W|$)/g, '$1')
    .replace(/^#+\s+/, '')
    .replace(/\s*\|\s*/g, ' / ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

function headerLines(meta) {
  const lines = [];
  const title = meta.project ? `${plain(meta.project)} status report` : 'Status report';
  lines.push(title);
  if (meta.period) lines.push(`Reporting period: ${plain(meta.period)}`);
  if (meta.audience) lines.push(`Audience: ${plain(meta.audience)}`);
  return lines;
}

function overallLine(report, template) {
  const name = template?.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  const st = report.overall?.status;
  const sum = plain(report.overall?.summary || '');
  if (!st && !sum) return '';
  return `${plain(name)}: ${[st, sum].filter(Boolean).join(' - ')}`;
}

/**
 * Plain text for email/chat/docs. Section names on their own line, "• " bullets,
 * blank lines between sections. No #, *, _, backticks or | tables.
 */
export function toPlainText(report, meta = {}, template, { includeRag = false } = {}) {
  const out = [...headerLines(meta)];
  const overall = overallLine(report, template);
  if (overall) out.push('', overall);
  for (const s of report.sections || []) {
    const bullets = s.bullets.map((b) => plain(b.text)).filter(Boolean);
    if (!bullets.length) continue;
    out.push('', plain(s.name));
    for (const b of bullets) out.push(`${BULLET} ${b}`);
  }
  if (includeRag && report.rag) out.push('', `Suggested RAG: ${report.rag.suggested} - ${plain(report.rag.rationale)}`);
  return `${out.join('\n')}\n`;
}

/** One table cell: no tabs or line breaks, and never starts like a spreadsheet formula. */
export function tsvCell(v) {
  const s = String(v ?? '').replace(/[\t\r\n]+/g, ' ').trim();
  return /^[=+\-@]/.test(s) ? `'${s}` : s;
}

/**
 * Two-column tab-separated table (Section, Item). Pastes into Excel as cells,
 * and into Outlook as aligned text.
 */
export function toTsv(report, meta = {}, template) {
  const rows = [['Section', 'Item']];
  if (meta.project) rows.push(['Project', plain(meta.project)]);
  if (meta.period) rows.push(['Reporting period', plain(meta.period)]);
  if (meta.audience) rows.push(['Audience', plain(meta.audience)]);
  const name = template?.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  const overall = [report.overall?.status, plain(report.overall?.summary || '')].filter(Boolean).join(' - ');
  if (overall) rows.push([plain(name), overall]);
  for (const s of report.sections || []) {
    for (const b of s.bullets) {
      const t = plain(b.text);
      if (t) rows.push([plain(s.name), t]);
    }
  }
  return `${rows.map((r) => r.map(tsvCell).join('\t')).join('\n')}\n`;
}

/** Escape characters that would change meaning inside a markdown bullet. */
function md(text) {
  return cleanBullet(text).replace(/([\\`*_[\]<>|])/g, '\\$1');
}

export function toMarkdown(report, meta = {}, template) {
  const out = [`# ${meta.project ? `${md(meta.project)} status report` : 'Status report'}`, ''];
  if (meta.period) out.push(`**Reporting period:** ${md(meta.period)}  `);
  if (meta.audience) out.push(`**Audience:** ${md(meta.audience)}  `);
  const name = template?.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  if (report.overall?.status || report.overall?.summary) {
    out.push(`**${md(name)}:** ${[report.overall.status, md(report.overall.summary || '')].filter(Boolean).join(' - ')}`);
  }
  for (const s of report.sections || []) {
    const bullets = s.bullets.map((b) => md(b.text)).filter(Boolean);
    if (!bullets.length) continue;
    out.push('', `## ${md(s.name)}`, '');
    for (const b of bullets) out.push(`- ${b}`);
  }
  if (report.rag) out.push('', `_Suggested RAG: ${report.rag.suggested} - ${md(report.rag.rationale)}_`);
  return `${out.join('\n').replace(/\n{3,}/g, '\n\n')}\n`;
}

/** Safe file name for downloads, e.g. "phoenix-status-2026-11-27.md". */
export function fileName(meta = {}, ext = 'md', date = new Date()) {
  const slug = String(meta.project || 'status-report')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 40) || 'status-report';
  const d = date.toISOString().slice(0, 10);
  return `${slug}-${d}.${ext}`;
}

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/**
 * Simple HTML for "Copy with formatting": pastes into Outlook, Teams and Word as
 * real headings and bullet lists. Same content as toPlainText (empty sections are
 * skipped); every value is escaped and only inline styles that email clients keep are used.
 */
export function toHtml(report, meta = {}, template) {
  const font = 'font-family:Segoe UI,Arial,sans-serif;';
  const out = [`<div style="${font}font-size:11pt;color:#1b2533">`];
  const title = meta.project ? `${plain(meta.project)} status report` : 'Status report';
  out.push(`<p style="margin:0 0 4pt;font-size:14pt;font-weight:bold">${esc(title)}</p>`);
  const facts = [];
  if (meta.period) facts.push(`Reporting period: ${esc(plain(meta.period))}`);
  if (meta.audience) facts.push(`Audience: ${esc(plain(meta.audience))}`);
  if (facts.length) out.push(`<p style="margin:0 0 8pt;color:#4b5c70">${facts.join('<br>')}</p>`);
  const name = template?.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  const st = report.overall?.status;
  const sum = plain(report.overall?.summary || '');
  if (st || sum) {
    out.push(`<p style="margin:0 0 8pt"><b>${esc(plain(name))}:</b> ${esc([st, sum].filter(Boolean).join(' - '))}</p>`);
  }
  for (const s of report.sections || []) {
    const bullets = s.bullets.map((b) => plain(b.text)).filter(Boolean);
    if (!bullets.length) continue;
    out.push(`<p style="margin:10pt 0 2pt;font-weight:bold">${esc(plain(s.name))}</p>`);
    out.push(`<ul style="margin:0 0 0 18pt;padding:0">${bullets.map((b) => `<li>${esc(b)}</li>`).join('')}</ul>`);
  }
  out.push('</div>');
  return out.join('\n');
}
