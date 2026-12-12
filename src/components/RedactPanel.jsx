import { useId, useMemo, useState } from 'react';
import Icon from './Icons.jsx';
import { findRedactions, assignPlaceholders, applyRedactions, parseNameList, restoreMap } from '../lib/redact.js';

/**
 * "Redact names" helper. Everything happens on this device: it lists likely
 * names and email addresses in the notes (and audience), lets you untick false
 * matches or add names, then swaps them for placeholders like [NAME 1].
 */
export default function RedactPanel({ notes, audience, onApply, onUndo, canUndo, mapSize, notify }) {
  const uid = useId();
  const [extra, setExtra] = useState('');
  const [skipped, setSkipped] = useState(() => new Set());
  const source = `${notes}\n${audience}`;
  const items = useMemo(() => assignPlaceholders(findRedactions(source, { names: parseNameList(extra) }), source), [source, extra]);
  const chosen = items.filter((it) => !skipped.has(it.value.toLowerCase()));

  const toggle = (v) =>
    setSkipped((s) => {
      const n = new Set(s);
      const k = v.toLowerCase();
      if (n.has(k)) n.delete(k);
      else n.add(k);
      return n;
    });

  const apply = () => {
    if (!chosen.length) return;
    onApply({
      notes: applyRedactions(notes, chosen),
      audience: applyRedactions(audience, chosen),
      map: restoreMap(chosen),
    });
    notify(`Replaced ${chosen.length} name${chosen.length === 1 ? '' : 's'} or email${chosen.length === 1 ? '' : 's'} with placeholders`);
  };

  return (
    <details className="redact panel-lite">
      <summary>
        <strong>Redact names</strong>{' '}
        <span className="small muted">{items.length ? `${items.length} found` : 'replace names and emails with placeholders'}</span>
      </summary>
      <p className="small muted">
        Runs on this device before anything is sent. Detection is a best guess: review the list, untick anything that isn't
        a person, and add names it missed. Placeholders like [NAME 1] can be swapped back in the finished report.
      </p>
      {items.length ? (
        <ul className="redact-list">
          {items.map((it) => (
            <li key={it.value}>
              <label>
                <input type="checkbox" checked={!skipped.has(it.value.toLowerCase())} onChange={() => toggle(it.value)} />{' '}
                <span className="redact-value">{it.value}</span> <Icon name="arrowRight" size={16} />
                <span className="visually-hidden"> becomes </span> <code>{it.placeholder}</code>{' '}
                <span className="small muted">
                  {it.count}× {it.source === 'listed' ? '(your list)' : it.type === 'email' ? '(email)' : ''}
                </span>
              </label>
            </li>
          ))}
        </ul>
      ) : (
        <p className="small">No names or email addresses found.</p>
      )}
      <div className="field">
        <label htmlFor={`${uid}-extra`}>Also redact these names (comma separated)</label>
        <input id={`${uid}-extra`} value={extra} onChange={(e) => setExtra(e.target.value)} placeholder="e.g. Alex, Acme Corp" autoComplete="off" />
      </div>
      <div className="actions start">
        <button type="button" className="btn primary small" onClick={apply} disabled={!chosen.length}>
          Replace {chosen.length || ''} with placeholders
        </button>
        {canUndo && (
          <button type="button" className="btn small" onClick={onUndo}>
            Undo redaction
          </button>
        )}
      </div>
      {mapSize > 0 && <p className="small muted">{mapSize} placeholder{mapSize === 1 ? '' : 's'} can be restored in the report (kept in memory only, never saved or sent).</p>}
    </details>
  );
}
