import { describe, it, expect } from 'vitest';
import { buildOutlook, findDates, relativeDay, isoDate } from '../src/lib/outlook.js';
import { classifyText } from '../src/lib/rag.js';
import { toHtml } from '../src/lib/format.js';
import { BUILT_IN_TEMPLATES, findTemplate } from '../src/lib/templates.js';

// Friday 11 December 2026.
const REF = new Date(2026, 11, 11);
const b = (text) => ({ id: text, text });
const REPORT = {
  overall: { status: 'Amber', summary: 'Pilot ahead; vendor contract open' },
  rag: null,
  sections: [
    { id: 'highlights', name: 'Highlights', bullets: [b('Pilot reached 500 users on Nov 30.'), b('Support tickets fell after the launch on Monday.')] },
    { id: 'risks', name: 'Risks & Mitigations', bullets: [b('Go-live slips two weeks if the vendor has not signed by Dec 15; legal is chasing.')] },
    { id: 'asks', name: 'Asks/Decisions Needed', bullets: [b('Approve the QA contractor by Dec 17.')] },
    {
      id: 'next',
      name: 'Next Steps',
      bullets: [b('Run the data migration dry run on Dec 14 (data team).'), b('Go-live rehearsal on Jan 6, then cutover on Jan 12.'), b('Security review blocked until 2027-02-01.')],
    },
  ],
};

describe('findDates', () => {
  it('reads month-day, day-month and ISO dates, rolling past month-days into next year', () => {
    const dates = findDates('Dry run Dec 14, review 3rd March and kickoff 2027-02-01; rehearsal jan 6', REF).map((d) => isoDate(d.date));
    expect(dates).toEqual(['2026-12-14', '2027-03-03', '2027-02-01', '2027-01-06']);
  });
  it('reads weekdays as the next occurrence, including today', () => {
    expect(findDates('decision needed by fri', REF).map((d) => isoDate(d.date))).toEqual(['2026-12-11']);
    expect(findDates('demo on Monday', REF).map((d) => isoDate(d.date))).toEqual(['2026-12-14']);
    expect(findDates('next friday', REF).map((d) => isoDate(d.date))).toEqual(['2026-12-18']);
  });
  it('ignores words that only look like dates and impossible days', () => {
    expect(findDates('the sun is out, we sat down, it may be late, Feb 31 too', REF)).toEqual([]);
    expect(findDates('', REF)).toEqual([]);
  });
});

describe('buildOutlook', () => {
  const items = buildOutlook(REPORT, REF);
  it('lists the next five upcoming milestones, soonest first, skipping past dates', () => {
    expect(items.map((i) => i.iso)).toEqual(['2026-12-14', '2026-12-15', '2026-12-17', '2027-01-06', '2027-01-12']);
    expect(items.some((i) => i.label.includes('500 users'))).toBe(false);
    expect(items.some((i) => i.label.includes('launch on Monday'))).toBe(false); // weekdays in look-back sections are past days
    expect(buildOutlook(REPORT, REF, 10)).toHaveLength(6);
  });
  it('labels each milestone with the clause around its date', () => {
    expect(items[3].label).toBe('Go-live rehearsal on Jan 6');
    expect(items[4].label).toBe('Cutover on Jan 12');
    expect(items[0].label).toBe('Run the data migration dry run on Dec 14 (data team)');
  });
  it('gives each milestone an honest forecast from its words and section', () => {
    expect(items.find((i) => i.iso === '2026-12-15').forecast).toBe('Amber');
    expect(items.find((i) => i.iso === '2026-12-14').forecast).toBe('Green');
    expect(buildOutlook(REPORT, REF, 10).find((i) => i.iso === '2027-02-01').forecast).toBe('Red');
  });
  it('counts days away and handles empty input', () => {
    expect(items[0].daysAway).toBe(3);
    expect(buildOutlook(null, REF)).toEqual([]);
    expect(buildOutlook({ sections: [] }, REF)).toEqual([]);
  });
  it('relativeDay', () => {
    expect(relativeDay(0)).toBe('Today');
    expect(relativeDay(1)).toBe('Tomorrow');
    expect(relativeDay(4)).toBe('In 4 days');
    expect(relativeDay(35)).toBe('In 5 weeks');
  });
});

describe('classifyText', () => {
  it('maps words to a status', () => {
    expect(classifyText('Release blocked by legal')).toBe('Red');
    expect(classifyText('Vendor contract delayed')).toBe('Amber');
    expect(classifyText('Feature shipped')).toBe('Green');
    expect(classifyText('Weekly sync')).toBe('');
  });
});

describe('toHtml (copy with formatting)', () => {
  const T = findTemplate(BUILT_IN_TEMPLATES, 'tpl-standard');
  const html = toHtml(
    { ...REPORT, overall: { status: 'Amber', summary: 'Pilot <b>ahead</b> & **on track**' }, sections: [...REPORT.sections, { id: 'e', name: 'Empty', bullets: [] }] },
    { project: 'Phoenix', period: 'Week of Dec 7', audience: 'Steering' },
    T
  );
  it('escapes every value and strips markdown', () => {
    expect(html).toContain('Pilot &lt;b&gt;ahead&lt;/b&gt; &amp; on track');
    expect(html).not.toContain('<b>ahead');
    expect(html).not.toContain('**');
  });
  it('has the title, facts, overall line, section headings and bullet lists, skipping empty sections', () => {
    expect(html).toContain('Phoenix status report');
    expect(html).toContain('Reporting period: Week of Dec 7');
    expect(html).toContain('<b>Overall Status:</b> Amber - ');
    expect(html).toContain('>Next Steps</p>');
    expect(html).toContain('<li>Run the data migration dry run on Dec 14 (data team).</li>');
    expect(html).not.toContain('Empty');
  });
});
