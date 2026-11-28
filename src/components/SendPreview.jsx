import { useId, useMemo, useState } from 'react';
import { buildPreview } from '../lib/preview.js';
import { maskKey } from '../lib/keyStore.js';
import { hasEmail } from '../lib/redact.js';
import { SAFETY_TEXT } from '../lib/draft.js';

/**
 * Shows exactly what a bring-your-own-key request will send, before it is sent:
 * destination, model, masked key, the instructions and your text, and the raw
 * request body. Used inside the generate and improve dialogs.
 */
export default function SendPreview({ provider, model, maxTokens, apiKey, system, prompt }) {
  const uid = useId();
  const [tab, setTab] = useState('readable');
  const pv = useMemo(() => buildPreview(provider, { key: apiKey, model, maxTokens, system, prompt }), [provider, apiKey, model, maxTokens, system, prompt]);
  const emails = hasEmail(prompt);

  return (
    <div className="send-preview">
      <dl className="pv-facts">
        <div>
          <dt>Sent to</dt>
          <dd>
            <code>{pv.host}</code> ({provider.shortLabel})
          </dd>
        </div>
        <div>
          <dt>Model</dt>
          <dd>
            <code>{model}</code>
          </dd>
        </div>
        <div>
          <dt>Key</dt>
          <dd>{provider.needsKey ? <code>{maskKey(apiKey)}</code> : 'none (local Ollama)'}</dd>
        </div>
        <div>
          <dt>Size</dt>
          <dd>{pv.chars.toLocaleString()} characters</dd>
        </div>
      </dl>
      <p className="small muted">
        Only what is shown below is sent. Nothing else: no saved reports, no other notes, no other keys. Statuscraft has no
        server; the request goes straight from your browser to {pv.host}.
      </p>
      {emails && (
        <p className="warning small" role="alert">
          Your text still contains an email address. Consider using “Redact names” first.
        </p>
      )}
      <p className="warning small">{SAFETY_TEXT}</p>

      <div className="segmented-btns" role="group" aria-label="Preview format">
        <button type="button" aria-pressed={tab === 'readable'} onClick={() => setTab('readable')}>
          Readable
        </button>
        <button type="button" aria-pressed={tab === 'raw'} onClick={() => setTab('raw')}>
          Raw request
        </button>
      </div>
      {tab === 'readable' ? (
        <div className="pv-readable">
          <h3 id={`${uid}-sys`}>Instructions (system)</h3>
          <pre className="raw pv-box" tabIndex={0} aria-labelledby={`${uid}-sys`}>
            {system}
          </pre>
          <h3 id={`${uid}-usr`}>Your text (user message)</h3>
          <pre className="raw pv-box" tabIndex={0} aria-labelledby={`${uid}-usr`}>
            {prompt}
          </pre>
        </div>
      ) : (
        <pre className="raw pv-box" tabIndex={0} aria-label="Raw request">
          {`${pv.method} ${pv.url}\n`}
          {Object.entries(pv.headers)
            .map(([k, v]) => `${k}: ${v}`)
            .join('\n')}
          {`\n\n${pv.bodyText}`}
        </pre>
      )}
    </div>
  );
}
