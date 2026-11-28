import { useId, useMemo, useState } from 'react';
import { TONES, LENGTHS, STATUSES, NOTES_MAX, buildReportPrompt, combinePrompt } from '../lib/prompt.js';
import { parseReply, emptyReport, isEmptyReport } from '../lib/report.js';
import { toPlainText, toTsv, toMarkdown, fileName } from '../lib/format.js';
import { suggestRag } from '../lib/rag.js';
import { restoreReport } from '../lib/redact.js';
import { seedFromReport } from '../lib/history.js';
import { findTemplate } from '../lib/templates.js';
import { blankDraft } from '../lib/draft.js';
import { copyText, downloadText } from '../lib/browser.js';
import { useStream } from '../hooks.js';
import ReportEditor, { RagPill } from './ReportEditor.jsx';
import RedactPanel from './RedactPanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import { GenerateDialog, ImproveDialog, PasteReplyDialog, aiTarget } from './Dialogs.jsx';

const SAMPLE_NOTES = `- beta rolled out to 500 pilot users mon, support tickets down ~20% vs last month
- payments vendor still hasn't signed the contract, legal chasing. if not signed by dec 4 go-live slips 2 wks
- perf testing done, p95 latency 180ms (target 250)
- need decision on extra QA contractor ($12k) by fri
- onboarding docs late, writer out sick
- next: start data migration dry run dec 1, owner: data team`;

/** The main workspace: options + notes on one side, the generated report on the other. */
export default function WritePage({ draft, setDraft, templates, template, reports, settings, onSettingsChange, keyStore, nameMap, setNameMap, onSave, notify }) {
  const uid = useId();
  const [view, setView] = useState('edit'); // edit | compare
  const [dialog, setDialog] = useState(null); // { type, ... }
  const [undo, setUndo] = useState(null); // { notes, audience } before last redaction
  const [parseNote, setParseNote] = useState('');
  const stream = useStream();
  const o = draft.options;
  const report = draft.report;
  const quick = useMemo(() => suggestRag(draft.notes), [draft.notes]);

  const setOptions = (patch) => setDraft((d) => ({ ...d, options: { ...d.options, ...patch } }));
  const setReport = (r) => setDraft((d) => ({ ...d, report: r }));
  const meta = { project: o.project, period: o.period, audience: o.audience };
  const hasPlaceholders = report && nameMap.size > 0 && [...nameMap.keys()].some((p) => JSON.stringify(report).includes(p));

  const reportPrompt = (format) => buildReportPrompt({ notes: draft.notes, options: o, template, format });

  const copyPrompt = async () => {
    const ok = await copyText(combinePrompt(reportPrompt('text')));
    notify(ok ? 'Prompt copied. Paste it into any AI chat tool, then use “Paste AI reply”.' : 'Copy failed');
  };

  /** Apply a parsed reply: keep the author's status if they set one. */
  const applyReply = (text, source) => {
    const { report: r, via, error } = parseReply(text, template);
    if (error) {
      if (source === 'ai') setParseNote(`${error} The raw reply is shown below so nothing is lost.`);
      return false;
    }
    if (o.status) r.overall.status = o.status;
    else if (!r.overall.status && r.rag) r.overall.status = r.rag.suggested;
    setDraft((d) => ({ ...d, report: r, source }));
    setParseNote(via === 'text' && source === 'ai' ? 'The AI did not reply in the expected format, so the text was matched to your sections. Check the result.' : '');
    return true;
  };

  const send = async (t) => {
    setParseNote('');
    const p = reportPrompt('json');
    const res = await stream.run(t.provider, { key: t.apiKey, model: t.model, maxTokens: t.maxTokens, system: p.system, prompt: p.user });
    if (res.error || res.stopped) return;
    if (applyReply(res.text, 'ai')) {
      notify('Report ready. Review and edit it before you share.');
      if (res.stopReason === 'max_tokens') setParseNote('The reply hit the max tokens limit and may be cut short. Raise “Max tokens” in AI settings if sections are missing.');
    }
  };

  const startFromLast = () => {
    const last = reports[0];
    if (!last) return;
    const seed = seedFromReport(last, findTemplate(templates, last.templateId));
    setDraft({ ...blankDraft(templates.some((t) => t.id === seed.templateId) ? seed.templateId : template.id), options: { ...o, ...seed.options }, notes: seed.notes });
    setNameMap(new Map());
    setUndo(null);
    stream.reset();
    notify('Started from your last saved report. Update what changed.');
  };

  const copyOut = async (kind) => {
    if (!report) return;
    const text = kind === 'tsv' ? toTsv(report, meta, template) : toPlainText(report, meta, template);
    const ok = await copyText(text);
    notify(ok ? (kind === 'tsv' ? 'Table copied (tab-separated). Paste into Excel or an email.' : 'Copied as plain text for Outlook, Teams or Word.') : 'Copy failed');
  };

  const noNotes = !draft.notes.trim();
  const running = stream.status === 'running';
  const t = aiTarget(settings, keyStore);

  const notesPanel = (
    <section className="panel" aria-labelledby={`${uid}-notes-h`}>
      <div className="panel-head">
        <h2 id={`${uid}-notes-h`}>Your notes</h2>
        <div className="actions start tight">
          <button type="button" className="btn small" onClick={() => setDialog({ type: 'last' })} disabled={!reports.length} title={reports.length ? '' : 'Save a report first'}>
            Start from last week's report
          </button>
          <button type="button" className="btn small" onClick={() => setDialog({ type: 'new' })}>
            New report
          </button>
        </div>
      </div>

      <div className="grid-2">
        <div className="field">
          <label htmlFor={`${uid}-project`}>Project name</label>
          <input id={`${uid}-project`} value={o.project} onChange={(e) => setOptions({ project: e.target.value })} maxLength={120} autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-period`}>Reporting period</label>
          <input id={`${uid}-period`} value={o.period} onChange={(e) => setOptions({ period: e.target.value })} maxLength={80} placeholder="e.g. Week of Nov 23" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-status`}>Overall status</label>
          <select id={`${uid}-status`} value={o.status} onChange={(e) => setOptions({ status: e.target.value })}>
            <option value="">Let the AI suggest</option>
            {STATUSES.map((s) => (
              <option key={s} value={s}>
                {s}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${uid}-aud`}>Audience</label>
          <input id={`${uid}-aud`} value={o.audience} onChange={(e) => setOptions({ audience: e.target.value })} maxLength={120} placeholder="e.g. Steering committee" autoComplete="off" />
        </div>
        <div className="field">
          <label htmlFor={`${uid}-tone`}>Tone</label>
          <select id={`${uid}-tone`} value={o.tone} onChange={(e) => setOptions({ tone: e.target.value })}>
            {Object.entries(TONES).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor={`${uid}-len`}>Length</label>
          <select id={`${uid}-len`} value={o.length} onChange={(e) => setOptions({ length: e.target.value })}>
            {Object.entries(LENGTHS).map(([k, v]) => (
              <option key={k} value={k}>
                {v.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field span-2">
          <label htmlFor={`${uid}-tpl`}>Template</label>
          <select id={`${uid}-tpl`} value={template.id} onChange={(e) => setDraft((d) => ({ ...d, templateId: e.target.value }))}>
            {templates.map((tp) => (
              <option key={tp.id} value={tp.id}>
                {tp.name}
                {tp.builtIn ? '' : ' (custom)'}
              </option>
            ))}
          </select>
          <p className="small muted hint">
            Sections: {template.sections.map((s) => s.name).join(' · ')}. <a href="#/templates">Edit templates</a>
          </p>
        </div>
      </div>

      <div className="field">
        <div className="field-head">
          <label htmlFor={`${uid}-notes`}>Rough notes, bullet fragments or meeting jottings</label>
          {noNotes && (
            <button type="button" className="link-btn small" onClick={() => setDraft((d) => ({ ...d, notes: SAMPLE_NOTES }))}>
              Try sample notes
            </button>
          )}
        </div>
        <textarea
          id={`${uid}-notes`}
          className="notes"
          rows={12}
          value={draft.notes}
          maxLength={NOTES_MAX}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          placeholder={'- shipped X to Y users\n- vendor late, go-live at risk\n- need decision on Z by Friday'}
        />
        <p className="small muted">
          {draft.notes.length.toLocaleString()} / {NOTES_MAX.toLocaleString()} characters · saved in this browser as you type
        </p>
      </div>

      <RedactPanel
        notes={draft.notes}
        audience={o.audience}
        mapSize={nameMap.size}
        canUndo={Boolean(undo)}
        notify={notify}
        onApply={({ notes, audience, map }) => {
          setUndo({ notes: draft.notes, audience: o.audience });
          setDraft((d) => ({ ...d, notes, options: { ...d.options, audience } }));
          setNameMap((m) => new Map([...m, ...map]));
        }}
        onUndo={() => {
          setDraft((d) => ({ ...d, notes: undo.notes, options: { ...d.options, audience: undo.audience } }));
          setUndo(null);
          notify('Redaction undone');
        }}
      />

      {quick.status && (
        <div className="quick-rag">
          <p>
            <strong>Quick check (on this device):</strong> <RagPill status={quick.status} /> {quick.rationale}
          </p>
          {quick.evidence.length > 0 && (
            <ul className="small muted">
              {quick.evidence.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div className="actions start generate-actions">
        {running ? (
          <button type="button" className="btn danger" onClick={stream.stop}>
            Stop
          </button>
        ) : (
          <button type="button" className="btn primary" disabled={noNotes} onClick={() => setDialog({ type: 'generate', prompt: reportPrompt('json') })}>
            Generate report…
          </button>
        )}
        <button type="button" className="btn" disabled={noNotes} onClick={copyPrompt}>
          Copy prompt
        </button>
        <button type="button" className="btn" onClick={() => setDialog({ type: 'paste' })}>
          Paste AI reply
        </button>
        {!report && (
          <button type="button" className="btn" onClick={() => setReport(emptyReport(template, o.status))}>
            Write it myself
          </button>
        )}
      </div>
      <p className="small muted">
        {t.missingKey
          ? `No ${t.provider.shortLabel} key set: use “Copy prompt” with any AI chat tool, or add your own key in AI settings.`
          : `Generate uses ${t.provider.shortLabel} (${t.model}). You'll see exactly what is sent before anything leaves your browser.`}
      </p>
    </section>
  );

  const comparePanel = (
    <section className="panel" aria-labelledby={`${uid}-orig-h`}>
      <h2 id={`${uid}-orig-h`}>Original notes</h2>
      <pre className="raw original" tabIndex={0}>
        {draft.notes || 'No notes yet.'}
      </pre>
    </section>
  );

  const reportPanel = (
    <section className="panel report-panel" aria-labelledby={`${uid}-rep-h`} aria-busy={running}>
      <div className="panel-head">
        <h2 id={`${uid}-rep-h`}>Report</h2>
        <div className="segmented-btns" role="group" aria-label="Layout">
          <button type="button" aria-pressed={view === 'edit'} onClick={() => setView('edit')}>
            Edit
          </button>
          <button type="button" aria-pressed={view === 'compare'} onClick={() => setView('compare')}>
            Side by side
          </button>
        </div>
      </div>

      <p className="small" role="status">
        {running ? `Writing with ${t.provider.shortLabel}… you can stop at any time.` : stream.status === 'done' && !report ? 'Stopped.' : ''}
      </p>
      {stream.error && (
        <p className="error" role="alert">
          {stream.error.message}{' '}
          {(stream.error.kind === 'invalid_key' || stream.error.kind === 'no_key') && <a href="#/settings">Open AI settings</a>}
        </p>
      )}
      {parseNote && (
        <p className="warning small" role="alert">
          {parseNote}
        </p>
      )}
      {(running || (parseNote && stream.output && isEmptyReport(report))) && (
        <pre className="raw ai-output" aria-label="AI reply so far" tabIndex={0}>
          {stream.output}
          {running && <span className="cursor" aria-hidden="true" />}
        </pre>
      )}

      {report ? (
        <>
          {hasPlaceholders && (
            <div className="notice small">
              <p>
                This report contains placeholders from “Redact names”.{' '}
                <button
                  type="button"
                  className="btn small"
                  onClick={() => {
                    setReport(restoreReport(report, nameMap));
                    notify('Real names put back (on this device only)');
                  }}
                >
                  Put real names back
                </button>
              </p>
            </div>
          )}
          <ReportEditor report={report} template={template} onChange={setReport} onImprove={(b) => setDialog({ type: 'improve', ...b })} />
          <div className="output-actions">
            <button type="button" className="btn primary" onClick={() => copyOut('text')}>
              Copy for Outlook / Teams / Word
            </button>
            <button type="button" className="btn" onClick={() => copyOut('tsv')}>
              Copy as table (Excel)
            </button>
            <button type="button" className="btn" onClick={() => downloadText(toMarkdown(report, meta, template), fileName(meta, 'md'), 'text/markdown')}>
              Export Markdown
            </button>
            <button type="button" className="btn" onClick={onSave}>
              {draft.reportId ? 'Update saved report' : 'Save report'}
            </button>
          </div>
          <p className="small muted">
            Copy gives plain text with “•” bullets and no markdown symbols. The table copy is tab-separated (Section, Item), so
            it pastes into Excel cells.
          </p>
        </>
      ) : (
        !running && (
          <div className="empty">
            <p>Your report will appear here.</p>
            <ol className="small muted steps">
              <li>Paste rough notes and pick a tone, length and template.</li>
              <li>Press “Generate report…” (your own AI key) or “Copy prompt” (any AI chat tool).</li>
              <li>Edit, improve bullets, then copy it into Outlook, Teams, Word or Excel.</li>
            </ol>
          </div>
        )
      )}
    </section>
  );

  return (
    <div className="write">
      <h1 className="visually-hidden">Write a status report</h1>
      <div className={`write-grid ${view}`}>
        {view === 'compare' ? comparePanel : notesPanel}
        {reportPanel}
      </div>

      {dialog?.type === 'generate' && (
        <GenerateDialog
          settings={settings}
          onSettingsChange={onSettingsChange}
          keyStore={keyStore}
          prompt={reportPrompt('json')}
          onSend={send}
          onCopyPrompt={() => {
            setDialog(null);
            copyPrompt();
          }}
          onClose={() => setDialog(null)}
          notify={notify}
        />
      )}
      {dialog?.type === 'improve' && (
        <ImproveDialog
          bulletText={dialog.text}
          sectionName={dialog.sectionName}
          options={o}
          settings={settings}
          keyStore={keyStore}
          notify={notify}
          onClose={() => setDialog(null)}
          onPick={(text) =>
            setDraft((d) => ({
              ...d,
              report: {
                ...d.report,
                sections: d.report.sections.map((s) =>
                  s.id === dialog.sectionId ? { ...s, bullets: s.bullets.map((b) => (b.id === dialog.bulletId ? { ...b, text } : b)) } : s
                ),
              },
            }))
          }
        />
      )}
      {dialog?.type === 'paste' && (
        <PasteReplyDialog
          onClose={() => setDialog(null)}
          onImport={(text) => {
            if (!applyReply(text, 'pasted')) return 'Could not find any report sections in that text. Check it is the AI reply, with section headings.';
            setDialog(null);
            notify('Reply imported. Review and edit it before you share.');
            return '';
          }}
        />
      )}
      {dialog?.type === 'last' && (
        <ConfirmDialog
          title="Start from last week's report?"
          message={`This replaces the current notes and report with your most recent saved report (${reports[0]?.options?.project || 'untitled'}) so you can update what changed. Save the current report first if you want to keep it.`}
          confirmLabel="Start from last report"
          onConfirm={startFromLast}
          onClose={() => setDialog(null)}
        />
      )}
      {dialog?.type === 'new' && (
        <ConfirmDialog
          title="Start a new report?"
          message="This clears the current notes and report. Saved reports are not affected."
          confirmLabel="Clear and start new"
          danger
          onConfirm={() => {
            setDraft(blankDraft(template.id));
            setNameMap(new Map());
            setUndo(null);
            setParseNote('');
            stream.reset();
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
