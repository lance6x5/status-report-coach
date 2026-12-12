import { useId, useMemo, useState } from 'react';
import { TONES, LENGTHS, STATUSES, NOTES_MAX, buildReportPrompt, combinePrompt } from '../lib/prompt.js';
import { parseReply, emptyReport, isEmptyReport } from '../lib/report.js';
import { toPlainText, toTsv, toMarkdown, toHtml, fileName } from '../lib/format.js';
import { suggestRag } from '../lib/rag.js';
import { buildOutlook } from '../lib/outlook.js';
import { restoreReport } from '../lib/redact.js';
import { seedFromReport } from '../lib/history.js';
import { findTemplate } from '../lib/templates.js';
import { blankDraft } from '../lib/draft.js';
import { copyText, copyRich, downloadText } from '../lib/browser.js';
import { useStream } from '../hooks.js';
import ReportEditor from './ReportEditor.jsx';
import BroadcastView from './BroadcastView.jsx';
import RedactPanel from './RedactPanel.jsx';
import ConfirmDialog from './ConfirmDialog.jsx';
import Icon from './Icons.jsx';
import { FORECAST, WeatherSymbol, Isobars, OutlookStrip } from './Forecast.jsx';
import { GenerateDialog, ImproveDialog, PasteReplyDialog, aiTarget } from './Dialogs.jsx';

const SAMPLE_NOTES = `- beta rolled out to 500 pilot users mon, support tickets down ~20% vs last month
- payments vendor still hasn't signed the contract, legal chasing. if not signed by dec 4 go-live slips 2 wks
- perf testing done, p95 latency 180ms (target 250)
- need decision on extra QA contractor ($12k) by fri
- onboarding docs late, writer out sick
- next: start data migration dry run dec 1, owner: data team`;

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || '');

/** Segmented radio group (tone, length): real radio inputs, styled as one control. */
function Segmented({ legend, name, value, options, onChange }) {
  return (
    <fieldset className="segmented">
      <legend>{legend}</legend>
      <div className="segmented-track">
        {options.map(([k, label]) => (
          <label key={k} className={value === k ? 'on' : ''}>
            <input type="radio" name={name} value={k} checked={value === k} onChange={() => onChange(k)} />
            <span>{label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** The main workspace: notes and options on one side, the generated report on the other. */
export default function WritePage({ draft, setDraft, templates, template, reports, settings, onSettingsChange, keyStore, nameMap, setNameMap, onSave, notify }) {
  const uid = useId();
  const [view, setView] = useState('edit'); // edit | preview | compare
  const [dialog, setDialog] = useState(null); // { type, ... }
  const [undo, setUndo] = useState(null); // { notes, audience } before last redaction
  const [parseNote, setParseNote] = useState('');
  const stream = useStream();
  const o = draft.options;
  const report = draft.report;
  const quick = useMemo(() => suggestRag(draft.notes), [draft.notes]);
  const outlook = useMemo(() => buildOutlook(report), [report]);

  const setOptions = (patch) => setDraft((d) => ({ ...d, options: { ...d.options, ...patch } }));
  const setReport = (r) => setDraft((d) => ({ ...d, report: r }));
  const meta = { project: o.project, period: o.period, audience: o.audience };
  const hasPlaceholders = report && nameMap.size > 0 && [...nameMap.keys()].some((p) => JSON.stringify(report).includes(p));

  const reportPrompt = (format) => buildReportPrompt({ notes: draft.notes, options: o, template, format });

  const copyPrompt = async () => {
    const ok = await copyText(combinePrompt(reportPrompt('text')));
    notify(ok ? 'Prompt copied. Paste it into any AI chat tool, then use “Paste AI reply”.' : 'Copy failed. Select the text and copy it yourself.');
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
    setView((v) => (v === 'compare' ? v : 'edit'));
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
    if (kind === 'html') {
      const ok = await copyRich(toHtml(report, meta, template), toPlainText(report, meta, template));
      notify(ok ? 'Copied with formatting: headings and bullets paste into Outlook, Teams and Word.' : 'Copy failed');
      return;
    }
    const text = kind === 'tsv' ? toTsv(report, meta, template) : toPlainText(report, meta, template);
    const ok = await copyText(text);
    notify(ok ? (kind === 'tsv' ? 'Table copied (tab-separated). Paste into Excel or an email.' : 'Copied as plain text for Outlook, Teams or Word.') : 'Copy failed');
  };

  const noNotes = !draft.notes.trim();
  const running = stream.status === 'running';
  const t = aiTarget(settings, keyStore);
  const hasKey = !t.missingKey;
  const openGenerate = () => setDialog({ type: 'generate' });
  const primary = () => {
    if (noNotes || running) return;
    if (hasKey) openGenerate();
    else copyPrompt();
  };
  const primaryLabel = hasKey ? 'Generate report…' : 'Copy prompt';
  const shortcut = isMac ? '⌘ Enter' : 'Ctrl Enter';

  const notesPanel = (
    <section className="panel notes-panel" aria-labelledby={`${uid}-notes-h`}>
      <div className="panel-head">
        <h2 id={`${uid}-notes-h`}>Your notes</h2>
        <div className="actions tight">
          <button type="button" className="btn small ghost" onClick={() => setDialog({ type: 'last' })} disabled={!reports.length} title={reports.length ? '' : 'Save a report first'}>
            <Icon name="refresh" size={18} /> Start from last report
          </button>
          <button type="button" className="btn small ghost" onClick={() => setDialog({ type: 'new' })}>
            <Icon name="doc" size={18} /> New report
          </button>
        </div>
      </div>

      <div className="field notes-field">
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
          rows={11}
          value={draft.notes}
          maxLength={NOTES_MAX}
          onChange={(e) => setDraft((d) => ({ ...d, notes: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              primary();
            }
          }}
          aria-describedby={`${uid}-notes-foot`}
          placeholder={'- shipped X to Y users\n- vendor late, go-live at risk\n- need decision on Z by Friday'}
        />
        <p id={`${uid}-notes-foot`} className="small muted field-foot">
          <span>
            {draft.notes.length.toLocaleString()} / {NOTES_MAX.toLocaleString()} characters · saved in this browser as you type
          </span>
          <span className="kbd-hint">
            <kbd>{shortcut}</kbd> {hasKey ? 'generates' : 'copies the prompt'}
          </span>
        </p>
      </div>

      {quick.status && (
        <div className={`early-forecast ${FORECAST[quick.status].cls}`}>
          <WeatherSymbol status={quick.status} size={40} />
          <div>
            <p>
              <strong>Early forecast from your notes:</strong> {FORECAST[quick.status].sky.toLowerCase()}, {FORECAST[quick.status].word.toLowerCase()} ({quick.status}).{' '}
              <span className="muted">{quick.rationale}</span>
            </p>
            {quick.evidence.length > 0 && (
              <ul className="small muted">
                {quick.evidence.map((e) => (
                  <li key={e}>{e}</li>
                ))}
              </ul>
            )}
            <p className="small muted">A keyword check on this device. You decide the final status.</p>
          </div>
        </div>
      )}

      <fieldset className="group">
        <legend>Report details</legend>
        <div className="grid-3">
          <div className="field">
            <label htmlFor={`${uid}-project`}>Project name</label>
            <input id={`${uid}-project`} value={o.project} onChange={(e) => setOptions({ project: e.target.value })} maxLength={120} placeholder="e.g. Phoenix" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-period`}>Reporting period</label>
            <input id={`${uid}-period`} value={o.period} onChange={(e) => setOptions({ period: e.target.value })} maxLength={80} placeholder="e.g. Week of Nov 23" autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor={`${uid}-aud`}>Audience</label>
            <input id={`${uid}-aud`} value={o.audience} onChange={(e) => setOptions({ audience: e.target.value })} maxLength={120} placeholder="e.g. Steering committee" autoComplete="off" />
          </div>
        </div>
      </fieldset>

      <fieldset className="group">
        <legend>Style</legend>
        <div className="grid-2">
          <Segmented legend="Tone" name={`${uid}-tone`} value={o.tone} options={Object.entries(TONES).map(([k, v]) => [k, v.label])} onChange={(tone) => setOptions({ tone })} />
          <Segmented legend="Length" name={`${uid}-len`} value={o.length} options={Object.entries(LENGTHS).map(([k, v]) => [k, v.label])} onChange={(length) => setOptions({ length })} />
          <div className="field">
            <label htmlFor={`${uid}-status`}>Overall status</label>
            <select id={`${uid}-status`} value={o.status} onChange={(e) => setOptions({ status: e.target.value })}>
              <option value="">Let the AI suggest</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s}: {FORECAST[s].word.toLowerCase()} ({FORECAST[s].sky.toLowerCase()})
                </option>
              ))}
            </select>
          </div>
          <div className="field">
            <label htmlFor={`${uid}-tpl`}>Template</label>
            <select id={`${uid}-tpl`} value={template.id} onChange={(e) => setDraft((d) => ({ ...d, templateId: e.target.value }))} aria-describedby={`${uid}-tpl-hint`}>
              {templates.map((tp) => (
                <option key={tp.id} value={tp.id}>
                  {tp.name}
                  {tp.builtIn ? '' : ' (custom)'}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p id={`${uid}-tpl-hint`} className="small muted hint">
          Sections: {template.sections.map((s) => s.name).join(' · ')}. <a href="#/templates">Edit templates</a>
        </p>
      </fieldset>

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

      <div className="generate-bar">
        <div className="actions start tight">
          {running ? (
            <button type="button" className="btn danger" onClick={stream.stop}>
              <Icon name="close" size={18} /> Stop writing
            </button>
          ) : hasKey ? (
            <>
              <button type="button" className="btn primary" disabled={noNotes} onClick={openGenerate}>
                <Icon name="sparkle" size={18} /> Generate report…
              </button>
              <button type="button" className="btn" disabled={noNotes} onClick={copyPrompt}>
                <Icon name="copy" size={18} /> Copy prompt
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn primary" disabled={noNotes} onClick={copyPrompt}>
                <Icon name="copy" size={18} /> Copy prompt
              </button>
              <button type="button" className="btn" onClick={() => setDialog({ type: 'paste' })}>
                <Icon name="clipboard" size={18} /> Paste AI reply
              </button>
            </>
          )}
        </div>
        <p className="small muted more-paths">
          {hasKey ? (
            <button type="button" className="link-btn" onClick={() => setDialog({ type: 'paste' })}>
              Paste AI reply
            </button>
          ) : (
            <button type="button" className="link-btn" disabled={noNotes} onClick={openGenerate}>
              Generate with your own key…
            </button>
          )}
          {!report && (
            <>
              <span aria-hidden="true"> · </span>
              <button type="button" className="link-btn" onClick={() => setReport(emptyReport(template, o.status))}>
                Write it myself
              </button>
            </>
          )}
        </p>
        <p className="small muted">
          {hasKey
            ? `Generate uses ${t.provider.shortLabel} (${t.model}). You'll see exactly what is sent before anything leaves your browser.`
            : `No ${t.provider.shortLabel} key set. Copy the prompt into any AI chat tool, then paste its reply back here. Or add your own key in AI settings.`}
        </p>
      </div>
    </section>
  );

  const comparePanel = (
    <section className="panel" aria-labelledby={`${uid}-orig-h`}>
      <div className="panel-head">
        <h2 id={`${uid}-orig-h`}>Original notes</h2>
      </div>
      <pre className="raw original" tabIndex={0}>
        {draft.notes || 'No notes yet.'}
      </pre>
    </section>
  );

  const VIEWS = [
    ['edit', 'Edit', 'pencil'],
    ['preview', 'Preview', 'screen'],
    ['compare', 'Compare with notes', 'columns'],
  ];

  const reportPanel = (
    <section className="panel report-panel" aria-labelledby={`${uid}-rep-h`} aria-busy={running}>
      <div className="panel-head">
        <h2 id={`${uid}-rep-h`}>Report</h2>
        <div className="view-switch" role="group" aria-label="Report view">
          {VIEWS.map(([k, label, icon]) => (
            <button key={k} type="button" aria-pressed={view === k} disabled={!report && k === 'preview'} onClick={() => setView(k)}>
              <Icon name={icon} size={18} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <p className="small stream-status" role="status">
        {running ? `Writing with ${t.provider.shortLabel}… you can stop at any time.` : stream.status === 'done' && !report ? 'Stopped.' : ''}
      </p>
      {stream.error && (
        <p className="error" role="alert">
          <Icon name="alert" size={18} /> {stream.error.message}{' '}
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
          {view === 'preview' ? (
            <BroadcastView report={report} meta={meta} template={template} outlook={outlook} />
          ) : (
            <>
              <ReportEditor report={report} template={template} onChange={setReport} onImprove={(b) => setDialog({ type: 'improve', ...b })} />
              <OutlookStrip items={outlook} id={`${uid}-outlook`} />
            </>
          )}
          <div className="output-actions">
            <div className="actions start tight">
              <button type="button" className="btn primary" onClick={() => copyOut('text')}>
                <Icon name="copy" size={18} /> Copy for Outlook / Teams / Word
              </button>
              <button type="button" className="btn" onClick={() => copyOut('html')}>
                <Icon name="doc" size={18} /> Copy with formatting
              </button>
              <button type="button" className="btn" onClick={onSave}>
                <Icon name="save" size={18} /> {draft.reportId ? 'Update saved report' : 'Save report'}
              </button>
            </div>
            <div className="actions start tight">
              <button type="button" className="btn small ghost" onClick={() => copyOut('tsv')}>
                <Icon name="table" size={18} /> Copy as table (Excel)
              </button>
              <button type="button" className="btn small ghost" onClick={() => downloadText(toMarkdown(report, meta, template), fileName(meta, 'md'), 'text/markdown')}>
                <Icon name="markdown" size={18} /> Export Markdown
              </button>
            </div>
            <p className="small muted">
              Plain copy uses “•” bullets and no markdown symbols. “With formatting” pastes real headings and bullet lists. The
              table copy is tab-separated (Section, Item), so it pastes into Excel cells.
            </p>
          </div>
        </>
      ) : (
        !running && (
          <div className="forecast-empty">
            <Isobars className="fe-isobars" />
            <div className="fe-body">
              <h3>No report yet</h3>
              <p>Paste your rough notes, then let an AI draft the report. You review it, set the forecast and copy it into email.</p>
              <ol className="fe-steps">
                <li>Paste notes and pick a tone, length and template.</li>
                <li>{hasKey ? 'Press “Generate report…” to use your own AI key.' : 'Press “Copy prompt”, paste it into any AI chat tool, then “Paste AI reply”.'}</li>
                <li>Edit, improve bullets, then copy it into Outlook, Teams, Word or Excel.</li>
              </ol>
              <ul className="fe-legend" aria-label="What the forecast means">
                {STATUSES.map((s) => (
                  <li key={s}>
                    <WeatherSymbol status={s} size={32} />
                    <span>
                      <strong>{FORECAST[s].sky}</strong> {FORECAST[s].word.toLowerCase()} ({s})
                    </span>
                  </li>
                ))}
              </ul>
              <div className="actions start">
                {noNotes ? (
                  <button type="button" className="btn primary" onClick={() => setDraft((d) => ({ ...d, notes: SAMPLE_NOTES }))}>
                    Try sample notes
                  </button>
                ) : (
                  <button type="button" className="btn primary" onClick={primary}>
                    {primaryLabel}
                  </button>
                )}
              </div>
            </div>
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
            setView('edit');
          }}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}

