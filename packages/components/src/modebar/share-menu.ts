import { createShareLink, type SharePayload } from '@mk7s/holochart-core/share';
import type { Chart } from '@mk7s/holochart-runtime';
import { chartToSharePayload } from '@mk7s/holochart-runtime/share';
import info from '../../package.json' with { type: 'json' };
import { loadSlideControls } from './slide-controls-loader.ts';

export { provideSlideControls } from './slide-controls-loader.ts';

const PLAYGROUND = 'https://mk7s.dev/holochart/playground/';

/** Send the figure to a specific tab and origin only, with nothing in the URL or on a server. */
function sendToPlayground(source: Window, payload: SharePayload): boolean {
  if (source.location.origin === 'null' || !source.crypto.randomUUID) return false;
  const id = source.crypto.randomUUID();
  const url = new URL(PLAYGROUND);
  url.search = new URLSearchParams({
    publish: '1',
    transfer: id,
    from: source.location.origin,
  }).toString();
  const target = source.open(url, '_blank');
  if (!target) return false;
  const finish = () => source.removeEventListener('message', receive);
  const receive = (event: MessageEvent) => {
    if (event.source !== target || event.origin !== url.origin || event.data?.ready !== id) return;
    source.clearTimeout(timer);
    finish();
    target.postMessage({ sharedFigure: id, payload }, url.origin);
  };
  source.addEventListener('message', receive);
  const timer = source.setTimeout(finish, 15_000);
  return true;
}

/** Keep the portable codec and dialog in a separate chunk in module builds. */
export function openChartShare(chart: Chart, opener?: HTMLElement): () => void {
  const doc = chart.element.ownerDocument;
  const dialog = doc.createElement('dialog');
  dialog.setAttribute('aria-label', 'Share chart');
  dialog.style.cssText =
    'max-width:min(90vw,26rem);border-radius:8px;padding:16px;color:CanvasText;background:Canvas';
  const title = doc.createElement('h2');
  title.textContent = 'Share chart';
  const message = doc.createElement('p');
  message.textContent =
    'Private links carry your figure without uploading it and show a generic preview in other apps.';
  const feedback = doc.createElement('p');
  feedback.setAttribute('role', 'status');
  const linkInput = doc.createElement('input');
  linkInput.readOnly = true;
  linkInput.hidden = true;
  linkInput.setAttribute('aria-label', 'Private chart URL');
  linkInput.addEventListener('focus', () => linkInput.select());
  const actions = doc.createElement('div');
  actions.style.cssText = 'display:flex;flex-wrap:wrap;gap:8px;align-items:center';
  const close = () => {
    if (dialog.open) dialog.close();
  };
  const button = (label: string, action: () => void) => {
    const el = doc.createElement('button');
    el.type = 'button';
    el.textContent = label;
    el.addEventListener('click', action);
    actions.append(el);
    return el;
  };
  const openPlayground = (label: string, suffix = '') => {
    const anchor = doc.createElement('a');
    anchor.textContent = label;
    anchor.href = PLAYGROUND + suffix;
    anchor.target = '_blank';
    anchor.rel = 'noopener noreferrer';
    actions.append(anchor);
  };
  button('Close', close);
  const copy = button('Copy private link', () => {
    const clipboard = doc.defaultView?.navigator.clipboard;
    const fallback = () => {
      linkInput.hidden = false;
      linkInput.focus();
    };
    if (!clipboard) return fallback();
    void clipboard.writeText(linkInput.value).then(() => {
      feedback.textContent = 'Private link copied.';
    }, fallback);
  });
  copy.disabled = true;
  const exports = doc.createElement('div');
  dialog.append(title, message, actions, linkInput, feedback, exports);
  dialog.addEventListener(
    'close',
    () => {
      dialog.remove();
      opener?.focus();
    },
    { once: true },
  );
  doc.body.append(dialog);
  dialog.showModal();
  void loadSlideControls(doc).then(
    (mount) => {
      if (dialog.open) mount(chart, exports);
    },
    () => {
      if (dialog.open) exports.textContent = 'Export options are unavailable.';
    },
  );
  void (async () => {
    try {
      const warnings: string[] = [];
      const payload = chartToSharePayload(chart, {
        holochart: info.version,
        onWarning: (entry) => warnings.push(entry.message),
      });
      const link = await createShareLink(payload, 'https://mk7s.dev/holochart/v/');
      if (!dialog.open) return;
      if (link.kind !== 'link') {
        feedback.textContent = [
          ...warnings,
          'This chart is too large for a private link. Open it in the playground to review publishing, or download an image.',
        ].join(' ');
        const json = doc.createElement('textarea');
        json.readOnly = true;
        json.hidden = true;
        json.setAttribute('aria-label', 'Figure JSON');
        json.value = JSON.stringify(payload.figure);
        dialog.insertBefore(json, feedback);
        button('Select figure JSON', () => {
          json.hidden = false;
          json.focus();
          json.select();
        });
        button('Open playground to publish', () => {
          if (doc.defaultView && sendToPlayground(doc.defaultView, payload)) return;
          feedback.textContent =
            'Could not open a new tab. Select figure JSON and paste it into the playground.';
          if (!actions.querySelector('a')) openPlayground('Open empty playground');
        });
        return;
      }
      linkInput.value = link.url;
      copy.disabled = false;
      const fragment = new URL(link.url).hash;
      openPlayground('Open in playground', fragment);
      openPlayground('Publish or get embed code…', `?publish=1${fragment}`);
      feedback.textContent = warnings.join(' ');
    } catch {
      feedback.textContent = 'This chart could not be serialized into a link.';
    }
  })();
  return close;
}
