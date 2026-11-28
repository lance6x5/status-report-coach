/**
 * Report templates: an ordered list of sections (name + guidance) plus
 * free-text writing rules. Users can edit, duplicate, import and export them.
 *
 * Section kinds:
 *   summary - a single line (the "Overall Status" line)
 *   bullets - a list of bullets
 */
import { newId } from './id.js';

export const TEMPLATE_SCHEMA = 'statuscraft.template';
export const MAX_SECTIONS = 12;
export const MAX_RULES = 20;
export const NAME_MAX = 80;
export const TEXT_MAX = 400;

const sec = (id, name, kind, guidance) => ({ id, name, kind, guidance });

/** The six sections the app is built around. */
export const STANDARD_SECTIONS = [
  sec('overall', 'Overall Status', 'summary', 'One line: the state of the project and the single most important thing to know.'),
  sec('highlights', 'Highlights', 'bullets', 'Results achieved this period, with their business impact.'),
  sec('lowlights', 'Lowlights', 'bullets', 'What slipped or went wrong, and its impact. Be factual, not defensive.'),
  sec('risks', 'Risks & Mitigations', 'bullets', 'Each bullet: the risk and its impact, then the mitigation and owner.'),
  sec('asks', 'Asks/Decisions Needed', 'bullets', 'What you need from the reader, from whom, and by when.'),
  sec('next', 'Next Steps', 'bullets', 'The next outcomes to deliver, with owners and dates when known.'),
];

export const BASE_RULES = [
  'Lead every bullet with the result or business impact, then the activity that produced it.',
  'Keep dates, owners and numbers exactly as written in the notes. Never invent them.',
  'Use plain language: no jargon, no filler, no exclamation marks.',
  'If the notes have nothing for a section, write a single bullet: "None this period."',
];

export const BUILT_IN_TEMPLATES = [
  {
    id: 'tpl-standard',
    name: 'Standard weekly status',
    builtIn: true,
    sections: STANDARD_SECTIONS,
    rules: BASE_RULES,
  },
  {
    id: 'tpl-exec',
    name: 'Executive one-pager',
    builtIn: true,
    sections: [
      STANDARD_SECTIONS[0],
      sec('highlights', 'Highlights', 'bullets', 'Top results only, framed as business outcomes (revenue, cost, risk, customers).'),
      sec('risks', 'Risks & Mitigations', 'bullets', 'Only risks an executive should know about.'),
      sec('asks', 'Asks/Decisions Needed', 'bullets', 'Decisions or support needed, each with a deadline.'),
    ],
    rules: [...BASE_RULES, 'No more than three bullets in any section.'],
  },
  {
    id: 'tpl-sprint',
    name: 'Team sprint update',
    builtIn: true,
    sections: [
      STANDARD_SECTIONS[0],
      sec('done', 'Done this sprint', 'bullets', 'Shipped or completed work and what it unlocks.'),
      sec('blocked', 'Blocked or at risk', 'bullets', 'Blockers, who can unblock them, and the impact of waiting.'),
      sec('next', 'Next sprint', 'bullets', 'Planned outcomes with owners.'),
      sec('asks', 'Asks/Decisions Needed', 'bullets', 'Help needed from other teams.'),
    ],
    rules: [...BASE_RULES, 'Name the owner at the end of each bullet in parentheses when the notes give one.'],
  },
];

export const DEFAULT_TEMPLATE_ID = 'tpl-standard';

const clip = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Make a section id from its name (stable, lowercase, unique within a template). */
export function sectionId(name, taken = new Set()) {
  const base = clip(name, NAME_MAX).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'section';
  let id = base;
  for (let i = 2; taken.has(id); i++) id = `${base}-${i}`;
  return id;
}

/**
 * Validate and clean a template object (from storage, the editor or an import).
 * Returns { ok: true, template } or { ok: false, error }.
 */
export function normalizeTemplate(input, { keepId = true } = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { ok: false, error: 'Template must be an object.' };
  const name = clip(input.name, NAME_MAX);
  if (!name) return { ok: false, error: 'Template needs a name.' };
  if (!Array.isArray(input.sections) || input.sections.length === 0) {
    return { ok: false, error: `"${name}" needs at least one section.` };
  }
  const taken = new Set();
  const sections = [];
  let summaries = 0;
  for (const s of input.sections.slice(0, MAX_SECTIONS)) {
    if (!s || typeof s !== 'object') continue;
    const sName = clip(s.name, NAME_MAX);
    if (!sName) continue;
    let kind = s.kind === 'summary' ? 'summary' : 'bullets';
    if (kind === 'summary' && ++summaries > 1) kind = 'bullets';
    const wanted = typeof s.id === 'string' && /^[a-z0-9-]{1,60}$/.test(s.id) && !taken.has(s.id) ? s.id : sectionId(sName, taken);
    taken.add(wanted);
    sections.push({ id: wanted, name: sName, kind, guidance: clip(s.guidance, TEXT_MAX) });
  }
  if (!sections.length) return { ok: false, error: `"${name}" needs at least one named section.` };
  const rules = (Array.isArray(input.rules) ? input.rules : [])
    .map((r) => clip(r, TEXT_MAX))
    .filter(Boolean)
    .slice(0, MAX_RULES);
  const id = keepId && typeof input.id === 'string' && input.id.trim() ? input.id.trim().slice(0, 60) : newId('tpl');
  return { ok: true, template: { id, name, builtIn: Boolean(input.builtIn) && keepId, sections, rules } };
}

/** A user-owned copy of a template with a new id. */
export function duplicateTemplate(t, existingNames = []) {
  const names = new Set(existingNames);
  let name = `${t.name} (copy)`.slice(0, NAME_MAX);
  for (let i = 2; names.has(name); i++) name = `${t.name} (copy ${i})`.slice(0, NAME_MAX);
  return { ...structuredCloneSafe(t), id: newId('tpl'), name, builtIn: false };
}

/** JSON document for exporting one or more templates. */
export function exportTemplates(templates) {
  return {
    schema: TEMPLATE_SCHEMA,
    version: 1,
    templates: templates.map((t) => ({ id: t.id, name: t.name, sections: t.sections, rules: t.rules })),
  };
}

/**
 * Parse an imported templates file. Accepts the export document, a bare array,
 * or a single template object. Imported templates always get new ids so they
 * never overwrite existing ones. Returns { templates, errors }.
 */
export function parseTemplatesImport(json) {
  let list;
  if (Array.isArray(json)) list = json;
  else if (json && Array.isArray(json.templates)) list = json.templates;
  else if (json && Array.isArray(json.sections)) list = [json];
  else return { templates: [], errors: ['This file does not contain any Statuscraft templates.'] };
  const templates = [];
  const errors = [];
  list.slice(0, 50).forEach((t, i) => {
    const r = normalizeTemplate(t, { keepId: false });
    if (r.ok) templates.push(r.template);
    else errors.push(`Template ${i + 1}: ${r.error}`);
  });
  return { templates, errors };
}

/** The template with this id from a list, or the default built-in. */
export function findTemplate(list, id) {
  return list.find((t) => t.id === id) || list.find((t) => t.id === DEFAULT_TEMPLATE_ID) || BUILT_IN_TEMPLATES[0];
}

function structuredCloneSafe(v) {
  return JSON.parse(JSON.stringify(v));
}
