import { describe, it, expect } from 'vitest';
import {
  cleanBullet,
  normalizeStatus,
  extractJson,
  reportFromJson,
  reportFromText,
  parseReply,
  parseAlternatives,
  emptyReport,
  normalizeReport,
  isEmptyReport,
} from '../src/lib/report.js';
import { BUILT_IN_TEMPLATES, findTemplate } from '../src/lib/templates.js';

const T = findTemplate(BUILT_IN_TEMPLATES, 'tpl-standard');
const names = (r) => r.sections.map((s) => s.name);
const texts = (r, name) => r.sections.find((s) => s.name === name).bullets.map((b) => b.text);

describe('cleanBullet / normalizeStatus', () => {
  it('strips bullet markers and markdown', () => {
    expect(cleanBullet('- **Launched** the `beta` to _all_ users')).toBe('Launched the beta to all users');
    expect(cleanBullet('2) Fixed #123 in snake_case_module')).toBe('Fixed #123 in snake_case_module');
    expect(cleanBullet('• See [the plan](https://example.com/p)')).toBe('See the plan (https://example.com/p)');
    expect(cleanBullet('## Heading')).toBe('Heading');
  });
  it('maps status words', () => {
    expect(normalizeStatus('green')).toBe('Green');
    expect(normalizeStatus('Yellow')).toBe('Amber');
    expect(normalizeStatus('RED - off track')).toBe('Red');
    expect(normalizeStatus('purple')).toBe('');
  });
});

describe('JSON replies', () => {
  const reply = {
    overall: { status: 'amber', summary: 'Launch on track; vendor contract at risk.' },
    rag: { suggested: 'Amber', rationale: 'Vendor dependency unresolved.' },
    sections: [
      { name: 'Next Steps', bullets: ['Sign vendor contract by Dec 4 (Priya)'] },
      { name: 'Highlights', bullets: ['- Beta shipped to 500 users, cutting support tickets 20%', 42] },
      { name: 'Bonus section', bullets: ['Extra'] },
      { name: 'highlights', bullets: ['Duplicate section merged'] },
    ],
  };

  it('extracts JSON from code fences and chatter', () => {
    expect(extractJson('Sure!\n```json\n{"a":{"b":"}"}}\n```')).toEqual({ a: { b: '}' } });
    expect(extractJson('Here you go: {"x": 1} thanks')).toEqual({ x: 1 });
    expect(extractJson('no json here')).toBeNull();
    expect(extractJson('{broken')).toBeNull();
  });

  it('orders sections like the template and keeps unknown ones at the end', () => {
    const { ok, report } = reportFromJson(reply, T);
    expect(ok).toBe(true);
    expect(names(report)).toEqual(['Highlights', 'Lowlights', 'Risks & Mitigations', 'Asks/Decisions Needed', 'Next Steps', 'Bonus section']);
    expect(texts(report, 'Highlights')).toEqual(['Beta shipped to 500 users, cutting support tickets 20%', '42', 'Duplicate section merged']);
    expect(report.overall).toEqual({ status: 'Amber', summary: 'Launch on track; vendor contract at risk.' });
    expect(report.rag).toEqual({ suggested: 'Amber', rationale: 'Vendor dependency unresolved.' });
    expect(texts(report, 'Lowlights')).toEqual([]);
  });

  it('rejects malformed JSON shapes', () => {
    expect(reportFromJson([], T).ok).toBe(false);
    expect(reportFromJson({ overall: {} }, T).ok).toBe(false);
    const r = reportFromJson({ sections: [null, { name: 'Highlights', bullets: 'nope' }], rag: { suggested: 'blue' } }, T);
    expect(r.ok).toBe(true);
    expect(r.report.rag).toBeNull();
  });
});

describe('plain-text replies (pasted from a chat tool)', () => {
  const text = `Overall Status: Amber - Launch on track, vendor contract at risk.

**Highlights**
• Beta shipped to 500 users
- Support tickets down 20%

### Risks & Mitigations
1. Vendor contract unsigned: escalate to legal by Fri
   (owner Priya)

Asks/Decisions Needed:
* Approve extra QA budget

Suggested RAG: Amber - vendor dependency unresolved.`;

  it('maps headings, bullets, the overall line and the RAG line', () => {
    const r = reportFromText(text, T);
    expect(r.overall).toEqual({ status: 'Amber', summary: 'Launch on track, vendor contract at risk.' });
    expect(texts(r, 'Highlights')).toEqual(['Beta shipped to 500 users', 'Support tickets down 20%']);
    expect(texts(r, 'Risks & Mitigations')).toEqual(['Vendor contract unsigned: escalate to legal by Fri (owner Priya)']);
    expect(texts(r, 'Asks/Decisions Needed')).toEqual(['Approve extra QA budget']);
    expect(r.rag).toEqual({ suggested: 'Amber', rationale: 'vendor dependency unresolved.' });
  });

  it('parseReply prefers JSON and falls back to text', () => {
    expect(parseReply('{"overall":{"status":"Green","summary":"ok"},"sections":[]}', T).via).toBe('json');
    expect(parseReply(text, T).via).toBe('text');
    expect(parseReply('', T).error).toMatch(/Could not find/);
  });
});

describe('alternatives, empty and stored reports', () => {
  it('parses "Improve this bullet" replies in JSON or numbered form', () => {
    expect(parseAlternatives('{"alternatives":["A one","B two","A one","C","D"]}')).toEqual(['A one', 'B two', 'C']);
    expect(parseAlternatives('1. First\n2. Second\nNoise\n3. Third')).toEqual(['First', 'Second', 'Third']);
    expect(parseAlternatives('["x","y"]')).toEqual(['x', 'y']);
  });
  it('builds an empty report from a template', () => {
    const r = emptyReport(T, 'red');
    expect(r.overall.status).toBe('Red');
    expect(r.sections).toHaveLength(5);
    expect(isEmptyReport(r)).toBe(true);
  });
  it('normalizes stored reports', () => {
    const r = normalizeReport({ overall: { status: 'Green', summary: 'Fine' }, sections: [{ name: 'Highlights', bullets: ['a', { text: 'b' }, 7, { nope: 1 }] }, { bullets: [] }] });
    expect(r.sections).toHaveLength(1);
    expect(r.sections[0].bullets.map((b) => b.text)).toEqual(['a', 'b']);
    expect(normalizeReport(null)).toBeNull();
    expect(isEmptyReport(r)).toBe(false);
  });
});
