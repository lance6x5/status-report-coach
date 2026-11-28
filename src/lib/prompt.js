/**
 * Prompt assembly. Everything the AI sees is built here, so the in-app
 * "exactly what will be sent" preview and the no-key "Copy prompt" button
 * show the same instructions the model gets.
 *
 * Two output formats:
 *   json - used for in-app BYOK calls; the reply is parsed into an editable report
 *   text - used by "Copy prompt" for any AI chat tool; plain text that pastes
 *          cleanly into email (and can be pasted back with "Paste AI reply")
 */

export const STATUSES = ['Green', 'Amber', 'Red'];

export const TONES = {
  executive: {
    label: 'Executive',
    guide:
      'Audience is senior leadership. Lead with business impact (customers, revenue, cost, risk, dates). Be concise and decision-oriented. No technical detail unless it changes a decision.',
  },
  team: {
    label: 'Team',
    guide:
      'Audience is the project team. Be specific and actionable. Keep owners, dates, ticket numbers and technical detail that helps people act.',
  },
  partner: {
    label: 'Partner',
    guide:
      'Audience is an external partner or client. Be courteous, clear and confident. Avoid internal jargon, internal names, blame and anything an outside party should not see.',
  },
};

export const LENGTHS = {
  brief: { label: 'Brief', guide: '1 to 3 bullets per section, each under 20 words.' },
  standard: { label: 'Standard', guide: '2 to 5 bullets per section, each under 30 words.' },
  detailed: { label: 'Detailed', guide: '3 to 7 bullets per section, each under 45 words.' },
};

export const NOTES_MAX = 20000;

const clean = (v, max = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

/** Normalise the user's options so prompts never contain undefined or junk. */
export function normalizeOptions(o = {}) {
  return {
    project: clean(o.project, 120),
    period: clean(o.period, 80),
    status: STATUSES.includes(o.status) ? o.status : '',
    audience: clean(o.audience, 120),
    tone: TONES[o.tone] ? o.tone : 'executive',
    length: LENGTHS[o.length] ? o.length : 'standard',
  };
}

function sectionList(template) {
  return template.sections
    .map((s, i) => {
      const kind = s.kind === 'summary' ? ' (one line only)' : '';
      return `${i + 1}. ${s.name}${kind}${s.guidance ? `: ${s.guidance}` : ''}`;
    })
    .join('\n');
}

function contextLines(o) {
  const lines = [];
  if (o.project) lines.push(`Project: ${o.project}`);
  if (o.period) lines.push(`Reporting period: ${o.period}`);
  if (o.audience) lines.push(`Audience: ${o.audience}`);
  lines.push(`Tone: ${TONES[o.tone].label}`);
  lines.push(`Length: ${LENGTHS[o.length].label}`);
  lines.push(o.status ? `Overall status set by the author: ${o.status}` : 'Overall status: not set by the author (suggest one).');
  return lines.join('\n');
}

function jsonShape(template) {
  const sections = template.sections
    .filter((s) => s.kind !== 'summary')
    .map((s) => `    { "name": ${JSON.stringify(s.name)}, "bullets": ["..."] }`)
    .join(',\n');
  return [
    '{',
    '  "overall": { "status": "Green" | "Amber" | "Red", "summary": "one line" },',
    '  "rag": { "suggested": "Green" | "Amber" | "Red", "rationale": "one or two short sentences" },',
    '  "sections": [',
    sections,
    '  ]',
    '}',
  ].join('\n');
}

/**
 * Build the report-writing prompt.
 * @returns {{ system: string, user: string }}
 */
export function buildReportPrompt({ notes, options, template, format = 'json' }) {
  const o = normalizeOptions(options);
  const rules = template.rules.length ? template.rules.map((r) => `- ${r}`).join('\n') : '- (none)';
  const summary = template.sections.find((s) => s.kind === 'summary');

  const system = [
    'You are an expert program manager who turns rough project notes into clear, outcome-first status reports.',
    '',
    'Writing rules:',
    rules,
    '- Use only facts from the notes. If something is unclear, leave it out rather than guess.',
    '- Placeholders such as [NAME 1] or [EMAIL 2] are redacted names: keep them exactly as written.',
    `- Tone: ${TONES[o.tone].guide}`,
    `- Length: ${LENGTHS[o.length].guide}`,
    '- Suggest a RAG status (Green = on track, Amber = at risk but recoverable, Red = off track or needs intervention) with a short rationale based on the notes.',
    o.status
      ? `- The author has set the overall status to ${o.status}. Use it in the overall line even if your suggestion differs.`
      : '- The author has not set an overall status: use your suggested status in the overall line.',
    '',
    'Report sections, in this order:',
    sectionList(template),
    '',
    format === 'json'
      ? [
          'Output format: reply with ONE JSON object and nothing else (no code fences, no commentary), in exactly this shape:',
          jsonShape(template),
          summary ? `"overall.summary" is the "${summary.name}" line.` : 'Put a one-line summary in "overall.summary".',
          'Bullets are plain strings with no leading dash, number or bullet symbol, and no markdown.',
        ].join('\n')
      : [
          'Output format: plain text that pastes cleanly into Outlook, Teams or Word.',
          'Do not use markdown: no #, no **, no backticks, no tables made of | characters.',
          'Write each section name on its own line, then one bullet per line starting with "• ".',
          `Start with the "${summary ? summary.name : 'Overall Status'}" line in the form "${summary ? summary.name : 'Overall Status'}: <Green|Amber|Red> - <one line>".`,
          'End with a line "Suggested RAG: <Green|Amber|Red> - <short rationale>".',
        ].join('\n'),
  ].join('\n');

  const user = [contextLines(o), '', 'Rough notes:', '"""', String(notes || '').slice(0, NOTES_MAX).trim(), '"""'].join('\n');
  return { system, user };
}

/**
 * Prompt for "Improve this bullet": 2-3 alternative phrasings.
 * @returns {{ system: string, user: string }}
 */
export function buildImprovePrompt({ bullet, sectionName, options, format = 'json' }) {
  const o = normalizeOptions(options);
  const system = [
    'You rewrite single status-report bullets so they are outcome-first: lead with the result or business impact, then the activity.',
    'Keep every fact, date, owner, number and placeholder (such as [NAME 1]) exactly as given. Do not add new facts.',
    `Tone: ${TONES[o.tone].guide}`,
    'Each alternative must be one sentence, plain text, no markdown, no leading bullet symbol.',
    format === 'json'
      ? 'Reply with ONE JSON object and nothing else, in exactly this shape: { "alternatives": ["...", "...", "..."] } with 3 alternatives.'
      : 'Reply with 3 alternatives, one per line, numbered 1. 2. 3.',
  ].join('\n');
  const user = [`Section: ${clean(sectionName, 80) || 'Status'}`, `Bullet: ${String(bullet || '').trim().slice(0, 1000)}`].join('\n');
  return { system, user };
}

/** One block of text for pasting into any AI chat tool (the no-key fallback). */
export function combinePrompt({ system, user }) {
  return `${system}\n\n---\n\n${user}\n`;
}
