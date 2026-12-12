import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import { readFileSync } from 'node:fs';
import { CONNECT_SRC } from './src/lib/csp.js';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8'));

// Content Security Policy, injected only into the production build (the Vite dev
// server relies on inline scripts for HMR, which this policy would block).
// connect-src: see src/lib/csp.js - exactly the bring-your-own-key AI providers, a
// local Ollama server, and the anonymous Abacus visit counter. No wildcards.
const CSP = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "font-src 'self'",
  `connect-src ${CONNECT_SRC.join(' ')}`,
  "manifest-src 'self'",
  "worker-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'"
].join('; ');

function cspPlugin() {
  return {
    name: 'statuscraft-csp',
    apply: 'build',
    transformIndexHtml(html) {
      return html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CSP}" />`
      );
    }
  };
}

// base must match the GitHub repo name so assets resolve on GitHub Pages.
export default defineConfig({
  base: '/status-report-coach/',
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version)
  },
  plugins: [
    react(),
    cspPlugin(),
    VitePWA({
      registerType: 'autoUpdate',
      includeAssets: ['favicon.svg', 'logo.svg', 'mark.svg', 'apple-touch-icon.png', 'silverlight-mark.svg'],
      manifest: {
        name: 'Statuscraft - Status Report Coach',
        short_name: 'Statuscraft',
        description: 'Turn rough project notes into clear, outcome-first status reports. Bring your own AI key.',
        theme_color: '#0b3f73',
        background_color: '#f5f8fc',
        display: 'standalone',
        start_url: '/status-report-coach/',
        scope: '/status-report-coach/',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: 'icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          { src: 'mark.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }
        ]
      },
      workbox: {
        globPatterns: ['**/*.{js,css,html,svg,png,webmanifest,woff2}'],
        navigateFallback: 'index.html',
        // No runtimeCaching on purpose: the service worker only serves the precached
        // app shell. Cross-origin calls (AI providers, local Ollama, the anonymous visit
        // counter in src/lib/visits.js) are never cached or intercepted.
      }
    })
  ],
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js']
  }
});
