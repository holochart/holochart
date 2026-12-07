interface Disposable {
  dispose(): void;
}
let address: string | URL | undefined;
let shared: Disposable | undefined;
const preparing = new Set<AbortController>();

/** Host this package's standalone calc-worker.js at a same-origin CSP-approved URL. @experimental */
export function set3DWorkerUrl(url: string | URL | null): void {
  address = url ?? undefined;
  for (const controller of preparing)
    controller.abort(new DOMException('The 3D worker URL changed', 'AbortError'));
  shared?.dispose();
  shared = undefined;
}
export function shared3DWorker<T extends Disposable>(
  create: (url: string | URL | undefined) => T,
): T {
  shared ??= create(address);
  return shared as T;
}

/** URL changes and chart cancellation also stop copying inputs that have not reached the host. */
export function prepareSignal(signal?: AbortSignal) {
  const controller = new AbortController();
  const abort = () => controller.abort(signal?.reason);
  if (signal?.aborted) abort();
  else signal?.addEventListener('abort', abort, { once: true });
  preparing.add(controller);
  return {
    signal: controller.signal,
    end() {
      preparing.delete(controller);
      signal?.removeEventListener('abort', abort);
    },
  };
}

const scriptUrl = /* @__PURE__ */ (() =>
  typeof document === 'object'
    ? new URL(document.currentScript?.getAttribute('src') ?? document.baseURI, document.baseURI)
        .href
    : undefined)();
export function worker3DScriptUrl(): string | undefined {
  return scriptUrl;
}
