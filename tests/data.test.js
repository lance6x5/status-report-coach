import { describe, it, expect } from 'vitest';
import { findRedactions, assignPlaceholders, applyRedactions, restoreMap, restoreText, restoreReport, parseNameList, hasEmail } from '../src/lib/redact.js';
import { suggestRag } from '../src/lib/rag.js';
import { normalizeTemplate, duplicateTemplate, exportTemplates, parseTemplatesImport, BUILT_IN_TEMPLATES, findTemplate } from '../src/lib/templates.js';
import { buildBackup, parseBackup, mergeById, normalizeSaved } from '../src/lib/backup.js';
import { buildPreview, maskHeaders } from '../src/lib/preview.js';
import { seedFromReport, sortReports, reportTitle } from '../src/lib/history.js';
import { migrateSettings, effectiveModel } from '../src/lib/settings.js';
import anthropic from '../src/lib/providers/anthropic.js';
import openai from '../src/lib/providers/openai.js';
import gemini from '../src/lib/providers/gemini.js';
import ollama from '../src/lib/providers/ollama.js';

const NOTES = `Met with Priya Shah and Tom O'Neil about the rollout.
- Owner: Sam. Vendor contract pending (cc jane.doe@example.com)
- Thanks to @mlopez for the fix (Lee)
- Project Phoenix demo on Monday went well; Priya will send notes.`;

describe('redact names', () => {
  const found = findRedactions(NOTES, { names: ['Acme Corp'] });
  const values = found.map((f) => f.value);

  it('finds emails, mentions, full names, cue names and parenthesised names', () => {
    expect(values[0]).toBe('jane.doe@example.com');
    for (const v of ['@mlopez', 'Priya Shah', "Tom O'Neil", 'Sam', 'Lee']) expect(values).toContain(v);
  });
  it('does not flag common capitalised words', () => {
    for (const v of ['Project Phoenix', 'Monday', 'Owner', 'Vendor', 'Thanks', 'Met']) expect(values).not.toContain(v);
    expect(values).not.toContain('Acme Corp'); // listed but not present
  });
  it('replaces with stable placeholders and restores locally', () => {
    const items = assignPlaceholders(findRedactions(NOTES, { names: ['Priya'] }));
    const red = applyRedactions(NOTES, items);
    expect(red).not.toMatch(/Priya|Shah|jane\.doe|@mlopez|\bSam\b|\(Lee\)/);
    expect(hasEmail(red)).toBe(false);
    expect(red).toContain('[EMAIL 1]');
    const priya = items.find((i) => i.value === 'Priya Shah').placeholder;
    expect(items.find((i) => i.value === 'Priya').placeholder).toBe(priya); // first name shares the full name's placeholder
    const map = restoreMap(items);
    expect(map.get(priya)).toBe('Priya Shah');
    expect(restoreText(`${priya} signed`, map)).toBe('Priya Shah signed');
    const rep = restoreReport({ overall: { status: '', summary: priya }, rag: null, sections: [{ id: 's', name: 'S', bullets: [{ id: 'b', text: `${priya} owns it` }] }] }, map);
    expect(rep.overall.summary).toBe('Priya Shah');
    expect(rep.sections[0].bullets[0].text).toBe('Priya Shah owns it');
  });
  it('parses the extra names list', () => {
    expect(parseNameList('Ana, Bo Li;\nana\n x')).toEqual(['Ana', 'Bo Li']);
  });
});

describe('on-device RAG hint', () => {
  it('suggests Red, Amber or Green with evidence', () => {
    expect(suggestRag('Go-live blocked by security review. Escalated to CIO.').status).toBe('Red');
    expect(suggestRag('Blocked on access - resolved Tuesday.\nVendor delivery slipped a week.').status).toBe('Amber');
    const g = suggestRag('- Shipped beta\n- Migration completed');
    expect(g.status).toBe('Green');
    expect(g.evidence.length).toBe(2);
    expect(suggestRag('').status).toBe('');
  });
});

describe('templates', () => {
  it('validates and cleans templates', () => {
    expect(normalizeTemplate({ name: '', sections: [{ name: 'a' }] }).ok).toBe(false);
    expect(normalizeTemplate({ name: 'x', sections: [] }).ok).toBe(false);
    const r = normalizeTemplate({
      name: '  My   template ',
      sections: [{ name: 'Summary', kind: 'summary' }, { name: 'Wins' }, { name: 'Wins' }, { name: 'Extra', kind: 'summary' }, { name: '' }],
      rules: ['  keep it short ', '', 5],
    });
    expect(r.ok).toBe(true);
    expect(r.template.name).toBe('My template');
    expect(r.template.sections.map((s) => [s.id, s.kind])).toEqual([
      ['summary', 'summary'],
      ['wins', 'bullets'],
      ['wins-2', 'bullets'],
      ['extra', 'bullets'],
    ]);
    expect(r.template.rules).toEqual(['keep it short', '5']);
  });
  it('duplicates, exports and imports with fresh ids', () => {
    const std = findTemplate(BUILT_IN_TEMPLATES, 'tpl-standard');
    const copy = duplicateTemplate(std, ['Standard weekly status (copy)']);
    expect(copy.id).not.toBe(std.id);
    expect(copy.builtIn).toBe(false);
    expect(copy.name).toBe('Standard weekly status (copy 2)');
    const doc = exportTemplates([copy]);
    expect(doc.schema).toBe('statuscraft.template');
    const back = parseTemplatesImport(JSON.parse(JSON.stringify(doc)));
    expect(back.errors).toEqual([]);
    expect(back.templates[0].id).not.toBe(copy.id);
    expect(back.templates[0].sections).toEqual(copy.sections);
    expect(parseTemplatesImport({ nope: 1 }).errors.length).toBe(1);
    expect(parseTemplatesImport([{ name: 'ok', sections: [{ name: 'A' }] }, { name: 'bad' }]).errors).toEqual(['Template 2: "bad" needs at least one section.']);
  });
});

describe('backup', () => {
  const rec = {
    id: 'r1',
    createdAt: 1,
    updatedAt: 2,
    options: { project: 'P', tone: 'team' },
    templateId: 'tpl-standard',
    notes: 'n',
    report: { overall: { status: 'Green', summary: 's' }, sections: [{ id: 'highlights', name: 'Highlights', bullets: [{ id: 'b', text: 't' }] }] },
  };
  it('round-trips reports and custom templates, never built-ins or keys', () => {
    const custom = { ...duplicateTemplate(BUILT_IN_TEMPLATES[0]), name: 'Mine' };
    const doc = JSON.parse(JSON.stringify(buildBackup({ reports: [rec], templates: [...BUILT_IN_TEMPLATES, custom] })));
    expect(doc.templates).toHaveLength(1);
    expect(JSON.stringify(doc)).not.toMatch(/key/i);
    const p = parseBackup(doc);
    expect(p.ok).toBe(true);
    expect(p.reports[0]).toEqual(normalizeSaved(rec));
    expect(p.templates[0].name).toBe('Mine');
  });
  it('rejects foreign or future files and skips bad records', () => {
    expect(parseBackup({ app: 'other', version: 1 }).ok).toBe(false);
    expect(parseBackup({ app: 'statuscraft', version: 99 }).ok).toBe(false);
    const p = parseBackup({ app: 'statuscraft', version: 1, reports: [rec, null, 'x'], templates: [{ id: 'tpl-standard', name: 'Hijack', sections: [{ name: 'A' }] }] });
    expect(p.reports).toHaveLength(1);
    expect(p.skipped).toBe(2);
    expect(p.templates[0].id).not.toBe('tpl-standard');
  });
  it('merges by id or replaces', () => {
    expect(mergeById([{ id: 'a', v: 1 }, { id: 'b' }], [{ id: 'a', v: 2 }, { id: 'c' }]).map((x) => x.id + (x.v || ''))).toEqual(['a2', 'b', 'c']);
    expect(mergeById([{ id: 'a' }], [{ id: 'c' }], 'replace')).toEqual([{ id: 'c' }]);
  });
});

describe('send preview', () => {
  const KEY = 'test-preview-not-real-wxyz';
  it('shows the real request with the key masked', () => {
    for (const p of [anthropic, openai, gemini]) {
      const pv = buildPreview(p, { key: KEY, model: p.defaultModel, maxTokens: 100, system: 'SYS', prompt: 'USER' });
      const all = JSON.stringify(pv);
      expect(all).not.toContain(KEY);
      expect(all).toContain('wxyz');
      expect(pv.bodyText).toContain('SYS');
      expect(pv.bodyText).toContain('USER');
      expect(pv.host).toBe(new URL(p.origin).host);
    }
    const ol = buildPreview(ollama, { model: 'llama3.2', maxTokens: 10, system: 's', prompt: 'u' });
    expect(ol.host).toBe('localhost:11434');
  });
  it('masks bearer tokens', () => {
    expect(maskHeaders({ authorization: 'Bearer abcdefgh', 'content-type': 'x' })).toEqual({ authorization: 'Bearer ••••efgh', 'content-type': 'x' });
  });
});

describe('history and settings', () => {
  const std = findTemplate(BUILT_IN_TEMPLATES, 'tpl-standard');
  it('seeds a draft from last report', () => {
    const rec = {
      updatedAt: Date.UTC(2026, 10, 20),
      options: { project: 'Phoenix', period: 'Nov 10-14', tone: 'team', length: 'brief' },
      templateId: 'tpl-standard',
      report: { overall: { status: 'Amber', summary: 'Vendor late' }, rag: null, sections: [{ id: 'next', name: 'Next Steps', bullets: [{ id: 'b', text: 'Sign contract' }] }] },
    };
    const d = seedFromReport(rec, std);
    expect(d.options.project).toBe('Phoenix');
    expect(d.options.period).toBe('');
    expect(d.notes).toContain('Overall Status: Amber - Vendor late');
    expect(d.notes).toContain('Next Steps\n• Sign contract');
    expect(d.notes).toContain('New this period:');
    expect(reportTitle(rec)).toBe('Phoenix - Nov 10-14');
    expect(sortReports([{ updatedAt: 1 }, { updatedAt: 3 }]).map((r) => r.updatedAt)).toEqual([3, 1]);
  });
  it('migrates settings safely', () => {
    const s = migrateSettings({ provider: 'nope', theme: 'neon', models: [], maxTokens: 500, extra: 1 });
    expect(s.provider).toBe('anthropic');
    expect(s.theme).toBe('system');
    expect(s.models).toEqual({});
    expect(s.extra).toBeUndefined();
    expect(effectiveModel({ ...s, models: { anthropic: 'custom' }, customModels: { anthropic: ' my-model ' } })).toBe('my-model');
  });
});

describe('redaction numbering', () => {
  it('continues after existing placeholders', () => {
    const text = '[NAME 1] and [NAME 2] met Ravi Patel; mail [EMAIL 3]';
    const items = assignPlaceholders(findRedactions(text), text);
    expect(items.map((i) => i.placeholder)).toEqual(['[NAME 3]']);
  });
});
