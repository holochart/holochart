/** Activate an opted-in element once it is nearby or has received user input. */
function waitForStart(
  element: HTMLElement,
  loading: 'lazy' | 'interaction',
  signal: AbortSignal,
  start: () => void,
): void {
  if (loading === 'lazy') {
    if (typeof IntersectionObserver === 'undefined') {
      start();
      return;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) start();
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    signal.addEventListener('abort', () => observer.disconnect(), { once: true });
    return;
  }

  if (!element.hasAttribute('tabindex')) {
    element.tabIndex = 0;
    signal.addEventListener(
      'abort',
      () => {
        if (element.tabIndex === 0) element.removeAttribute('tabindex');
      },
      { once: true },
    );
  }
  if (element.matches(':focus-within')) {
    start();
    return;
  }
  element.addEventListener('pointerdown', start, { signal });
  element.addEventListener('focusin', start, { signal });
}

/** Resolve the authored figure at activation, using the document URL for relative paths. */
export async function readFigure(
  element: HTMLElement,
  loading: string | null,
  fromMarkup: boolean,
  signal: AbortSignal,
): Promise<string | undefined> {
  if (signal.aborted) return;
  if (loading === 'lazy' || loading === 'interaction') {
    await new Promise<void>((start) => {
      signal.addEventListener('abort', () => start(), { once: true });
      waitForStart(element, loading, signal, () => start());
    });
  }
  if (signal.aborted || !fromMarkup) return;
  const document = element.ownerDocument;
  const src = element.getAttribute('src');
  if (src === null) {
    const readInline = () => element.querySelector(':scope > script[type="application/json"]');
    const inline = readInline();
    if (inline === null && document.readyState === 'loading') {
      await new Promise<void>((done) => {
        document.addEventListener('DOMContentLoaded', () => done(), { once: true, signal });
        signal.addEventListener('abort', () => done(), { once: true });
      });
    }
    if (signal.aborted) return;
    return (inline ?? readInline())?.textContent ?? undefined;
  }
  const url = new URL(src, document.baseURI);
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new TypeError('A holo-chart src must be an HTTP or HTTPS URL.');
  }
  const response = await fetch(url, { signal });
  if (!response.ok)
    throw new Error(`Could not load the holo-chart figure (HTTP ${response.status}).`);
  return response.text();
}

/** Finish the first-draw poster handoff and release its animation on disconnect. */
export async function finishPoster(
  poster: Element,
  signal: AbortSignal,
  hide: () => void,
): Promise<void> {
  if (signal.aborted) return;
  const motion = poster.ownerDocument.defaultView?.matchMedia(
    '(prefers-reduced-motion: no-preference)',
  );
  if (!motion?.matches || !poster.animate) {
    hide();
    return;
  }
  const fade = poster.animate([{ opacity: 1 }, { opacity: 0 }], {
    duration: 150,
    fill: 'forwards',
  });
  const cancel = () => fade.cancel();
  signal.addEventListener('abort', cancel, { once: true });
  try {
    await fade.finished;
  } finally {
    hide();
    signal.removeEventListener('abort', cancel);
    cancel();
  }
}
