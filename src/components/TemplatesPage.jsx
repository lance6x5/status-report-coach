import { useId, useRef, useState } from 'react';
import { normalizeTemplate, duplicateTemplate, exportTemplates, parseTemplatesImport, MAX_SECTIONS } from '../lib/templates.js';
import { downloadJson, readFileText } from '../lib/browser.js';
import { newId } from '../lib/id.js';
import ConfirmDialog from './ConfirmDialog.jsx';
import Icon from './Icons.jsx';

/** Editor for one custom template: name, ordered sections and rules. */
function TemplateEditor({ initial, onSave, onCancel }) {
  const uid = useId();
  const [name, setName] = useState(initial.name);
  const [sections, setSections] = useState(() => initial.sections.map((s) => ({ ...s, key: newId('k') })));
  const [rules, setRules] = useState(initial.rules.join('\n'));
  const [error, setError] = useState('');

  const update = (i, patch) => setSections((list) => list.map((s, j) => (j === i ? { ...s, ...patch } : s)));
  const move = (i, dir) =>
    setSections((list) => {
      const j = i + dir;
      if (j < 0 || j >= list.length) return list;
      const next = [...list];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const save = (e) => {
    e.preventDefault();
    const r = normalizeTemplate({
      id: initial.id,
      name,
      sections: sections.map(({ key, ...s }) => s), // eslint-disable-line no-unused-vars
      rules: rules.split('\n'),
    });
    if (!r.ok) return setError(r.error);
    onSave({ ...r.template, builtIn: false });
  };

  return (
    <form className="panel template-editor" onSubmit={save} aria-labelledby={`${uid}-h`}>
      <h2 id={`${uid}-h`}>Edit template</h2>
      <div className="field">
        <label htmlFor={`${uid}-name`}>Template name</label>
        <input id={`${uid}-name`} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} required />
      </div>
      <fieldset className="sections-edit">
        <legend>Sections, in order</legend>
        <ol>
          {sections.map((s, i) => (
            <li key={s.key} className="section-edit">
              <div className="grid-2">
                <div className="field">
                  <label htmlFor={`${uid}-${s.key}-n`}>Section {i + 1} name</label>
                  <input id={`${uid}-${s.key}-n`} value={s.name} onChange={(e) => update(i, { name: e.target.value })} maxLength={80} />
                </div>
                <div className="field">
                  <label htmlFor={`${uid}-${s.key}-k`}>Type</label>
                  <select id={`${uid}-${s.key}-k`} value={s.kind} onChange={(e) => update(i, { kind: e.target.value })}>
                    <option value="bullets">Bullet list</option>
                    <option value="summary">One-line overall status</option>
                  </select>
                </div>
              </div>
              <div className="field">
                <label htmlFor={`${uid}-${s.key}-g`}>Guidance for this section (optional)</label>
                <input id={`${uid}-${s.key}-g`} value={s.guidance} onChange={(e) => update(i, { guidance: e.target.value })} maxLength={400} />
              </div>
              <div className="actions start tight">
                <button type="button" className="btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move section ${i + 1} up`}>
                  <Icon name="up" size={18} /> Up
                </button>
                <button type="button" className="btn small" onClick={() => move(i, 1)} disabled={i === sections.length - 1} aria-label={`Move section ${i + 1} down`}>
                  <Icon name="down" size={18} /> Down
                </button>
                <button type="button" className="btn small danger" onClick={() => setSections((l) => l.filter((_, j) => j !== i))} disabled={sections.length === 1}>
                  Remove
                </button>
              </div>
            </li>
          ))}
        </ol>
        <button
          type="button"
          className="btn small"
          disabled={sections.length >= MAX_SECTIONS}
          onClick={() => setSections((l) => [...l, { id: '', name: 'New section', kind: 'bullets', guidance: '', key: newId('k') }])}
        >
          <Icon name="plus" size={18} /> Add section
        </button>
        <p className="small muted">Only one section can be the one-line overall status; extra ones become bullet lists.</p>
      </fieldset>
      <div className="field">
        <label htmlFor={`${uid}-rules`}>Writing rules (one per line)</label>
        <textarea id={`${uid}-rules`} rows={6} value={rules} onChange={(e) => setRules(e.target.value)} />
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={onCancel}>
          Cancel
        </button>
        <button type="submit" className="btn primary">
          Save template
        </button>
      </div>
    </form>
  );
}

/** Report templates: built-ins (read-only) and your own (edit, duplicate, import/export). */
export default function TemplatesPage({ templates, activeId, onSave, onDelete, onUse, notify }) {
  const uid = useId();
  const [editing, setEditing] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [importMsg, setImportMsg] = useState('');
  const fileRef = useRef(null);
  const custom = templates.filter((t) => !t.builtIn);

  const duplicate = async (t) => {
    const copy = duplicateTemplate(t, templates.map((x) => x.name));
    await onSave(copy);
    setEditing(copy);
    notify(`Created "${copy.name}"`);
  };

  const importFile = async (file) => {
    if (!file) return;
    try {
      const { templates: list, errors } = parseTemplatesImport(JSON.parse(await readFileText(file)));
      for (const t of list) await onSave(t);
      setImportMsg(
        `${list.length ? `Imported ${list.length} template${list.length === 1 ? '' : 's'}.` : 'No templates imported.'}${errors.length ? ` Skipped: ${errors.join(' ')}` : ''}`
      );
    } catch {
      setImportMsg('That file is not valid JSON.');
    } finally {
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  if (editing) {
    return (
      <TemplateEditor
        initial={editing}
        onCancel={() => setEditing(null)}
        onSave={async (t) => {
          await onSave(t);
          setEditing(null);
          notify('Template saved');
        }}
      />
    );
  }

  return (
    <section className="page" aria-labelledby={`${uid}-h`}>
      <div className="page-head">
      <h1 id={`${uid}-h`}>Templates</h1>
      <p className="muted">
        A template sets the report's section names, their order and the writing rules the AI follows. Built-in templates
        can't be changed: duplicate one to make your own.
      </p>
      </div>
      <ul className="template-list">
        {templates.map((t) => (
          <li key={t.id} className="report-row">
            <div className="row-main">
              <h2 className="row-title">
                {t.name} {t.builtIn ? <span className="badge">Built-in</span> : <span className="badge">Custom</span>}{' '}
                {t.id === activeId && <span className="badge active"><Icon name="check" size={14} /> In use</span>}
              </h2>
              <p className="small muted">{t.sections.map((s) => s.name).join(' · ')}</p>
              <p className="small muted">
                {t.rules.length} rule{t.rules.length === 1 ? '' : 's'}
              </p>
            </div>
            <div className="row-actions">
              <button type="button" className="btn small primary" onClick={() => onUse(t.id)}>
                Use
              </button>
              {!t.builtIn && (
                <button type="button" className="btn small" onClick={() => setEditing(t)}>
                  Edit
                </button>
              )}
              <button type="button" className="btn small" onClick={() => duplicate(t)}>
                Duplicate
              </button>
              <button type="button" className="btn small" onClick={() => downloadJson(exportTemplates([t]), `statuscraft-template-${t.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 40)}.json`)}>
                Export
              </button>
              {!t.builtIn && (
                <button type="button" className="btn small danger" onClick={() => setConfirm(t)}>
                  Delete
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>

      <div className="panel">
        <h2>Import and export</h2>
        <div className="actions start">
          <button type="button" className="btn" disabled={!custom.length} onClick={() => downloadJson(exportTemplates(custom), 'statuscraft-templates.json')}>
            Export all custom templates
          </button>
          <label className="btn file-label">
            Import templates (JSON)
            <input ref={fileRef} type="file" accept="application/json,.json" className="visually-hidden" onChange={(e) => importFile(e.target.files?.[0])} />
          </label>
        </div>
        <p className="small muted" role="status">
          {importMsg}
        </p>
      </div>

      {confirm && (
        <ConfirmDialog
          title="Delete this template?"
          message={`"${confirm.name}" will be deleted. Saved reports that used it will open with the standard template.`}
          confirmLabel="Delete template"
          danger
          onConfirm={async () => {
            await onDelete(confirm.id);
            notify('Template deleted');
          }}
          onClose={() => setConfirm(null)}
        />
      )}
    </section>
  );
}
