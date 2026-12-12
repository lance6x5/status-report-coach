/**
 * On-device RAG hint: a quick keyword check of the notes, shown before (or
 * without) any AI call. It is deliberately simple and explains itself, so the
 * author stays in charge of the status.
 */

const RED = [
  /\b(off[- ]track|critical|escalat\w*|show[- ]?stopper|outage|sev[- ]?[01]|p0|cancel+ed|missed (?:the )?(?:deadline|launch|go[- ]live|milestone))\b/i,
  /\bblocked\b(?![^.]*\b(?:resolved|unblocked|cleared)\b)/i,
  /\b(over budget|budget overrun|no (?:owner|funding|resources?))\b/i,
];
const AMBER = [
  /\b(at[- ]risk|risk|delay\w*|slip\w*|behind|late|overdue|pending|waiting (?:on|for)|depend\w* on|concern\w*|issue\w*|tight|unclear|unknown|not yet|re-?plan\w*|descop\w*)\b/i,
];
const GREEN = [/\b(on[- ]track|ahead of|completed?|shipped|delivered|launched|signed off|approved|resolved|done|met|green)\b/i];

/** Split notes into short "facts" (lines / sentences) for matching. */
function facts(notes) {
  return String(notes || '')
    .split(/\n|(?<=[.!?])\s+/)
    .map((s) => s.replace(/^\s*(?:[-*•·]|\d+[.)])\s*/, '').trim())
    .filter((s) => s.length > 2);
}

const hits = (list, patterns) => list.filter((f) => patterns.some((re) => re.test(f)));

/** One piece of text: 'Red' for a blocker or missed date, 'Amber' for a risk or delay, 'Green' for progress, '' otherwise. */
export function classifyText(text) {
  const t = String(text || '');
  if (RED.some((re) => re.test(t))) return 'Red';
  if (AMBER.some((re) => re.test(t))) return 'Amber';
  if (GREEN.some((re) => re.test(t))) return 'Green';
  return '';
}

/**
 * @returns {{ status: 'Green'|'Amber'|'Red'|'', rationale: string, evidence: string[] }}
 */
export function suggestRag(notes) {
  const list = facts(notes);
  if (!list.length) return { status: '', rationale: 'Add some notes to get a quick status check.', evidence: [] };
  const red = hits(list, RED);
  const amber = hits(list, AMBER).filter((f) => !red.includes(f));
  const green = hits(list, GREEN).filter((f) => !red.includes(f) && !amber.includes(f));
  const short = (s) => (s.length > 90 ? `${s.slice(0, 87)}…` : s);

  if (red.length) {
    return {
      status: 'Red',
      rationale: `${red.length} note${red.length === 1 ? '' : 's'} mention${red.length === 1 ? 's' : ''} a blocker, escalation or missed date.`,
      evidence: red.slice(0, 3).map(short),
    };
  }
  if (amber.length >= 1) {
    return {
      status: 'Amber',
      rationale: `${amber.length} note${amber.length === 1 ? '' : 's'} mention${amber.length === 1 ? 's' : ''} a risk, delay or open dependency.`,
      evidence: amber.slice(0, 3).map(short),
    };
  }
  return {
    status: 'Green',
    rationale: green.length ? 'Notes report progress and no risks, delays or blockers.' : 'No risks, delays or blockers found in the notes.',
    evidence: green.slice(0, 3).map(short),
  };
}
