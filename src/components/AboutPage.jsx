import { PROVIDERS } from '../lib/providers/index.js';
import { SAFETY_TEXT } from '../lib/draft.js';

const host = (origin) => origin.replace(/^https?:\/\//, '');

/** How it works, privacy, AI providers and safety. */
export default function AboutPage() {
  return (
    <section className="about" aria-labelledby="about-h">
      <h1 id="about-h">About Statuscraft</h1>
      <p className="lead">
        Statuscraft turns rough project notes into clear, outcome-first status reports: each bullet leads with the result or
        business impact, then the activity behind it.
      </p>

      <div className="panel">
        <h2>How it works</h2>
        <ol>
          <li>Paste your notes and set the project, period, status, audience, tone, length and template.</li>
          <li>
            Optional: use <strong>Redact names</strong> to swap names and email addresses for placeholders like [NAME 1] before
            anything is sent.
          </li>
          <li>
            <strong>Generate report…</strong> shows exactly what will be sent, then calls the AI provider you chose with your own
            API key, straight from your browser. Or use <strong>Copy prompt</strong> to paste the full instructions into any AI
            chat tool, then <strong>Paste AI reply</strong> to bring the answer back.
          </li>
          <li>Edit the report, use “Improve” on any bullet for 2 to 3 alternative phrasings, and put real names back locally. Set the forecast: Sunny (Green, on track), Cloudy (Amber, at risk) or Storm (Red, blocked).</li>
          <li>Check it in <strong>Preview</strong>. The outlook strip lists the next five dates found in your bullets, worked out on this device.</li>
          <li>Copy it as plain text or with formatting for Outlook, Teams or Word, copy a tab-separated table for Excel, or export Markdown.</li>
        </ol>
      </div>

      <div className="panel">
        <h2>Privacy: where your data goes</h2>
        <ul>
          <li>
            <strong>Notes, reports and templates</strong> are stored only in this browser (IndexedDB and localStorage).
            Statuscraft has no server and no account.
          </li>
          <li>
            <strong>When you press Send</strong>, the instructions and your notes (exactly as shown in the preview) go directly
            from your browser to the AI provider you picked. That provider's own terms and data policies apply.
          </li>
          <li>
            <strong>API keys</strong> are kept in memory by default and cleared when the tab closes. “Remember on this device”
            is opt-in per provider. Each key is only ever sent to its own provider.
          </li>
          <li>
            <strong>Copy prompt</strong>, <strong>Paste AI reply</strong>, <strong>Redact names</strong> and the quick RAG check
            run entirely on this device.
          </li>
          <li>
            The only other outside request is one anonymous visit count per browser session (
            <a href="https://github.com/JasonLovesDoggo/abacus">Abacus</a>). It never includes notes, reports, names or keys, and
            is skipped when Do Not Track or Global Privacy Control is on.
          </li>
        </ul>
        <p className="warning small">{SAFETY_TEXT}</p>
      </div>

      <div className="panel">
        <h2>AI providers (bring your own key)</h2>
        <div className="table-wrap">
          <table className="providers">
            <thead>
              <tr>
                <th scope="col">Provider</th>
                <th scope="col">Requests go to</th>
                <th scope="col">Default model</th>
                <th scope="col">Key</th>
              </tr>
            </thead>
            <tbody>
              {PROVIDERS.map((p) => (
                <tr key={p.id}>
                  <th scope="row">{p.label}</th>
                  <td>
                    <code>{host(p.origin)}</code>
                  </td>
                  <td>
                    <code>{p.defaultModel}</code>
                  </td>
                  <td>
                    {p.needsKey ? (
                      <a href={p.keyHelpUrl} target="_blank" rel="noopener noreferrer">
                        Get a key
                      </a>
                    ) : (
                      'Not needed (runs on your computer)'
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="small muted">
          Use “Refresh models” in AI settings to load the live model list for your account, or enter a custom model id. Create
          a dedicated key with a spending limit. Statuscraft does not download or run any AI model itself.
        </p>
      </div>

      <div className="panel">
        <h2>More from Silverlight DevTech</h2>
        <ul>
          <li>
            <a href="https://lance6x5.github.io/prompt-library/">Promptvault</a>: save, tag and reuse your best AI prompts.
          </li>
          <li>
            <a href="https://lance6x5.github.io/private-file-toolkit/">Fileward</a>: PDF and image tools that never upload your
            files.
          </li>
          <li>
            <a href="https://lance6x5.github.io/">All apps</a>
          </li>
        </ul>
      </div>
    </section>
  );
}
