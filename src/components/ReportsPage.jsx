import { useId, useState } from 'react';
import { reportTitle, formatDate } from '../lib/history.js';
import { findTemplate } from '../lib/templates.js';
import { toMarkdown, toPlainText, fileName } from '../lib/format.js';
import { copyText, downloadText } from '../lib/browser.js';
import { RagPill } from './ReportEditor.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';

/** Saved reports (stored in this browser). */
export default function ReportsPage({ reports, templates, loaded, onOpen, onDelete, notify }) {
  const uid = useId();
  const [query, setQuery] = useState('');
  const [confirm, setConfirm] = useState(null);
  const q = query.trim().toLowerCase();
  const list = q ? reports.filter((r) => `${reportTitle(r)} ${r.options?.audience || ''}`.toLowerCase().includes(q)) : reports;

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Saved reports</h1>
      <p className="muted">
        Reports you save are kept in this browser only. Open one to edit it, or use “Start from last week's report” on the
        Write page to build this week's update from the most recent one.
      </p>
      {reports.length > 3 && (
        <div className="field">
          <label htmlFor={`${uid}-q`}>Filter by project, period or audience</label>
          <input id={`${uid}-q`} type="search" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      )}
      {!loaded ? (
        <p>Loading…</p>
      ) : list.length === 0 ? (
        <div className="empty">
          <p>{reports.length ? 'No reports match that filter.' : 'No saved reports yet.'}</p>
          {!reports.length && (
            <p>
              <a className="btn primary" href="#/">
                Write a report
              </a>
            </p>
          )}
        </div>
      ) : (
        <ul className="report-list">
          {list.map((r) => {
            const tpl = findTemplate(templates, r.templateId);
            const meta = { project: r.options?.project, period: r.options?.period, audience: r.options?.audience };
            return (
              <li key={r.id} className="report-row">
                <div className="row-main">
                  <h2 className="row-title">
                    <button type="button" className="link-btn" onClick={() => onOpen(r)}>
                      {reportTitle(r)}
                    </button>
                  </h2>
                  <p className="small muted">
                    <RagPill status={r.report.overall.status} /> {r.report.overall.summary || 'No summary'}
                  </p>
                  <p className="small muted">
                    Updated {formatDate(r.updatedAt)} · {tpl.name}
                    {r.options?.audience ? ` · for ${r.options.audience}` : ''}
                  </p>
                </div>
                <div className="row-actions">
                  <button type="button" className="btn small" onClick={() => onOpen(r)}>
                    Open
                  </button>
                  <button
                    type="button"
                    className="btn small"
                    onClick={async () => notify((await copyText(toPlainText(r.report, meta, tpl))) ? 'Copied as plain text' : 'Copy failed')}
                  >
                    Copy
                  </button>
                  <button type="button" className="btn small" onClick={() => downloadText(toMarkdown(r.report, meta, tpl), fileName(meta, 'md', new Date(r.updatedAt)), 'text/markdown')}>
                    Markdown
                  </button>
                  <button type="button" className="btn small danger" onClick={() => setConfirm(r)}>
                    Delete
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
