import { useId } from 'react';
import { STATUSES } from '../lib/prompt.js';
import { bullet as newBullet, cleanBullet } from '../lib/report.js';

export function RagPill({ status }) {
  if (!status) return <span className="rag-pill none">Not set</span>;
  return <span className={`rag-pill ${status.toLowerCase()}`}>{status}</span>;
}

/** Textarea that grows with its content (rows based on length). */
function BulletInput({ id, value, onChange, label }) {
  const rows = Math.min(8, Math.max(1, Math.ceil(value.length / 70) + (value.match(/\n/g) || []).length));
  return <textarea id={id} className="bullet-input" rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />;
}

/**
 * Editable report: overall status line, AI RAG suggestion, and every section's
 * bullets (edit, improve, move, delete, add).
 */
export default function ReportEditor({ report, template, onChange, onImprove }) {
  const uid = useId();
  const summaryName = template.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';

  const setOverall = (patch) => onChange({ ...report, overall: { ...report.overall, ...patch } });
  const setSection = (sid, fn) => onChange({ ...report, sections: report.sections.map((s) => (s.id === sid ? fn(s) : s)) });
  const setBullet = (sid, bid, text) => setSection(sid, (s) => ({ ...s, bullets: s.bullets.map((b) => (b.id === bid ? { ...b, text } : b)) }));
  const removeBullet = (sid, bid) => setSection(sid, (s) => ({ ...s, bullets: s.bullets.filter((b) => b.id !== bid) }));
  const addBullet = (sid) => setSection(sid, (s) => ({ ...s, bullets: [...s.bullets, { ...newBullet(''), text: '' }] }));
  const moveBullet = (sid, idx, dir) =>
    setSection(sid, (s) => {
      const j = idx + dir;
      if (j < 0 || j >= s.bullets.length) return s;
      const list = [...s.bullets];
      [list[idx], list[j]] = [list[j], list[idx]];
      return { ...s, bullets: list };
    });

  return (
    <div className="report-editor">
      <div className="overall">
        <div className="overall-head">
          <h3 id={`${uid}-overall`}>{summaryName}</h3>
          <RagPill status={report.overall.status} />
        </div>
        <div className="overall-fields">
          <div className="field">
            <label htmlFor={`${uid}-st`}>Status</label>
            <select id={`${uid}-st`} value={report.overall.status} onChange={(e) => setOverall({ status: e.target.value })}>
              <option value="">Not set</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>
          <div className="field grow">
            <label htmlFor={`${uid}-sum`}>One-line summary</label>
            <BulletInput id={`${uid}-sum`} value={report.overall.summary} onChange={(v) => setOverall({ summary: v })} label={`${summaryName} summary`} />
          </div>
        </div>
        {report.rag && (
          <div className={`rag-suggest ${report.rag.suggested.toLowerCase()}`}>
            <p>
              <strong>AI suggests:</strong> <RagPill status={report.rag.suggested} /> {report.rag.rationale}
            </p>
            {report.rag.suggested !== report.overall.status && (
              <button type="button" className="btn small" onClick={() => setOverall({ status: report.rag.suggested })}>
                Use {report.rag.suggested}
              </button>
            )}
          </div>
        )}
      </div>

      {report.sections.map((s) => (
        <section key={s.id} className="report-section" aria-labelledby={`${uid}-${s.id}`}>
          <h3 id={`${uid}-${s.id}`}>{s.name}</h3>
          {s.bullets.length === 0 && <p className="small muted">No bullets. Empty sections are left out when you copy or export.</p>}
          <ul className="bullets">
            {s.bullets.map((b, i) => (
              <li key={b.id}>
                <span className="bullet-dot" aria-hidden="true">
                  •
                </span>
                <BulletInput id={`${uid}-${b.id}`} value={b.text} onChange={(v) => setBullet(s.id, b.id, v)} label={`${s.name} bullet ${i + 1}`} />
                <div className="bullet-actions">
                  <button
                    type="button"
                    className="btn small"
                    disabled={!cleanBullet(b.text)}
                    onClick={() => onImprove({ sectionId: s.id, sectionName: s.name, bulletId: b.id, text: b.text })}
                  >
                    Improve
                  </button>
                  <button type="button" className="icon-btn" onClick={() => moveBullet(s.id, i, -1)} disabled={i === 0} aria-label={`Move ${s.name} bullet ${i + 1} up`}>
                    <span aria-hidden="true">↑</span>
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveBullet(s.id, i, 1)}
                    disabled={i === s.bullets.length - 1}
                    aria-label={`Move ${s.name} bullet ${i + 1} down`}
                  >
                    <span aria-hidden="true">↓</span>
                  </button>
                  <button type="button" className="icon-btn danger-text" onClick={() => removeBullet(s.id, b.id)} aria-label={`Delete ${s.name} bullet ${i + 1}`}>
                    <span aria-hidden="true">×</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="link-btn small" onClick={() => addBullet(s.id)}>
            + Add bullet to {s.name}
          </button>
        </section>
      ))}
    </div>
  );
}
