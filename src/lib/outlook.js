/**
 * The outlook: upcoming dated milestones found in a report, read on this device.
 * Bullets such as "Dry run on Dec 14 (data team)" or "Decision needed by Friday"
 * become entries in a five-slot outlook strip, each with a forecast taken from
 * the words around the date (a risk or delay reads Amber, a blocker Red).
 */
import { classifyText } from './rag.js';

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const DAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MON = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const ORD = '(?:st|nd|rd|th)?';

const RE_ISO = /\b(20\d{2})-(\d{2})-(\d{2})\b/g;
const RE_MD = new RegExp(`\\b${MON}\\s+(\\d{1,2})${ORD}\\b(?:,?\\s+(20\\d{2}))?`, 'gi');
const RE_DM = new RegExp(`\\b(\\d{1,2})${ORD}\\s+${MON}(?![a-z])(?:,?\\s+(20\\d{2}))?`, 'gi');
// Full weekday names anywhere; short ones only after by/on/due/until/next/this ("sat" and "sun" are words too).
const RE_DAY_FULL = /\b(?:next\s+)?(sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b/gi;
const RE_DAY_SHORT = /\b(?:by|on|due|until|next|this)\s+(sun|mon|tues?|wed|thu(?:rs?)?|fri|sat)\b\.?/gi;

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const monthIndex = (m) => MONTHS.indexOf(m.toLowerCase().slice(0, 3));
const dayIndex = (s) => DAYS.findIndex((d) => d.startsWith(s.toLowerCase().slice(0, 3)));
const DAY_MS = 864e5;

/** A month/day with no year: this year, or next year once it is well in the past. */
function resolveMonthDay(month, day, year, ref) {
  if (month < 0 || day < 1 || day > 31) return null;
  if (year) return valid(new Date(year, month, day), month);
  const d = valid(new Date(ref.getFullYear(), month, day), month);
  if (!d) return null;
  if (ref - d > 60 * DAY_MS) return valid(new Date(ref.getFullYear() + 1, month, day), month);
  return d;
}
const valid = (d, month) => (d.getMonth() === month ? d : null); // rejects "Feb 31"

/**
 * Every date mentioned in a piece of text, in reading order.
 * @returns {{ date: Date, index: number, text: string, kind: 'date' | 'weekday' }[]}
 */
export function findDates(text, ref = new Date()) {
  const s = String(text ?? '');
  const today = startOfDay(ref);
  const out = [];
  const add = (date, m, kind = 'date') => {
    if (date && !out.some((o) => o.index < m.index + m[0].length && m.index < o.index + o.text.length)) out.push({ date, index: m.index, text: m[0], kind });
  };
  for (const m of s.matchAll(RE_ISO)) add(valid(new Date(+m[1], +m[2] - 1, +m[3]), +m[2] - 1), m);
  for (const m of s.matchAll(RE_MD)) add(resolveMonthDay(monthIndex(m[1]), +m[2], m[3] && +m[3], today), m);
  for (const m of s.matchAll(RE_DM)) add(resolveMonthDay(monthIndex(m[2]), +m[1], m[3] && +m[3], today), m);
  const weekday = (m, name) => {
    const target = dayIndex(name);
    if (target < 0) return;
    let diff = (target - today.getDay() + 7) % 7;
    if (/^next\b/i.test(m[0]) && diff === 0) diff = 7;
    add(new Date(today.getFullYear(), today.getMonth(), today.getDate() + diff), m, 'weekday');
  };
  for (const m of s.matchAll(RE_DAY_SHORT)) weekday(m, m[1]);
  for (const m of s.matchAll(RE_DAY_FULL)) weekday(m, m[1]);
  return out.sort((a, b) => a.index - b.index);
}

/** The clause of a bullet that holds a date: "Rehearsal on Jan 6, then cutover on Jan 12" -> two clauses. */
function clauseAround(text, index) {
  const parts = [];
  const re = /[;,]\s*|\s+then\s+|\.\s+/gi;
  let last = 0;
  for (const m of text.matchAll(re)) {
    parts.push([last, m.index]);
    last = m.index + m[0].length;
  }
  parts.push([last, text.length]);
  const [a, b] = parts.find(([x, y]) => index >= x && index < y) || [0, text.length];
  const clause = text.slice(a, b).replace(/^\s*(?:and|then)\s+/i, '').replace(/[.;,\s]+$/, '').trim();
  const out = clause.length >= 12 ? clause : text.replace(/[.\s]+$/, '').trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}

const RISKY_SECTION = /risk|block|lowlight|slip|issue/i;
// Sections that look back: a bare weekday there ("reached 500 users on Monday") is a past day, not a milestone.
const PAST_SECTION = /highlight|lowlight|done|complete|achiev|win|shipped/i;

/**
 * Upcoming milestones in a report, soonest first.
 * @returns {{ date: Date, iso: string, label: string, section: string, forecast: 'Green'|'Amber'|'Red', daysAway: number }[]}
 */
export function buildOutlook(report, ref = new Date(), limit = 5) {
  if (!report) return [];
  const today = startOfDay(ref);
  const items = [];
  const seen = new Set();
  for (const s of report.sections || []) {
    for (const b of s.bullets || []) {
      const text = String(b.text || '');
      for (const hit of findDates(text, today)) {
        if (hit.date < today) continue;
        if (hit.kind === 'weekday' && PAST_SECTION.test(s.name)) continue;
        const label = clauseAround(text, hit.index);
        const iso = isoDate(hit.date);
        const key = `${iso}|${label.toLowerCase()}`;
        if (seen.has(key)) continue;
        seen.add(key);
        const words = classifyText(label) || classifyText(text);
        const forecast = words === 'Red' ? 'Red' : words === 'Amber' || RISKY_SECTION.test(s.name) ? 'Amber' : 'Green';
        items.push({ date: hit.date, iso, label, section: s.name, forecast, daysAway: Math.round((hit.date - today) / DAY_MS) });
      }
    }
  }
  return items.sort((a, b) => a.date - b.date || a.label.localeCompare(b.label)).slice(0, limit);
}

export function isoDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** "Today", "Tomorrow", "In 3 days", "In 5 weeks". */
export function relativeDay(daysAway) {
  if (daysAway <= 0) return 'Today';
  if (daysAway === 1) return 'Tomorrow';
  if (daysAway < 21) return `In ${daysAway} days`;
  return `In ${Math.round(daysAway / 7)} weeks`;
}
