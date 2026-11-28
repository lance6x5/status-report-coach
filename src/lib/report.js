/**
 * The report model and the parsers that turn an AI reply into it.
 *
 * Report shape:
 *   {
 *     overall: { status: '' | 'Green' | 'Amber' | 'Red', summary: string },
 *     rag: null | { suggested: 'Green' | 'Amber' | 'Red', rationale: string },
 *     sections: [{ id, name, bullets: [{ id, text }] }]   // bullet sections only
 *   }
 * The template's "summary" section is stored in overall.summary.
 */
import { newId } from './id.js';
import { sectionId } from './templates.js';

export const BULLET_MAX = 1000;

/** 'amber' -> 'Amber'; 'Yellow' -> 'Amber'; anything else -> ''. */
export function normalizeStatus(v) {
  const s = String(v ?? '').trim().toLowerCase();
  if (s.startsWith('green')) return 'Green';
  if (s.startsWith('amber') || s.startsWith('yellow')) return 'Amber';
  if (s.startsWith('red')) return 'Red';
  return '';
}

/** Strip bullet markers and markdown so a bullet is plain text. */
export function cleanBullet(text) {
  return String(text ?? '')
    .replace(/\r/g, '')
    .replace(/\s*\n\s*/g, ' ')
    .replace(/^\s*(?:[-*+•·▪●◦–—]|\d{1,2}[.)])\s+/, '')
    .replace(/\[([^\]]+)\]\((https?:[^)\s]+)\)/g, '$1 ($2)')
    .replace(/(\*\*|__)(.+?)\1/g, '$2')
    .replace(/(^|[\s(])[*_]([^*_\s][^*_]*?)[*_](?=[\s).,;:!?]|$)/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/^#+\s*/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, BULLET_MAX);
}

export const bullet = (text) => ({ id: newId('b'), text: cleanBullet(text) });

/** An empty report laid out from a template (used for "Start blank report"). */
export function emptyReport(template, status = '') {
  return {
    overall: { status: normalizeStatus(status), summary: '' },
    rag: null,
    sections: template.sections.filter((s) => s.kind !== 'summary').map((s) => ({ id: s.id, name: s.name, bullets: [] })),
  };
}

const keyOf = (name) => String(name || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/**
 * Put raw sections ({ name, bullets: string[] }) into template order. Sections
 * the template doesn't know are kept, after the template's sections.
 */
export function arrangeSections(rawSections, template) {
  const wanted = template.sections.filter((s) => s.kind !== 'summary');
  const byKey = new Map();
  for (const raw of rawSections) {
    const k = keyOf(raw.name);
    if (!k) continue;
    const list = (raw.bullets || []).map(cleanBullet).filter(Boolean);
    if (byKey.has(k)) byKey.get(k).bullets.push(...list);
    else byKey.set(k, { name: String(raw.name).trim().slice(0, 80), bullets: list });
  }
  const taken = new Set();
  const out = [];
  for (const s of wanted) {
    const hit = byKey.get(keyOf(s.name)) || byKey.get(keyOf(s.id));
    byKey.delete(keyOf(s.name));
    byKey.delete(keyOf(s.id));
    taken.add(s.id);
    out.push({ id: s.id, name: s.name, bullets: (hit?.bullets || []).map(bullet) });
  }
  for (const extra of byKey.values()) {
    const id = sectionId(extra.name, taken);
    taken.add(id);
    out.push({ id, name: extra.name, bullets: extra.bullets.map(bullet) });
  }
  return out;
}

/** Find the first balanced JSON object in a reply (tolerates code fences and chatter). */
export function extractJson(text) {
  const s = String(text ?? '');
  const fenced = s.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidates = fenced ? [fenced[1], s] : [s];
  for (const c of candidates) {
    const start = c.indexOf('{');
    if (start === -1) continue;
    let depth = 0;
    let inStr = false;
    let esc = false;
    for (let i = start; i < c.length; i++) {
      const ch = c[i];
      if (inStr) {
        if (esc) esc = false;
        else if (ch === '\\') esc = true;
        else if (ch === '"') inStr = false;
        continue;
      }
      if (ch === '"') inStr = true;
      else if (ch === '{') depth++;
      else if (ch === '}' && --depth === 0) {
        try {
          return JSON.parse(c.slice(start, i + 1));
        } catch {
          break;
        }
      }
    }
  }
  return null;
}

/**
 * Validate a parsed JSON reply and turn it into a report.
 * Returns { ok: true, report } or { ok: false, error }.
 */
export function reportFromJson(json, template) {
  if (!json || typeof json !== 'object' || Array.isArray(json)) return { ok: false, error: 'The reply was not a JSON object.' };
  if (!Array.isArray(json.sections)) return { ok: false, error: 'The reply has no "sections" list.' };
  const rawSections = json.sections
    .filter((s) => s && typeof s === 'object')
    .map((s) => ({
      name: typeof s.name === 'string' ? s.name : '',
      bullets: Array.isArray(s.bullets) ? s.bullets.filter((b) => typeof b === 'string' || typeof b === 'number').map(String) : [],
    }));
  const overall = json.overall && typeof json.overall === 'object' ? json.overall : {};
  const ragIn = json.rag && typeof json.rag === 'object' ? json.rag : null;
  const suggested = normalizeStatus(ragIn?.suggested);
  return {
    ok: true,
    report: {
      overall: { status: normalizeStatus(overall.status), summary: cleanBullet(overall.summary) },
      rag: suggested ? { suggested, rationale: cleanBullet(ragIn.rationale) } : null,
      sections: arrangeSections(rawSections, template),
    },
  };
}

const RAG_LINE = /^\s*(?:suggested\s+rag(?:\s+status)?|rag\s+suggestion)\s*[:\-–—]\s*(green|amber|yellow|red)\b\s*[:\-–—,.]?\s*(.*)$/i;

/** Is this line a heading? Returns the heading text, or null. */
function headingOf(line, knownKeys) {
  const t = line.trim();
  if (!t) return null;
  const md = t.match(/^#{1,6}\s+(.+?)\s*#*$/);
  if (md) return cleanBullet(md[1]).replace(/:$/, '');
  const bold = t.match(/^(\*\*|__)(.+?)\1:?$/);
  if (bold) return bold[2].replace(/:$/, '').trim();
  const bare = t.replace(/:$/, '').trim();
  if (knownKeys.has(keyOf(bare))) return bare;
  // Short line ending with a colon and no bullet marker, e.g. "Key wins:".
  if (/^[^-*•·\d].{0,48}:$/.test(t) && !/[.!?]\s/.test(t)) return bare;
  return null;
}

/**
 * Parse a plain-text or markdown reply (e.g. pasted back from an AI chat tool)
 * into a report. Section headings are matched to the template by name.
 */
export function reportFromText(text, template) {
  const summarySec = template.sections.find((s) => s.kind === 'summary');
  const summaryKeys = new Set(['overallstatus', 'overall', 'status', 'summary', keyOf(summarySec?.name), keyOf(summarySec?.id)].filter(Boolean));
  const knownKeys = new Set(template.sections.flatMap((s) => [keyOf(s.name), keyOf(s.id)]));
  for (const k of summaryKeys) knownKeys.add(k);

  const report = { overall: { status: '', summary: '' }, rag: null, sections: [] };
  const raw = [];
  let current = null;
  let inSummary = false;

  for (const line of String(text ?? '').replace(/\r/g, '').split('\n')) {
    const t = line.trim();
    if (!t || /^(-{3,}|\*{3,}|_{3,})$/.test(t)) continue;

    const rag = t.replace(/^[*_#\s]+|[*_]+$/g, '').match(RAG_LINE);
    if (rag) {
      report.rag = { suggested: normalizeStatus(rag[1]), rationale: cleanBullet(rag[2]) };
      continue;
    }

    // "Overall Status: Amber - text" on one line.
    const inline = t.replace(/^[*_#\s]+/, '').match(/^([^:]{2,40}):\s*(?:\*\*)?\s*(.+)$/);
    if (inline && summaryKeys.has(keyOf(inline[1])) && !report.overall.summary) {
      const body = cleanBullet(inline[2]);
      const st = body.match(/^(green|amber|yellow|red)\b\s*[-–—:,.]?\s*(.*)$/i);
      report.overall.status = st ? normalizeStatus(st[1]) : '';
      report.overall.summary = st ? st[2] : body;
      current = null;
      inSummary = false;
      continue;
    }

    const h = headingOf(t, knownKeys);
    if (h !== null) {
      if (summaryKeys.has(keyOf(h))) {
        inSummary = true;
        current = null;
      } else {
        inSummary = false;
        current = { name: h, bullets: [] };
        raw.push(current);
      }
      continue;
    }

    if (inSummary && !report.overall.summary) {
      const body = cleanBullet(t);
      const st = body.match(/^(green|amber|yellow|red)\b\s*[-–—:,.]?\s*(.*)$/i);
      if (st) {
        report.overall.status = normalizeStatus(st[1]);
        report.overall.summary = st[2];
      } else report.overall.summary = body;
      continue;
    }
    if (!current) {
      // Text before any heading: treat as the summary if we don't have one yet.
      if (!report.overall.summary) report.overall.summary = cleanBullet(t);
      continue;
    }
    const isBullet = /^\s*(?:[-*+•·▪●◦–—]|\d{1,2}[.)])\s+/.test(line);
    if (!isBullet && current.bullets.length && /^\s{2,}\S/.test(line)) {
      current.bullets[current.bullets.length - 1] += ` ${t}`; // wrapped continuation line
    } else current.bullets.push(t);
  }

  report.sections = arrangeSections(raw, template);
  return report;
}

/**
 * Parse whatever the model returned: JSON first, then plain text.
 * Returns { report, via: 'json' | 'text', error? }.
 */
export function parseReply(text, template) {
  const json = extractJson(text);
  if (json) {
    const r = reportFromJson(json, template);
    if (r.ok) return { report: r.report, via: 'json' };
  }
  const report = reportFromText(text, template);
  const empty = !report.overall.summary && report.sections.every((s) => !s.bullets.length);
  return empty ? { report, via: 'text', error: 'Could not find any report sections in the reply.' } : { report, via: 'text' };
}

/** Parse the "Improve this bullet" reply into up to 3 alternatives. */
export function parseAlternatives(text) {
  const json = extractJson(text);
  let list = [];
  if (json && Array.isArray(json.alternatives)) list = json.alternatives.filter((a) => typeof a === 'string');
  else {
    const arr = String(text ?? '').match(/\[[\s\S]*\]/);
    if (arr) {
      try {
        const parsed = JSON.parse(arr[0]);
        if (Array.isArray(parsed)) list = parsed.filter((a) => typeof a === 'string');
      } catch {
        /* fall through to line parsing */
      }
    }
    if (!list.length) list = String(text ?? '').split('\n').filter((l) => /^\s*(?:\d{1,2}[.)]|[-*•])\s+\S/.test(l));
  }
  const seen = new Set();
  return list
    .map(cleanBullet)
    .filter((a) => a && !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()))
    .slice(0, 3);
}

/** Validate a stored/imported report (used by backups). */
export function normalizeReport(r) {
  if (!r || typeof r !== 'object') return null;
  const sections = (Array.isArray(r.sections) ? r.sections : [])
    .filter((s) => s && typeof s === 'object' && String(s.name || '').trim())
    .slice(0, 20)
    .map((s) => ({
      id: typeof s.id === 'string' && s.id ? s.id.slice(0, 60) : newId('s'),
      name: String(s.name).trim().slice(0, 80),
      bullets: (Array.isArray(s.bullets) ? s.bullets : [])
        .slice(0, 50)
        .map((b) => (typeof b === 'string' ? bullet(b) : b && typeof b.text === 'string' ? { id: typeof b.id === 'string' ? b.id : newId('b'), text: cleanBullet(b.text) } : null))
        .filter((b) => b && b.text),
    }));
  const overall = r.overall && typeof r.overall === 'object' ? r.overall : {};
  const suggested = normalizeStatus(r.rag?.suggested);
  return {
    overall: { status: normalizeStatus(overall.status), summary: cleanBullet(overall.summary) },
    rag: suggested ? { suggested, rationale: cleanBullet(r.rag.rationale) } : null,
    sections,
  };
}

/** True when a report has no content at all. */
export function isEmptyReport(r) {
  return !r || (!r.overall?.summary && (r.sections || []).every((s) => !s.bullets.length));
}
