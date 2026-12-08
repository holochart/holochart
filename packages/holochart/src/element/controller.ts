/** The chart surface the element owns. @public */
export interface ElementChart {
  readonly ready: Promise<unknown>;
  destroy(): void;
}

/**
 * Load the modules for a figure, then return a synchronous mount. This keeps a disconnected
 * element from mounting while its modules are still loading. @public
 */
export type ElementLoader = (
  figure: Record<string, unknown>,
) => Promise<(host: HTMLElement) => ElementChart>;

/** Options for `defineHoloChart()`. @public */
export interface HoloChartElementOptions {
  readonly load?: ElementLoader;
  /** Origins the figure may reference, in addition to embedded data. Default: none. */
  readonly allowedOrigins?: readonly string[];
}

export function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function directPoster(host: HTMLElement): Element | null {
  return host.querySelector(':scope > :is(img, picture, svg)[data-holochart-poster]');
}

async function readFigure(host: HTMLElement, signal: AbortSignal, origins: readonly string[]) {
  const src = host.getAttribute('src');
  let input: unknown;
  if (src !== null) {
    if (!src.trim()) throw new Error('holo-chart: src cannot be empty');
    const url = new URL(src, host.baseURI);
    if (!['http:', 'https:'].includes(url.protocol))
      throw new Error('holo-chart: src must be an HTTP(S) URL');
    const response = await host.ownerDocument.defaultView!.fetch(url, { signal });
    if (!response.ok) throw new Error(`holo-chart: figure request returned ${response.status}`);
    input = await response.json();
  } else {
    const script = host.querySelector(':scope > script[type="application/json"]');
    if (!script) throw new Error('holo-chart: provide a src or an inline JSON figure');
    input = JSON.parse(script.textContent ?? '');
  }
  if (!record(input)) throw new Error('holo-chart: the figure must be a JSON object');
  const config = record(input['config']) ? input['config'] : {};
  return {
    ...input,
    config: {
      responsive: true,
      offscreen: 'release',
      ...config,
      untrusted: true,
      allowedOrigins: [...origins],
    },
  };
}

/** Common lightweight controller, with no chart runtime imports in the classic build. */
export function registerElement(load: ElementLoader, allowedOrigins: readonly string[] = []): void {
  if (typeof window === 'undefined' || !window.customElements || !window.HTMLElement) return;
  if (window.customElements.get('holo-chart')) return;
  class HoloChartElement extends window.HTMLElement {
    static observedAttributes = ['src', 'loading'];
    #waiting?: AbortController;
    #attempt?: AbortController;
    #chart?: ElementChart;
    #button?: HTMLButtonElement;
    #poster?: { node: Element; next: ChildNode | null };

    connectedCallback(): void {
      this.#arm();
    }

    disconnectedCallback(): void {
      this.#reset();
    }

    attributeChangedCallback(name: string, before: string | null, after: string | null): void {
      if (before === after || !this.isConnected || (!this.#waiting && !this.#attempt)) return;
      if (name === 'loading' && this.#attempt) return;
      this.#reset();
      this.#arm();
    }

    #reset(): void {
      this.#stopWaiting();
      this.#attempt?.abort();
      this.#attempt = undefined;
      this.#chart?.destroy();
      this.#chart = undefined;
      this.#restorePoster();
      this.removeAttribute('data-holochart-state');
    }

    #restorePoster(): void {
      const poster = this.#poster;
      if (poster && !poster.node.parentNode && !directPoster(this))
        this.insertBefore(poster.node, poster.next?.parentNode === this ? poster.next : null);
      this.#poster = undefined;
    }

    #stopWaiting(): void {
      this.#waiting?.abort();
      this.#waiting = undefined;
      this.#button?.remove();
      this.#button = undefined;
    }

    #arm(retrying = false): void {
      const scope = this.ownerDocument.defaultView;
      if (!scope) return;
      this.#waiting = new scope.AbortController();
      const signal = this.#waiting.signal;
      const start = () => {
        void this.#start();
      };
      const listen = () => {
        const mode = this.getAttribute('loading');
        if (!retrying && mode === 'eager') {
          start();
          return;
        }
        this.addEventListener('click', start, { signal });
        if (mode === 'interaction' || retrying) {
          // Native button activation covers touch, mouse and keyboard. Authors can supply
          // their own button; its click bubbles to this host.
          if (!this.querySelector(':scope > button[data-holochart-start]')) {
            const button = this.ownerDocument.createElement('button');
            button.type = 'button';
            button.className = 'holochart-start';
            button.style.cssText = 'position:absolute;z-index:1003;inset:auto auto .5rem .5rem';
            button.textContent = retrying ? 'Retry chart' : 'Load interactive chart';
            this.#button = button;
            this.append(button);
          }
          return;
        }
        const Observer = scope.IntersectionObserver;
        if (!Observer) {
          start();
          return;
        }
        const observer = new Observer(
          (entries) => {
            if (!signal.aborted && entries.some((entry) => entry.isIntersecting)) start();
          },
          { rootMargin: '200px 0px' },
        );
        observer.observe(this);
        signal.addEventListener('abort', () => observer.disconnect(), { once: true });
      };
      if (!retrying) this.setAttribute('data-holochart-state', 'idle');
      // Defining the element in the head can connect it before its inline JSON or poster
      // children are parsed. Wait for the parser rather than triggering an empty-figure load.
      if (this.ownerDocument.readyState === 'loading')
        this.ownerDocument.addEventListener('DOMContentLoaded', listen, { once: true, signal });
      else listen();
    }

    async #start(): Promise<void> {
      const scope = this.ownerDocument.defaultView;
      if (!scope || !this.isConnected || this.#attempt) return;
      const active = this.ownerDocument.activeElement;
      const startHasFocus =
        active === this.#button ||
        (active?.parentNode === this && active.hasAttribute('data-holochart-start'));
      this.#stopWaiting();
      const signal = (this.#attempt = new scope.AbortController()).signal;
      this.setAttribute('data-holochart-state', 'loading');
      const node = directPoster(this);
      if (node) this.#poster = { node, next: node.nextSibling };
      try {
        const input = await readFigure(this, signal, allowedOrigins);
        if (signal.aborted) return;
        const mount = await load(input);
        if (signal.aborted) return;
        const chart = (this.#chart = mount(this));
        await chart.ready;
        if (signal.aborted) return;
        this.setAttribute('data-holochart-state', 'ready');
        if (
          startHasFocus &&
          (this.ownerDocument.activeElement === this.ownerDocument.body ||
            this.ownerDocument.activeElement === active)
        ) {
          const ownTabstop = !this.hasAttribute('tabindex');
          if (ownTabstop) this.setAttribute('tabindex', '-1');
          this.focus({ preventScroll: true });
          if (ownTabstop) this.removeAttribute('tabindex');
        }
        this.dispatchEvent(
          new scope.CustomEvent('holochart-ready', { bubbles: true, detail: chart }),
        );
      } catch (error) {
        if (signal.aborted) return;
        this.#reset();
        this.setAttribute('data-holochart-state', 'error');
        this.#arm(true);
        this.dispatchEvent(
          new scope.CustomEvent('holochart-error', { bubbles: true, detail: error }),
        );
      }
    }
  }
  window.customElements.define('holo-chart', HoloChartElement);
}
