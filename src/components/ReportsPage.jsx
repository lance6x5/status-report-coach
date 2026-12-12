import { useId, useState } from 'react';
import { reportTitle, formatDate } from '../lib/history.js';
import { findTemplate } from '../lib/templates.js';
import { toMarkdown, toPlainText, fileName } from '../lib/format.js';
import { copyText, downloadText } from '../lib/browser.js';
import { ForecastBadge, WeatherSymbol, Isobars } from './Forecast.jsx';
import Icon from './Icons.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';

/** Saved reports (stored in this browser). */
export default function ReportsPage({ reports, templates, loaded, onOpen, onDelete, notify }) {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState(null);
  const q = query.trim().toLowerCase();
  const list = q ? reports.filter((r) => `${reportTitle(r)} ${r.options?.audience || ''}`.toLowerCase().includes(q)) : reports;

  return (
    <section className="page" aria-labelledby={`${uid}-h`}>
      <div className="page-head">
        <h1 id={`${uid}-h`}>Saved reports</h1>
        <p className="muted">
          Kept in this browser only, newest first. Open one to edit it, or use “Start from last report” on the Write page to
          build this week's update from the most recent one.
        </p>
      </div>
      {reports.length > 3 && (
        <div className="field filter-field">
          <label htmlFor={`${uid}-q`}>Filter by project, period or audience</label>
          <input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}
      {!loaded ? (
        <p role="status">Loading saved reports…</p>
      ) : list.length === 0 ? (
        <div className="forecast-empty compact">
          <Isobars className="fe-isobars" />
          <div className="fe-body">
            <h2>{reports.length ? 'No reports match that filter' : 'No saved reports yet'}</h2>
            <p>
              {reports.length
                ? 'Try a different project, period or audience.'
                : 'Save a report from the Write page and it appears here with its forecast. Next week, “Start from last report” builds on it.'}
            </p>
            <div className="actions start">
              {reports.length ? (
                <button type="button" className="btn" onClick={() => setQuery('')}>
                  Clear filter
                </button>
              ) : (
                <a className="btn primary" href="#/">
                  Write a report
                </a>
              )}
            </div>
          </div>
        </div>
      ) : (
        <ul className="report-list">
          {list.map((r) => {
            const tpl = findTemplate(templates, r.templateId);
            const meta = { project: r.options?.project, period: r.options?.period, audience: r.options?.audience };
            return (
              <li key={r.id} className="report-row">
                <WeatherSymbol status={r.report.overall.status} size={44} className="row-symbol" />
                <div className="row-main">
                  <h2 className="row-title">
                    <button type="button" className="link-btn" onClick={() => onOpen(r)}>
                      {reportTitle(r)}
                    </button>
                  </h2>
                  <p className="row-status">
                    <ForecastBadge status={r.report.overall.status} /> <span>{r.report.overall.summary || 'No summary'}</span>
                  </p>
                  <p className="small muted">
                    Updated {formatDate(r.updatedAt)} · {tpl.name}
                    {r.options?.audience ? ` · for ${r.options.audience}` : ''}
                  </p>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn small" onClick={() => onOpen(r)}>
                    <Icon name="pencil" size={18} /> Open
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={async () => notify((await copyText(toPlainText(r.report, meta, tpl))) ? 'Copied as plain text' : 'Copy failed')}
                  >
                    <Icon name="copy" size={18} /> Copy
                  </button>
                  <button
                    type="button"
                    className="btn small ghost"
                    onClick={() => downloadText(toMarkdown(r.report, meta, tpl), fileName(meta, 'md', new Date(r.updatedAt)), 'text/markdown')}
                  >
                    <Icon name="markdown" size={18} /> Markdown
                  </button>
                  <button type="button" className="btn small ghost danger" onClick={() => setConfirm(r)} aria-label={`Delete ${reportTitle(r)}`}>
                    <Icon name="trash" size={18} /> Delete
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {confirm && (
        <ConfirmDialog
          title="Delete this report?"
          message={`"${reportTitle(confirm)}" will be removed from this browser. This can't be undone (unless you have a backup).`}
          confirmLabel="Delete report"
          danger
          onConfirm={async () => {
            await onDelete(confirm.id);
            notify('Report deleted');
          }}
          onClose={() => setConfirm(null)}
        />
      )}
    </section>
  );
}
