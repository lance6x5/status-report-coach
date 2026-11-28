import { useId, useState } from 'react';
import Modal from './Modal.jsx';
import ModelFields from './ModelFields.jsx';
import SendPreview from './SendPreview.jsx';
import { clampMaxTokens, getProvider, KEY_NOTICE } from '../lib/providers/index.js';
import { effectiveModel } from '../lib/settings.js';
import { buildImprovePrompt, combinePrompt } from '../lib/prompt.js';
import { parseAlternatives } from '../lib/report.js';
import { copyText } from '../lib/browser.js';
import { useStream } from '../hooks.js';

/** Resolve the provider, model, key and token limit from settings. */
export function aiTarget(settings, keyStore) {
  const provider = getProvider(settings.provider);
  return {
    provider,
    model: effectiveModel(settings, provider.id),
    apiKey: provider.needsKey ? keyStore.get(provider.id) : '',
    maxTokens: clampMaxTokens(settings.maxTokens),
    missingKey: provider.needsKey && !keyStore.get(provider.id),
  };
}

function MissingKey({ provider, onCopyPrompt }) {
  return (
    <div className="notice" role="note">
      <p>
        To send this with {provider.shortLabel}, add your own API key in <a href="#/settings">AI settings</a>.
      </p>
      {onCopyPrompt && (
        <p>
          No key? <button type="button" className="link-btn" onClick={onCopyPrompt}>Copy the prompt</button> and paste it
          into any AI chat tool instead.
        </p>
      )}
    </div>
  );
}

/** Confirm step before generating a report: pick provider/model, review exactly what is sent, then Send. */
export function GenerateDialog({ settings, onSettingsChange, keyStore, prompt, onSend, onCopyPrompt, onClose, notify }) {
  const t = aiTarget(settings, keyStore);
  return (
    <Modal title="Review before sending" onClose={onClose} wide>
      <p className="small muted">{KEY_NOTICE}</p>
      <ModelFields settings={settings} onChange={onSettingsChange} getKey={(id) => keyStore.get(id)} notify={notify} compact />
      {t.missingKey ? (
        <MissingKey provider={t.provider} onCopyPrompt={onCopyPrompt} />
      ) : (
        <SendPreview provider={t.provider} model={t.model} maxTokens={t.maxTokens} apiKey={t.apiKey} system={prompt.system} prompt={prompt.user} />
      )}
      <div className="actions">
        <button type="button" className="btn" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn primary"
          disabled={t.missingKey}
          onClick={() => {
            onClose();
            onSend(t);
          }}
        >
          Send to {t.provider.shortLabel}
        </button>
      </div>
    </Modal>
  );
}

/** "Improve this bullet": preview, send, then pick one of 2-3 alternatives. */
export function ImproveDialog({ bulletText, sectionName, options, settings, keyStore, onPick, onClose, notify }) {
  const uid = useId();
  const t = aiTarget(settings, keyStore);
  const prompt = buildImprovePrompt({ bullet: bulletText, sectionName, options });
  const stream = useStream();
  const [alts, setAlts] = useState(null);
  const [parseError, setParseError] = useState('');

  const send = async () => {
    setAlts(null);
    setParseError('');
    const res = await stream.run(t.provider, { key: t.apiKey, model: t.model, maxTokens: Math.min(t.maxTokens, 1024), system: prompt.system, prompt: prompt.user });
    if (res.error || res.stopped) return;
    const list = parseAlternatives(res.text);
    if (list.length) setAlts(list);
    else setParseError('The reply did not contain any alternatives. Try again, or edit the bullet yourself.');
  };

  const copyPrompt = async () => {
    const text = combinePrompt(buildImprovePrompt({ bullet: bulletText, sectionName, options, format: 'text' }));
    notify((await copyText(text)) ? 'Prompt copied. Paste it into any AI chat tool.' : 'Copy failed');
  };

  return (
    <Modal title="Improve this bullet" onClose={onClose} wide>
      <p className="small muted">Section: {sectionName}</p>
      <blockquote className="quote">{bulletText}</blockquote>

      {alts ? (
        <section aria-labelledby={`${uid}-alts`}>
          <h3 id={`${uid}-alts`}>Pick an alternative</h3>
          <ol className="alts">
            {alts.map((a) => (
              <li key={a}>
                <p>{a}</p>
                <button
                  type="button"
                  className="btn small primary"
                  onClick={() => {
                    onPick(a);
                    onClose();
                  }}
                >
                  Use this
                </button>
              </li>
            ))}
          </ol>
          <div className="actions start">
            <button type="button" className="btn small" onClick={send}>
              Try again
            </button>
          </div>
        </section>
      ) : t.missingKey ? (
        <MissingKey provider={t.provider} onCopyPrompt={copyPrompt} />
      ) : (
        <>
          {stream.status !== 'running' && (
            <SendPreview provider={t.provider} model={t.model} maxTokens={Math.min(t.maxTokens, 1024)} apiKey={t.apiKey} system={prompt.system} prompt={prompt.user} />
          )}
          {stream.status === 'running' && (
            <pre className="raw ai-output" aria-busy="true" aria-label="AI reply so far" tabIndex={0}>
              {stream.output}
              <span className="cursor" aria-hidden="true" />
            </pre>
          )}
        </>
      )}

      <p className="small" role="status">
        {stream.status === 'running' ? `Asking ${t.provider.shortLabel}…` : ''}
      </p>
      {stream.error && (
        <p className="error" role="alert">
          {stream.error.message}
        </p>
      )}
      {parseError && (
        <p className="error" role="alert">
          {parseError}
        </p>
      )}

      <div className="actions">
        <button type="button" className="btn" onClick={copyPrompt}>
          Copy prompt
        </button>
        {stream.status === 'running' ? (
          <button type="button" className="btn danger" onClick={stream.stop}>
            Stop
          </button>
        ) : (
          !alts &&
          !t.missingKey && (
            <button type="button" className="btn primary" onClick={send}>
              Send to {t.provider.shortLabel}
            </button>
          )
        )}
      </div>
    </Modal>
  );
}

/** Paste a reply from any AI chat tool (the no-key path) and turn it into an editable report. */
export function PasteReplyDialog({ onImport, onClose }) {
  const uid = useId();
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  return (
    <Modal title="Paste AI reply" onClose={onClose} wide>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (text.trim()) setError(onImport(text) || '');
        }}
      >
        <div className="field">
          <label htmlFor={`${uid}-t`}>Reply from your AI chat tool</label>
          <textarea id={`${uid}-t`} rows={14} value={text} onChange={(e) => setText(e.target.value)} autoFocus />
        </div>
        <p className="small muted">
          Section headings are matched to your template. Plain text, markdown or the JSON format all work. Nothing is sent
          anywhere: the reply is read on this device.
        </p>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="actions">
          <button type="button" className="btn" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn primary" disabled={!text.trim()}>
            Use this reply
          </button>
        </div>
      </form>
    </Modal>
  );
}
