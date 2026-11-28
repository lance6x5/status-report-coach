import { describe, it, expect } from 'vitest';
import { toPlainText, toTsv, toMarkdown, tsvCell, plain, fileName } from '../src/lib/format.js';
import { buildReportPrompt, buildImprovePrompt, combinePrompt, normalizeOptions } from '../src/lib/prompt.js';
import { BUILT_IN_TEMPLATES, findTemplate } from '../src/lib/templates.js';

const T = findTemplate(BUILT_IN_TEMPLATES, 'tpl-standard');
const b = (text) => ({ id: text, text });
const REPORT = {
  overall: { status: 'Amber', summary: 'Launch **on track**; vendor at risk' },
  rag: { suggested: 'Amber', rationale: 'Vendor open.' },
  sections: [
    { id: 'highlights', name: 'Highlights', bullets: [b('Beta shipped to 500 users (`v2`)'), b('Fixed #123 | auth bug')] },
    { id: 'lowlights', name: 'Lowlights', bullets: [] },
    { id: 'risks', name: 'Risks & Mitigations', bullets: [b('=SUM(A1) looks like a formula'), b('Tab\there and\nnewline')] },
  ],
};
const META = { project: 'Phoenix', period: 'Nov 17-21', audience: 'Steering group' };

describe('plain text for Outlook / Teams / Word', () => {
  const out = toPlainText(REPORT, META, T);
  it('has no markdown symbols', () => {
    expect(out).not.toMatch(/[*`|]/);
    expect(out).not.toMatch(/^#/m);
    expect(out).not.toMatch(/^\s*[-+] /m);
  });
  it('lays out header, overall line, sections and bullets', () => {
    expect(out.split('\n').slice(0, 6)).toEqual([
      'Phoenix status report',
      'Reporting period: Nov 17-21',
      'Audience: Steering group',
      '',
      'Overall Status: Amber - Launch on track; vendor at risk',
      '',
    ]);
    expect(out).toContain('Highlights\n• Beta shipped to 500 users (v2)\n• Fixed #123 / auth bug');
    expect(out).not.toContain('Lowlights'); // empty sections are skipped
    expect(out).not.toContain('Suggested RAG');
    expect(toPlainText(REPORT, META, T, { includeRag: true })).toContain('Suggested RAG: Amber - Vendor open.');
  });
  it('plain() keeps words intact', () => {
    expect(plain('snake_case and _emphasis_ and C# #42')).toBe('snake_case and emphasis and C# #42');
  });
});

describe('tab-separated table for Excel and email', () => {
  const tsv = toTsv(REPORT, META, T);
  const rows = tsv.trim().split('\n').map((r) => r.split('\t'));
  it('every row has exactly two tab-separated cells', () => {
    for (const r of rows) expect(r).toHaveLength(2);
    expect(rows[0]).toEqual(['Section', 'Item']);
    expect(rows.map((r) => r[0])).toEqual(['Section', 'Project', 'Reporting period', 'Audience', 'Overall Status', 'Highlights', 'Highlights', 'Risks & Mitigations', 'Risks & Mitigations']);
  });
  it('neutralises formulas and strips tabs/newlines inside cells', () => {
    expect(rows[7][1]).toBe("'=SUM(A1) looks like a formula");
    expect(rows[8][1]).toBe('Tab here and newline');
    expect(tsvCell('+1')).toBe("'+1");
    expect(tsvCell('a\tb')).toBe('a b');
  });
});

describe('markdown export', () => {
  it('uses headings and escaped bullets', () => {
    const md = toMarkdown(REPORT, META, T);
    expect(md.startsWith('# Phoenix status report\n')).toBe(true);
    expect(md).toContain('**Overall Status:** Amber - Launch on track; vendor at risk');
    expect(md).toContain('## Highlights\n\n- Beta shipped to 500 users (v2)\n- Fixed #123 \\| auth bug');
    expect(md).not.toContain('## Lowlights');
  });
  it('makes safe file names', () => {
    expect(fileName({ project: 'Project Phoenix / Q4!' }, 'md', new Date('2026-11-27T10:00:00Z'))).toBe('project-phoenix-q4-2026-11-27.md');
    expect(fileName({}, 'txt', new Date('2026-11-27T10:00:00Z'))).toBe('status-report-2026-11-27.txt');
  });
});

describe('prompt assembly', () => {
  const options = { project: ' Phoenix ', period: 'Nov 17-21', status: 'Amber', audience: 'Execs', tone: 'executive', length: 'brief' };
  it('includes template sections in order, rules, tone, length and the notes', () => {
    const { system, user } = buildReportPrompt({ notes: 'shipped beta\nvendor late', options, template: T });
    const order = T.sections.map((s) => system.indexOf(s.name));
    expect(order.every((i, k) => i > -1 && (k === 0 || i > order[k - 1]))).toBe(true);
    for (const r of T.rules) expect(system).toContain(r);
    expect(system).toContain('1 to 3 bullets per section');
    expect(system).toContain('senior leadership');
    expect(system).toContain('reply with ONE JSON object');
    expect(system).toContain('set the overall status to Amber');
    expect(system).toContain('[NAME 1]');
    expect(user).toContain('Project: Phoenix');
    expect(user).toContain('"""\nshipped beta\nvendor late\n"""');
  });
  it('the copy-prompt (text) variant asks for plain text, not JSON or markdown', () => {
    const p = buildReportPrompt({ notes: 'x', options: { tone: 'partner' }, template: T, format: 'text' });
    expect(p.system).toContain('Do not use markdown');
    expect(p.system).not.toContain('JSON');
    expect(p.system).toContain('not set an overall status');
    const all = combinePrompt(p);
    expect(all).toContain(p.system);
    expect(all).toContain(p.user);
  });
  it('normalises options and ignores junk', () => {
    expect(normalizeOptions({ tone: 'shouty', length: 'epic', status: 'Purple', project: 'a'.repeat(500) })).toEqual({
      project: 'a'.repeat(120),
      period: '',
      status: '',
      audience: '',
      tone: 'executive',
      length: 'standard',
    });
  });
  it('builds the improve-bullet prompt', () => {
    const p = buildImprovePrompt({ bullet: 'Did testing', sectionName: 'Highlights', options: { tone: 'team' } });
    expect(p.user).toBe('Section: Highlights\nBullet: Did testing');
    expect(p.system).toContain('"alternatives"');
    expect(buildImprovePrompt({ bullet: 'x', format: 'text' }).system).toContain('numbered 1. 2. 3.');
  });
});
