/**
 * JSON export / import of everything the user owns: saved reports and custom
 * templates. API keys and app settings are never included.
 */
import { normalizeReport } from './report.js';
import { BUILT_IN_TEMPLATES, normalizeTemplate } from './templates.js';
import { normalizeOptions } from './prompt.js';
import { newId } from './id.js';

export const BACKUP_APP = 'statuscraft';
export const BACKUP_VERSION = 1;
export const MAX_REPORTS = 2000;
const BUILT_IN_IDS = new Set(BUILT_IN_TEMPLATES.map((t) => t.id));

/** Clean one saved report record. Returns null if it is unusable. */
export function normalizeSaved(rec) {
  if (!rec || typeof rec !== 'object') return null;
  const report = normalizeReport(rec.report);
  if (!report) return null;
  const now = Date.now();
  const num = (v, d) => (Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : d);
  const createdAt = num(rec.createdAt, now);
  return {
    id: typeof rec.id === 'string' && rec.id ? rec.id.slice(0, 60) : newId('r'),
    createdAt,
    updatedAt: num(rec.updatedAt, createdAt),
    options: normalizeOptions(rec.options),
    templateId: typeof rec.templateId === 'string' ? rec.templateId.slice(0, 60) : '',
    notes: String(rec.notes ?? '').slice(0, 20000),
    report,
  };
}

export function buildBackup({ reports, templates }, now = new Date()) {
  return {
    app: BACKUP_APP,
    version: BACKUP_VERSION,
    exportedAt: now.toISOString(),
    reports,
    templates: templates.filter((t) => !t.builtIn),
  };
}

/**
 * Validate a parsed backup file.
 * Returns { ok: true, reports, templates, skipped } or { ok: false, error }.
 */
export function parseBackup(json) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { ok: false, error: 'This is not a Statuscraft backup file.' };
  if (json.app !== BACKUP_APP) return { ok: false, error: 'This file was not exported from Statuscraft.' };
  if (typeof json.version !== 'number' || json.version > BACKUP_VERSION) {
    return { ok: false, error: 'This backup was made by a newer version of Statuscraft. Update the app and try again.' };
  }
  let skipped = 0;
  const reports = [];
  for (const r of (Array.isArray(json.reports) ? json.reports : []).slice(0, MAX_REPORTS)) {
    const n = normalizeSaved(r);
    if (n) reports.push(n);
    else skipped++;
  }
  const templates = [];
  for (const t of Array.isArray(json.templates) ? json.templates : []) {
    const r = normalizeTemplate({ ...t, builtIn: false });
    if (!r.ok) skipped++;
    // A custom template may never take a built-in's id.
    else templates.push(BUILT_IN_IDS.has(r.template.id) ? { ...r.template, id: newId('tpl') } : r.template);
  }
  return { ok: true, reports, templates, skipped };
}

/**
 * Merge imported items into existing ones. "merge" keeps existing items and
 * adds/overwrites by id; "replace" uses only the imported items.
 */
export function mergeById(existing, incoming, mode = 'merge') {
  if (mode === 'replace') return [...incoming];
  const map = new Map(existing.map((x) => [x.id, x]));
  for (const x of incoming) map.set(x.id, x);
  return [...map.values()];
}
