/**
 * "Redact names" helper. Runs entirely on this device, before anything is sent.
 *
 * Finds email addresses, @mentions, names you list yourself, and likely
 * person names (e.g. "Priya Shah", "owner: Sam", "(Lee)"), and swaps them for
 * placeholders like [NAME 1] and [EMAIL 1]. The mapping stays in memory so the
 * real names can be put back into the finished report locally.
 *
 * Name detection is a heuristic: it will miss some names and flag some
 * non-names, which is why the UI shows every match for review first.
 */

const EMAIL_RE = /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g;
const MENTION_RE = /(^|[\s(,;])@([A-Za-z][\w.-]{1,40}[A-Za-z0-9])/g;
const WORD = "[A-Z](?:[a-z]+|['’][A-Z][a-z]+)(?:-[A-Z]?[a-z]+)?";
const FULL_NAME_RE = new RegExp(`\\b(${WORD}(?:\\s+(?:[A-Z]\\.\\s+)?${WORD}){1,2})\\b`, 'g');
const CUE_RE = new RegExp(
  `\\b(?:owner|owners|owned by|assigned to|assignee|with|by|from|ask|asked|cc|pm|lead|led by|thanks to|per|via|contact|reviewer|approver|sponsor)\\s*[:\\-]?\\s+(${WORD})\\b`,
  'gi'
);
const PAREN_RE = new RegExp(`\\((${WORD})\\)`, 'g');

/** Capitalised words that are usually not people's names in status notes. */
const STOP = new Set(
  `a an and the this that these those it its we our us they them i you he she his her my your their
  january february march april may june july august september october november december
  jan feb mar apr jun jul aug sep sept oct nov dec
  monday tuesday wednesday thursday friday saturday sunday mon tue tues wed thu thur thurs fri sat sun
  today tomorrow yesterday week weekly month monthly quarter year eod eow cob
  project program programme team teams phase sprint release milestone status report update overall
  green amber red yellow rag risk risks issue issues mitigation mitigations next steps step highlights highlight
  lowlights lowlight ask asks decision decisions needed blocked blocker blockers done doing todo action actions
  owner owners due date dates budget scope schedule timeline launch live go no new old north south east west
  q1 q2 q3 q4 h1 h2 fy api ui ux qa uat prod production staging dev test testing design build plan planning
  meeting meetings call review demo customer customers client clients partner partners vendor vendors
  executive exec execs leadership board steering committee working group office hr it finance legal
  security ops operations sales marketing support product engineering data platform cloud web mobile app
  please note also still need needs will should could would can may might must not only just
  completed complete finished started start shipped delivered moved fixed added removed updated agreed approved
  met hit missed slipped delayed waiting pending ongoing in on at for of to from by with per via
  mr mrs ms dr prof sir madam dear hi hello thanks regards cheers best`.split(/\s+/).filter(Boolean)
);

const isStop = (w) => STOP.has(w.toLowerCase().replace(/['’].*$/, ''));

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** Parse a "names to redact" field: comma, semicolon or newline separated. */
export function parseNameList(text) {
  const seen = new Set();
  return String(text || '')
    .split(/[,;\n]+/)
    .map((s) => s.replace(/\s+/g, ' ').trim())
    .filter((s) => s.length >= 2 && s.length <= 80 && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()));
}

function countOf(text, value, type) {
  const re = type === 'email' ? new RegExp(escapeRe(value), 'gi') : new RegExp(`(?<![\\w@])${escapeRe(value)}(?![\\w])`, 'gi');
  return (String(text).match(re) || []).length;
}

/**
 * Find things to redact. Returns a list of
 *   { type: 'email' | 'name', value, source: 'email' | 'mention' | 'listed' | 'detected', count }
 * sorted with emails first, then names in order of appearance.
 */
export function findRedactions(text, { names = [] } = {}) {
  const src = String(text || '');
  const found = new Map(); // lower value -> item
  const add = (type, value, source) => {
    const v = value.trim();
    if (!v) return;
    const k = v.toLowerCase();
    if (found.has(k)) return;
    const count = countOf(src, v, type);
    if (count > 0 || source === 'listed') found.set(k, { type, value: v, source, count });
  };

  for (const m of src.matchAll(EMAIL_RE)) add('email', m[0], 'email');
  for (const m of src.matchAll(MENTION_RE)) add('name', `@${m[2]}`, 'mention');
  for (const n of names) add('name', n, 'listed');

  // Remove emails before looking for names so "jane.doe@x.com" isn't read as a name.
  const scan = src.replace(EMAIL_RE, ' ');
  for (const m of scan.matchAll(FULL_NAME_RE)) {
    const parts = m[1].split(/\s+/).filter((p) => !/^[A-Z]\.$/.test(p));
    if (parts.every((p) => !isStop(p))) add('name', m[1], 'detected');
  }
  for (const re of [CUE_RE, PAREN_RE]) {
    for (const m of scan.matchAll(re)) {
      if (!isStop(m[1]) && /^[A-Z]/.test(m[1])) add('name', m[1], 'detected');
    }
  }

  const items = [...found.values()].filter((it) => it.count > 0);
  // A single name that is the first name of a detected full name is covered by it, but
  // still listed so it gets replaced where it appears on its own.
  return items.sort((a, b) => (a.type === b.type ? src.indexOf(a.value) - src.indexOf(b.value) : a.type === 'email' ? -1 : 1));
}

/**
 * Assign placeholders: emails -> [EMAIL n], names -> [NAME n]. A first name that
 * matches the first word of a full name shares its placeholder. Numbering continues
 * after any placeholders already present in `existingText`.
 */
export function assignPlaceholders(items, existingText = '') {
  // Continue numbering after placeholders already in the text (from an earlier redaction).
  const maxOf = (kind) => Math.max(0, ...[...String(existingText).matchAll(/\[(NAME|EMAIL) (\d+)\]/g)].filter((m) => m[1] === kind).map((m) => Number(m[2])));
  let names = maxOf('NAME');
  let emails = maxOf('EMAIL');
  const firstOf = (v) => v.split(/\s+/)[0].toLowerCase();
  // First word of each full name -> that full name (the first one seen wins).
  const fullByFirst = new Map();
  for (const it of items) if (it.type === 'name' && it.value.includes(' ') && !fullByFirst.has(firstOf(it.value))) fullByFirst.set(firstOf(it.value), it.value.toLowerCase());
  const byValue = new Map(); // lower value -> placeholder
  const nameFor = (lower) => {
    if (!byValue.has(lower)) byValue.set(lower, `[NAME ${++names}]`);
    return byValue.get(lower);
  };
  return items.map((it) => {
    if (it.type === 'email') return { ...it, placeholder: `[EMAIL ${++emails}]` };
    const lower = it.value.toLowerCase();
    const full = !it.value.includes(' ') ? fullByFirst.get(lower) : undefined;
    return { ...it, placeholder: nameFor(full || lower) };
  });
}

/**
 * Replace the chosen items in a text. Longest values first so "Priya Shah" wins
 * over "Priya". Returns the redacted text.
 */
export function applyRedactions(text, items) {
  let out = String(text || '');
  const sorted = [...items].sort((a, b) => b.value.length - a.value.length);
  for (const it of sorted) {
    const re =
      it.type === 'email' ? new RegExp(escapeRe(it.value), 'gi') : new RegExp(`(?<![\\w@\\[])${escapeRe(it.value)}(?![\\w\\]])`, 'gi');
    out = out.replace(re, it.placeholder);
  }
  return out;
}

/**
 * Build the placeholder -> real value map for restoring names locally. When
 * several values share a placeholder, the longest (the full name) is used.
 */
export function restoreMap(items) {
  const map = new Map();
  for (const it of items) {
    const cur = map.get(it.placeholder);
    if (!cur || it.value.length > cur.length) map.set(it.placeholder, it.value);
  }
  return map;
}

/** Put real names back into a text (done on this device only). */
export function restoreText(text, map) {
  let out = String(text || '');
  for (const [placeholder, value] of map) out = out.split(placeholder).join(value);
  return out;
}

/** Restore names in every part of a report. Returns a new report. */
export function restoreReport(report, map) {
  if (!map || !map.size) return report;
  return {
    ...report,
    overall: { ...report.overall, summary: restoreText(report.overall.summary, map) },
    rag: report.rag ? { ...report.rag, rationale: restoreText(report.rag.rationale, map) } : null,
    sections: report.sections.map((s) => ({ ...s, bullets: s.bullets.map((b) => ({ ...b, text: restoreText(b.text, map) })) })),
  };
}

/** True if a text still contains anything that looks like an email address. */
export function hasEmail(text) {
  EMAIL_RE.lastIndex = 0;
  return EMAIL_RE.test(String(text || ''));
}
