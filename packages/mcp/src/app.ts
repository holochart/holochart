/**
 * The MCP App view (backlogv3 V3-AG11, MCP Apps extension 2026-01-26): `render_figure` names this
 * `ui://` resource, and clients that support MCP Apps draw the figure as a live, interactive chart
 * in a sandboxed iframe. Other clients show the tool's PNG.
 *
 * The view inlines the script-tag build, which the host's default content security policy allows
 * (inline scripts, no network). Text follows the CSP guide's "without blob URLs" setup: the text
 * engine runs on the main thread (`useWorker: false`) and the default font's files come from the
 * package's `dist/fonts/` on jsDelivr, the one origin {@link APP_CSP} declares. It speaks the extension's
 * JSON-RPC over `postMessage`: `ui/initialize`, then `ui/notifications/initialized`; it draws the
 * figure from `ui/notifications/tool-input` and reports its size with
 * `ui/notifications/size-changed`. The figure is drawn with `config.untrusted: true` and no
 * allowed origins.
 */
import { browserBundleSource } from '@mk7s/holochart-export';

/** The view's resource URI. */
export const APP_URI = 'ui://holochart/chart.html';
/** The MCP Apps HTML profile. */
export const APP_MIME_TYPE = 'text/html;profile=mcp-app';
/** Where the view's fonts come from. */
export const APP_CDN = 'https://cdn.jsdelivr.net';

/** The view's `_meta.ui.csp`: fonts (and troika's fallback fonts) from {@link APP_CDN}. */
export const APP_CSP = {
  connectDomains: [APP_CDN],
  resourceDomains: [APP_CDN],
} as const;

/** The MCP Apps protocol version the view asks for. */
export const APP_PROTOCOL_VERSION = '2026-01-26';

/** The view's script, run after the bundle. `VERSION` is replaced with the server's version. */
const VIEW = String.raw`
(() => {
  const el = document.getElementById('chart');
  const pending = new Map();
  let nextId = 0;
  let chart;
  const send = (message) => parent.postMessage({ jsonrpc: '2.0', ...message }, '*');
  const request = (method, params) =>
    new Promise((resolve) => {
      const id = ++nextId;
      pending.set(id, resolve);
      send({ id, method, params });
    });
  const show = (text) => {
    el.textContent = text;
    el.className = 'message';
  };
  const fonts = 'FONTS';
  if (globalThis.Holochart) {
    globalThis.Holochart.render.configureText({
      useWorker: false,
      defaultFontFaces: {
        regular: fonts + 'texgyreheros-regular.otf',
        bold: fonts + 'texgyreheros-bold.otf',
        italic: fonts + 'texgyreheros-italic.otf',
        boldItalic: fonts + 'texgyreheros-bolditalic.otf',
      },
    });
  }
  function draw(figure) {
    if (!figure || (typeof figure !== 'object' && typeof figure !== 'string')) return;
    const h = globalThis.Holochart;
    if (!h) return show('The Holochart bundle did not load.');
    try {
      const input = h.figureFromJSON(typeof figure === 'string' ? figure : JSON.stringify(figure));
      // After the model's own config: it may not turn the guard off or allow origins of its own.
      const config = { ...input.config, untrusted: true, allowedOrigins: [], responsive: true };
      if (chart) {
        chart.react({ ...input, config });
      } else {
        el.className = '';
        el.textContent = '';
        chart = h.createChart(el, { ...input, config });
      }
      chart.ready.catch((error) => show(String(error && error.message || error)));
    } catch (error) {
      show(String(error && error.message || error));
    }
  }
  addEventListener('message', (event) => {
    if (event.source !== parent) return;
    const m = event.data;
    if (!m || m.jsonrpc !== '2.0') return;
    if (m.id !== undefined && m.method === undefined) {
      const resolve = pending.get(m.id);
      pending.delete(m.id);
      if (resolve) resolve(m);
      return;
    }
    if (m.method === 'ui/notifications/tool-input') {
      const figure = m.params && m.params.arguments && m.params.arguments.figure;
      // An Express spec ({ express: 'bar', … }) is expanded by the server: wait for the result.
      if (figure && typeof figure === 'object' && typeof figure.express !== 'string') draw(figure);
      else if (typeof figure === 'string' && !/"express"\s*:/.test(figure)) draw(figure);
    } else if (m.method === 'ui/notifications/tool-result') {
      const figure = m.params && m.params.structuredContent && m.params.structuredContent.figure;
      if (!chart && figure) draw(figure);
    } else if (m.method === 'ui/resource-teardown') {
      if (chart) chart.destroy();
      chart = undefined;
      if (m.id !== undefined) send({ id: m.id, result: {} });
    } else if (m.id !== undefined) {
      send({ id: m.id, error: { code: -32601, message: 'Method not found' } });
    }
  });
  new ResizeObserver(() => {
    const r = document.documentElement.getBoundingClientRect();
    send({ method: 'ui/notifications/size-changed', params: { width: Math.ceil(r.width), height: Math.ceil(r.height) } });
  }).observe(document.documentElement);
  request('ui/initialize', {
    protocolVersion: 'PROTOCOL',
    capabilities: {},
    clientInfo: { name: 'holochart-mcp-app', version: 'VERSION' },
    appCapabilities: {},
  }).then(() => send({ method: 'ui/notifications/initialized' }));
})();
`;

/** `</script` inside the inlined code would end the script element early. */
const inlineScript = (code: string): string => code.replace(/<\/(script)/gi, '<\\/$1');

let html: Promise<string> | undefined;

/** The view's HTML: the bundle and the view script inlined (built once, about 2.6 MB). */
export function appHtml(version: string): Promise<string> {
  html ??= browserBundleSource().then(
    ({ source, version: bundleVersion }) => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Holochart</title>
<style>
html, body { margin: 0; background: transparent; }
#chart { width: 100%; height: 480px; }
#chart.message { height: auto; padding: 12px; font: 14px system-ui, sans-serif; color: #888; }
</style>
</head>
<body>
<div id="chart" class="message">Waiting for the figure…</div>
<script>${inlineScript(source)}</script>
<script>${inlineScript(
      VIEW.replace("'PROTOCOL'", `'${APP_PROTOCOL_VERSION}'`)
        .replace("'VERSION'", JSON.stringify(version))
        .replace(
          "'FONTS'",
          JSON.stringify(`${APP_CDN}/npm/@mk7s/holochart@${bundleVersion}/dist/fonts/`),
        ),
    )}</script>
</body>
</html>
`,
  );
  // A failed read is tried again on the next request.
  html.catch(() => (html = undefined));
  return html;
}
