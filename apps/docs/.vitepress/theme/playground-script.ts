import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';

const LIMIT_BYTES = 256 * 1024;
const RUN_TIMEOUT_MS = 5_000;

// This frame has an opaque origin. User source is passed as a message and runs only in a
// dedicated blob worker, which inherits the frame's policy and cannot access the DOM or network.
const frameDocument = `<!doctype html>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' blob:; worker-src blob:; form-action 'none'; base-uri 'none'">
<script>
  addEventListener('message', ({ source, data, ports: [result] }) => {
    if (source !== parent || typeof data !== 'string' || !result) return;
    const moduleUrl = URL.createObjectURL(new Blob([data], { type: 'text/javascript' }));
    const loader = \`
      (async () => {
        globalThis.defineFigure = (figure) => figure;
        try {
          const { default: figure } = await import(\${JSON.stringify(moduleUrl)});
          if (!figure || !Array.isArray(figure.data)) {
            throw new Error('Export a figure with a data array using export default.');
          }
          postMessage({ figure });
        } catch (error) {
          postMessage({ error: String(error?.message ?? error) });
        }
      })();
    \`;
    const workerUrl = URL.createObjectURL(new Blob([loader], { type: 'text/javascript' }));
    function finish(message) {
      worker?.terminate();
      URL.revokeObjectURL(workerUrl);
      URL.revokeObjectURL(moduleUrl);
      result.postMessage(message);
      result.close();
    }
    let worker;
    try {
      worker = new Worker(workerUrl);
      worker.onmessage = ({ data }) => finish(data);
      worker.onerror = (event) => finish({ error: event.message || 'The script could not run.' });
    } catch (error) {
      finish({ error: String(error?.message ?? error) });
    }
  }, { once: true });
</script>`;

/** Evaluate a module that exports a figure. The current draft stays in the page. */
export function runPlaygroundScript(source: string, signal: AbortSignal): Promise<FigureInput> {
  signal.throwIfAborted();
  if (new Blob([source]).size > LIMIT_BYTES) {
    return Promise.reject(new Error('JavaScript is too large for the playground.'));
  }
  return new Promise((resolve, reject) => {
    const iframe = document.createElement('iframe');
    iframe.hidden = true;
    iframe.sandbox.add('allow-scripts');
    iframe.referrerPolicy = 'no-referrer';
    iframe.title = 'Playground script runner';
    iframe.srcdoc = frameDocument;

    const { port1, port2 } = new MessageChannel();
    const timer = setTimeout(() => {
      dispose();
      reject(new Error('JavaScript stopped after 5 seconds. Check for a loop or unfinished task.'));
    }, RUN_TIMEOUT_MS);
    function dispose(): void {
      signal.removeEventListener('abort', abort);
      clearTimeout(timer);
      port1.close();
      port2.close();
      iframe.remove();
    }
    function abort(): void {
      dispose();
      reject(signal.reason);
    }
    signal.addEventListener('abort', abort, { once: true });
    port1.onmessage = ({ data }) => {
      dispose();
      if (typeof data?.error === 'string') reject(new Error(data.error));
      else if (isPlainObject(data?.figure) && Array.isArray(data.figure['data'])) {
        resolve(data.figure as FigureInput);
      } else reject(new Error('Export a figure with a data array using export default.'));
    };
    iframe.addEventListener('load', () => iframe.contentWindow?.postMessage(source, '*', [port2]), {
      once: true,
    });
    document.body.append(iframe);
  });
}
