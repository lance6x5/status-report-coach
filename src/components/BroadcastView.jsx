import { useId } from 'react';
import { plain } from '../lib/format.js';
import { FORECAST, WeatherSymbol, Isobars, OutlookStrip } from './Forecast.jsx';

/**
 * Read-only preview of the finished report, presented like a forecast bulletin:
 * the project and period up top, the forecast symbol, the summary as a
 * lower-third caption, then each section and the outlook strip.
 * Shows the same content the copy buttons produce (empty sections are left out).
 */
export default function BroadcastView({ report, meta, template, outlook }) {
  const uid = useId();
  const status = report.overall.status;
  const f = FORECAST[status];
  const summaryName = template.sections.find((s) => s.kind === 'summary')?.name || 'Overall Status';
  const sections = report.sections.map((s) => ({ ...s, bullets: s.bullets.map((b) => ({ ...b, text: plain(b.text) })).filter((b) => b.text) })).filter((s) => s.bullets.length);

  return (
    <article className={`broadcast ${f ? f.cls : 'none'}`} aria-labelledby={`${uid}-title`}>
      <header className="bc-screen">
        <Isobars className="bc-isobars" labels />
        <div className="bc-top">
          <h3 id={`${uid}-title`} className="bc-title">
            {meta.project ? `${plain(meta.project)} status report` : 'Status report'}
          </h3>
          {(meta.period || meta.audience) && (
            <p className="bc-meta">
              {meta.period && <span>{plain(meta.period)}</span>}
              {meta.audience && <span>For {plain(meta.audience)}</span>}
            </p>
          )}
        </div>
        <div className="bc-forecast">
          <WeatherSymbol status={status} size={112} className="bc-symbol" />
          <p className="bc-sky">
            <span className="bc-sky-word">{f ? f.sky : 'No forecast'}</span>
            <span className="bc-sky-meta">{f ? `${f.word} · ${status}` : `${summaryName} not set`}</span>
          </p>
        </div>
        <div className="bc-lower-third">
          <p className="bc-caption">
            <span className="visually-hidden">{summaryName}: </span>
            {plain(report.overall.summary) || 'Add a one-line summary in the editor.'}
          </p>
        </div>
      </header>

      <div className="bc-body">
        {sections.length ? (
          sections.map((s) => (
            <section key={s.id} className="bc-section" aria-labelledby={`${uid}-${s.id}`}>
              <h4 id={`${uid}-${s.id}`}>{plain(s.name)}</h4>
              <ul>
                {s.bullets.map((b) => (
                  <li key={b.id}>{b.text}</li>
                ))}
              </ul>
            </section>
          ))
        ) : (
          <p className="muted">No bullets yet. Sections without bullets are left out when you copy.</p>
        )}
      </div>
      <OutlookStrip items={outlook} id={`${uid}-outlook`} />
    </article>
  );
}
