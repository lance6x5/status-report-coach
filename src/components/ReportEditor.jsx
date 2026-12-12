import { useId } from 'react';
import { STATUSES } from '../lib/prompt.js';
import { bullet as newBullet, cleanBullet } from '../lib/report.js';
import { FORECAST, WeatherSymbol, ForecastBadge } from './Forecast.jsx';
import Icon from './Icons.jsx';

/** Textarea that grows with its content (CSS field-sizing, with a rows fallback). */
function BulletInput({ id, value, onChange, label, className = 'bullet-input' }) {
  const rows = Math.min(8, Math.max(1, Math.ceil(value.length / 60) + (value.match(/\n/g) || []).length));
  return <textarea id={id} className={className} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} aria-label={label} />;
}

/**
 * Editable report: the forecast (overall status and summary), the AI's suggested
 * status, and every section's bullets (edit, improve, move, delete, add).
 */
export default function ReportEditor({ report, template, onChange, onImprove }) {
  const uid = useId();
  const summaryName = template.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  const status = report.overall.status;

  const setOverall = (patch) => onChange({ ...report, overall: { ...report.overall, ...patch } });
  const setSection = (sid, fn) => onChange({ ...report, sections: report.sections.map((s) => (s.id === sid ? fn(s) : s)) });
  const setBullet = (sid, bid, text) => setSection(sid, (s) => ({ ...s, bullets: s.bullets.map((b) => (b.id === bid ? { ...b, text } : b)) }));
  const removeBullet = (sid, bid) => setSection(sid, (s) => ({ ...s, bullets: s.bullets.filter((b) => b.id !== bid) }));
  const addBullet = (sid) => {
    const nb = { ...newBullet(''), text: '' };
    setSection(sid, (s) => ({ ...s, bullets: [...s.bullets, nb] }));
    requestAnimationFrame(() => document.getElementById(`${uid}-${nb.id}`)?.focus());
  };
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
      <div className={`forecast-desk ${FORECAST[status]?.cls || 'none'}`}>
        <div className="fd-symbol" key={status || 'none'}>
          <WeatherSymbol status={status} size={72} />
        </div>
        <div className="fd-fields">
          <fieldset className="status-choice">
            <legend>{summaryName}</legend>
            <div className="status-options">
              {STATUSES.map((s) => (
                <label key={s} className={`status-option ${FORECAST[s].cls}`}>
                  <input type="radio" name={`${uid}-status`} value={s} checked={status === s} onChange={() => setOverall({ status: s })} />
                  <WeatherSymbol status={s} size={22} />
                  <span>
                    <strong>{FORECAST[s].word}</strong> <span className="so-rag">{s}</span>
                  </span>
                </label>
              ))}
              <label className="status-option none">
                <input type="radio" name={`${uid}-status`} value="" checked={!status} onChange={() => setOverall({ status: '' })} />
                <span>Not set</span>
              </label>
            </div>
          </fieldset>
          <div className="field">
            <label htmlFor={`${uid}-sum`}>One-line summary</label>
            <BulletInput id={`${uid}-sum`} className="summary-input" value={report.overall.summary} onChange={(v) => setOverall({ summary: v })} label={`${summaryName}: one-line summary`} />
          </div>
        </div>
        {report.rag && (
          <div className="rag-suggest">
            <p>
              <span className="rs-label">AI suggests</span> <ForecastBadge status={report.rag.suggested} /> {report.rag.rationale}
            </p>
            {report.rag.suggested !== status && (
              <button type="button" className="btn small" onClick={() => setOverall({ status: report.rag.suggested })}>
                Use {report.rag.suggested}
              </button>
            )}
          </div>
        )}
      </div>

      {report.sections.map((s) => (
        <section key={s.id} className="report-section" aria-labelledby={`${uid}-${s.id}-h`}>
          <h3 id={`${uid}-${s.id}-h`}>
            {s.name} <span className="count">{s.bullets.length}</span>
          </h3>
          {s.bullets.length === 0 && <p className="small muted">No bullets. Empty sections are left out when you copy or export.</p>}
          <ul className="bullets">
            {s.bullets.map((b, i) => (
              <li key={b.id}>
                <span className="bullet-dot" aria-hidden="true" />
                <BulletInput id={`${uid}-${b.id}`} value={b.text} onChange={(v) => setBullet(s.id, b.id, v)} label={`${s.name} bullet ${i + 1}`} />
                <div className="bullet-actions">
                  <button
                    type="button"
                    className="btn small ghost"
                    disabled={!cleanBullet(b.text)}
                    onClick={() => onImprove({ sectionId: s.id, sectionName: s.name, bulletId: b.id, text: b.text })}
                    aria-label={`Improve ${s.name} bullet ${i + 1}`}
                  >
                    <Icon name="sparkle" size={18} />
                    <span aria-hidden="true">Improve</span>
                  </button>
                  <button type="button" className="icon-btn" onClick={() => moveBullet(s.id, i, -1)} disabled={i === 0} aria-label={`Move ${s.name} bullet ${i + 1} up`}>
                    <Icon name="up" />
                  </button>
                  <button
                    type="button"
                    className="icon-btn"
                    onClick={() => moveBullet(s.id, i, 1)}
                    disabled={i === s.bullets.length - 1}
                    aria-label={`Move ${s.name} bullet ${i + 1} down`}
                  >
                    <Icon name="down" />
                  </button>
                  <button type="button" className="icon-btn danger-text" onClick={() => removeBullet(s.id, b.id)} aria-label={`Delete ${s.name} bullet ${i + 1}`}>
                    <Icon name="trash" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" className="btn small ghost add-bullet" onClick={() => addBullet(s.id)}>
            <Icon name="plus" size={18} /> Add bullet to {s.name}
          </button>
        </section>
      ))}
    </div>
  );
}
