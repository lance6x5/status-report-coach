import { useId, useRef, useState } from 'react';
import { buildBackup, parseBackup, mergeById } from '../lib/backup.js';
import { replaceAll, clearAllData } from '../lib/db.js';
import { clearSettings } from '../lib/settings.js';
import { downloadJson, readFileText } from '../lib/browser.js';
import ConfirmDialog from './ConfirmDialog.jsx';

/** Export / import a JSON backup, and reset all data. */
export default function DataPage({ reports, templates, setReports, setCustomTemplates, onResetDone, notify }) {
  const uid = useId();
  const fileRef = useRef(null);
  const [pending, setPending] = useState(null); // parsed backup waiting for merge/replace choice
  const [mode, setMode] = useState('merge');
  const [msg, setMsg] = useState('');
  const [confirmReset, setConfirmReset] = useState(false);
  const custom = templates.filter((t) => !t.builtIn);

  const exportAll = () => {
    downloadJson(buildBackup({ reports, templates }), `statuscraft-backup-${new Date().toISOString().slice(0, 10)}.json`);
    notify('Backup downloaded');
  };

  const pick = async (file) => {
    if (!file) return;
    setMsg('');
    try {
      const parsed = parseBackup(JSON.parse(await readFileText(file)));
      if (!parsed.ok) setMsg(parsed.error);
      else setPending(parsed);
    } catch {
      setMsg('That file is not valid JSON.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const doImport = async () => {
    try {
      const nextReports = mergeById(reports, pending.reports, mode);
      const nextTemplates = mergeById(custom, pending.templates, mode);
      await replaceAll('reports', nextReports);
      await replaceAll('templates', nextTemplates);
      setReports(nextReports);
      setCustomTemplates(nextTemplates);
      setMsg(
        `Imported ${pending.reports.length} report${pending.reports.length === 1 ? '' : 's'} and ${pending.templates.length} template${pending.templates.length === 1 ? '' : 's'}${pending.skipped ? ` (${pending.skipped} invalid item${pending.skipped === 1 ? '' : 's'} skipped)` : ''}.`
      );
      setPending(null);
    } catch (e) {
      setMsg(e.message || 'Import failed.');
    }
  };

  return (
    <section aria-labelledby={`${uid}-h`}>
      <h1 id={`${uid}-h`}>Your data</h1>
      <p className="muted">
        Everything Statuscraft saves stays in this browser: saved reports, custom templates, the current draft and your
        settings. Back it up as a JSON file so nothing is trapped in one browser. API keys are never included in backups.
      </p>

      <div className="panel">
        <h2>Export</h2>
        <p className="small">
          {reports.length} saved report{reports.length === 1 ? '' : 's'} · {custom.length} custom template{custom.length === 1 ? '' : 's'}
        </p>
        <button type="button" className="btn primary" onClick={exportAll}>
          Download backup (JSON)
        </button>
      </div>

      <div className="panel">
        <h2>Import</h2>
        <label className="btn file-label">
          Choose a backup file
          <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => pick(e.target.files?.[0])} />
        </label>
        {pending && (
          <div className="import-review">
            <p>
              This backup has {pending.reports.length} report{pending.reports.length === 1 ? '' : 's'} and {pending.templates.length} custom template
              {pending.templates.length === 1 ? '' : 's'}.
            </p>
            <fieldset>
              <legend>How should it be imported?</legend>
              <label className="radio-row">
                <input type="radio" name={`${uid}-mode`} checked={mode === 'merge'} onChange={() => setMode('merge')} /> Merge: keep what's here and add
                the backup (same items are overwritten)
              </label>
              <label className="radio-row">
                <input type="radio" name={`${uid}-mode`} checked={mode === 'replace'} onChange={() => setMode('replace')} /> Replace: delete current
                reports and custom templates first
              </label>
            </fieldset>
            <div className="actions start">
              <button type="button" className="btn primary" onClick={doImport}>
                Import
              </button>
              <button type="button" className="btn" onClick={() => setPending(null)}>
                Cancel
              </button>
            </div>
          </div>
        )}
        <p className="small" role="status">
          {msg}
        </p>
      </div>

      <div className="panel danger-zone">
        <h2>Reset all data</h2>
        <p className="small">
          Deletes saved reports, custom templates, the current draft and settings from this browser. Remembered API keys are
          kept: remove them in <a href="#/settings">AI settings</a>.
        </p>
        <button type="button" className="btn danger" onClick={() => setConfirmReset(true)}>
          Reset all data…
        </button>
      </div>

      {confirmReset && (
        <ConfirmDialog
          title="Reset all data?"
          message="This permanently deletes your saved reports, custom templates, current draft and settings from this browser. Download a backup first if you might need them."
          confirmLabel="Delete everything"
          danger
          requireText="RESET"
          onConfirm={async () => {
            await clearAllData();
            clearSettings();
            setReports([]);
            setCustomTemplates([]);
            onResetDone();
            notify('All data deleted');
          }}
          onClose={() => setConfirmReset(false)}
        />
      )}
    </section>
  );
}
