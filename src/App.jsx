import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDebouncedEffect, useHashRoute, navigate } from './hooks.js';
import { loadSettings, saveSettings } from './lib/settings.js';
import { createKeyStore } from './lib/keyStore.js';
import { PROVIDER_IDS } from './lib/providers/index.js';
import { BUILT_IN_TEMPLATES, DEFAULT_TEMPLATE_ID, findTemplate } from './lib/templates.js';
import { getAll, put, remove, loadDraft, saveDraft } from './lib/db.js';
import { normalizeOptions } from './lib/prompt.js';
import { normalizeReport } from './lib/report.js';
import { sortReports } from './lib/history.js';
import { newId } from './lib/id.js';
import { blankDraft, SAFETY_TEXT } from './lib/draft.js';
import Header from './components/Header.jsx';
import Footer from './components/Footer.jsx';
import WritePage from './components/WritePage.jsx';
import ReportsPage from './components/ReportsPage.jsx';
import TemplatesPage from './components/TemplatesPage.jsx';
import SettingsPage from './components/SettingsPage.jsx';
import DataPage from './components/DataPage.jsx';
import AboutPage from './components/AboutPage.jsx';
import Icon from './components/Icons.jsx';

function restoreDraft() {
  const d = loadDraft();
  if (!d || typeof d !== 'object') return blankDraft();
  return {
    options: normalizeOptions(d.options),
    templateId: typeof d.templateId === 'string' ? d.templateId : DEFAULT_TEMPLATE_ID,
    notes: String(d.notes ?? ''),
    report: d.report ? normalizeReport(d.report) : null,
    reportId: typeof d.reportId === 'string' ? d.reportId : null,
    source: d.source || null,
  };
}

export default function App() {
  const route = useHashRoute();
  const [settings, setSettings] = useState(loadSettings);
  const keyStore = useMemo(() => createKeyStore(undefined, PROVIDER_IDS.filter((id) => id !== 'ollama')), []);
  const [, setKeyVersion] = useState(0);
  const [customTemplates, setCustomTemplates] = useState([]);
  const [reports, setReports] = useState([]);
  const [loaded, setLoaded] = useState(false);
  const [draft, setDraft] = useState(restoreDraft);
  // Redaction mapping (placeholder -> real value). Memory only, never saved or sent.
  const [nameMap, setNameMap] = useState(() => new Map());
  const [toast, setToast] = useState('');
  const toastTimer = useRef(null);

  const notify = useCallback((msg) => {
    setToast(msg);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 3500);
  }, []);

  useEffect(() => {
    let alive = true;
    Promise.all([getAll('templates'), getAll('reports')]).then(([t, r]) => {
      if (!alive) return;
      setCustomTemplates(t.filter((x) => x && x.id && !x.builtIn));
      setReports(sortReports(r.filter((x) => x && x.id && x.report)));
      setLoaded(true);
    });
    return () => {
      alive = false;
    };
  }, []);

  // Theme: 'system' follows prefers-color-scheme; otherwise force light/dark.
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') root.removeAttribute('data-theme');
    else root.setAttribute('data-theme', settings.theme);
  }, [settings.theme]);

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  useDebouncedEffect(() => saveDraft(draft), [draft], 400);

  const templates = useMemo(() => [...BUILT_IN_TEMPLATES, ...customTemplates], [customTemplates]);
  const template = findTemplate(templates, draft.templateId);

  const saveTemplate = async (t) => {
    await put('templates', t);
    setCustomTemplates((list) => [...list.filter((x) => x.id !== t.id), t]);
  };
  const deleteTemplate = async (id) => {
    await remove('templates', id);
    setCustomTemplates((list) => list.filter((x) => x.id !== id));
    if (draft.templateId === id) setDraft((d) => ({ ...d, templateId: DEFAULT_TEMPLATE_ID }));
  };

  /** Save the current draft's report to history (create or update). */
  const saveReport = async () => {
    if (!draft.report) return;
    const now = Date.now();
    const existing = reports.find((r) => r.id === draft.reportId);
    const rec = {
      id: existing ? existing.id : newId('r'),
      createdAt: existing ? existing.createdAt : now,
      updatedAt: now,
      options: draft.options,
      templateId: template.id,
      notes: draft.notes,
      report: draft.report,
    };
    try {
      await put('reports', rec);
      setReports((list) => sortReports([...list.filter((r) => r.id !== rec.id), rec]));
      setDraft((d) => ({ ...d, reportId: rec.id }));
      notify(existing ? 'Report updated in your saved reports' : 'Report saved on this device');
    } catch (e) {
      notify(e.message || 'Could not save the report');
    }
  };
  const deleteReport = async (id) => {
    await remove('reports', id);
    setReports((list) => list.filter((r) => r.id !== id));
    if (draft.reportId === id) setDraft((d) => ({ ...d, reportId: null }));
  };

  const page = route.split('?')[0];
  let content;
  if (page === '/reports') {
    content = (
      <ReportsPage
        reports={reports}
        templates={templates}
        loaded={loaded}
        onOpen={(rec) => {
          setDraft({ options: normalizeOptions(rec.options), templateId: rec.templateId, notes: rec.notes, report: rec.report, reportId: rec.id, source: 'saved' });
          navigate('/');
        }}
        onDelete={deleteReport}
        notify={notify}
      />
    );
  } else if (page === '/templates') {
    content = (
      <TemplatesPage
        templates={templates}
        activeId={template.id}
        onSave={saveTemplate}
        onDelete={deleteTemplate}
        onUse={(id) => {
          setDraft((d) => ({ ...d, templateId: id }));
          navigate('/');
        }}
        notify={notify}
      />
    );
  } else if (page === '/settings') {
    content = (
      <SettingsPage settings={settings} onChange={updateSettings} keyStore={keyStore} onKeyChange={() => setKeyVersion((v) => v + 1)} notify={notify} />
    );
  } else if (page === '/data') {
    content = (
      <DataPage
        reports={reports}
        templates={templates}
        setReports={(r) => setReports(sortReports(r))}
        setCustomTemplates={setCustomTemplates}
        onResetDone={() => {
          setDraft(blankDraft());
          setNameMap(new Map());
          setSettings(loadSettings());
        }}
        notify={notify}
      />
    );
  } else if (page === '/about') {
    content = <AboutPage />;
  } else {
    content = (
      <WritePage
        draft={draft}
        setDraft={setDraft}
        templates={templates}
        template={template}
        reports={reports}
        settings={settings}
        onSettingsChange={updateSettings}
        keyStore={keyStore}
        nameMap={nameMap}
        setNameMap={setNameMap}
        onSave={saveReport}
        notify={notify}
      />
    );
  }

  return (
    <div className="app">
      <a className="skip-link" href="#main" onClick={(e) => { e.preventDefault(); document.getElementById('main')?.focus(); }}>
        Skip to content
      </a>
      <Header route={page} />
      <p className="safety-banner" role="note">
        <Icon name="info" size={18} /> <span>{SAFETY_TEXT}</span>
      </p>
      <main id="main" tabIndex={-1} className="main">
        {content}
      </main>
      <Footer />
      <div className="toast" role="status" aria-live="polite">
        {toast && <span key={toast}>{toast}</span>}
      </div>
    </div>
  );
}
