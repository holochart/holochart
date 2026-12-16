interface Disposable {
  dispose(): void;
}
let url: string | URL | undefined;
let shared: Disposable | undefined;
const preparing = new Set<AbortController>();

/**
 * Host `dist/calc-worker.js` from this package at a same-origin CSP-approved URL. The file
 * stands alone. `null` restores the package URL; changing it cancels the current worker.
 * @experimental
 */
export function setBasicWorkerUrl(address: string | URL | null): void {
  url = address ?? undefined;
  for (const controller of preparing)
    controller.abort(new DOMException('The basic worker URL changed', 'AbortError'));
  shared?.dispose();
  shared = undefined;
}

/** Link chart/URL cancellation before copying starts; the script bridge shares this factory. */
export function prepareBasicSignal(signal?: AbortSignal) {
  const controller = new AbortController(),
    abort = () => controller.abort(signal?.reason);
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

export function sharedBasicWorker<T extends Disposable>(
  create: (url: string | URL | undefined) => T,
): T {
  shared ??= create(url);
  return shared as T;
}

// Kept only by the script build's worker URL transform; evaluated while the script is loading.
const scriptUrl = /* @__PURE__ */ (() =>
  typeof document === 'object'
    ? new URL(document.currentScript?.getAttribute('src') ?? document.baseURI, document.baseURI)
        .href
    : undefined)();
export function basicScriptUrl(): string | undefined {
  return scriptUrl;
}
