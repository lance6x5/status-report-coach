/** Saved-report helpers: ordering, titles, and "Start from last week's report". */
import { toPlainText } from './format.js';

export function sortReports(list) {
  return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
}

export function reportTitle(rec) {
  const o = rec?.options || {};
  const name = o.project || 'Untitled project';
  return o.period ? `${name} - ${o.period}` : name;
}

export function formatDate(ms, opts = { dateStyle: 'medium' }) {
  if (!ms) return '';
  try {
    return new Date(ms).toLocaleDateString(undefined, opts);
  } catch {
    return new Date(ms).toISOString().slice(0, 10);
  }
}

/**
 * Seed a new draft from a saved report: same project, audience, tone, length
 * and template; the period is cleared; the notes start with last report's
 * content (as plain text) so the author can update what changed.
 */
export function seedFromReport(rec, template) {
  const o = rec.options || {};
  const last = toPlainText(rec.report, {}, template).trim().split('\n').slice(1).join('\n').trim();
  const when = formatDate(rec.updatedAt);
  const notes = [
    `From last report${when ? ` (${when})` : ''}. Update what changed, delete what's finished:`,
    last,
    '',
    'New this period:',
    '- ',
  ].join('\n');
  return {
    options: { ...o, period: '' },
    templateId: rec.templateId,
    notes,
  };
}
