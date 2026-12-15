import type { Chart, ChartEventName, ChartEvents } from '@mk7s/holochart-runtime';
import type { FigureInput } from '@mk7s/holochart-core';

type Template = NonNullable<FigureInput['layout']>['template'];

/**
 * A chart hosted by the `<holo-chart>` custom element.
 *
 * @example
 * ```ts
 * const el = document.querySelector('holo-chart')!;
 * el.figure = { data: [{ type: 'scatter', y: [1, 3, 2] }] };
 * el.config = { displayModeBar: false };
 * ```
 */
export interface HoloChartElement extends HTMLElement {
  /** The input figure. Set this to null to clear the chart. */
  figure: FigureInput | null;
  /** Top-level config overrides. The element enables responsive sizing by default. */
  config: FigureInput['config'];
  /** A layout template override. Undefined uses the figure's own template setting. */
  template: NonNullable<FigureInput['layout']>['template'];
  /** The current chart, if one is connected and mounted. */
  readonly chart: Chart | undefined;
}

/**
 * DOM events dispatched by `<holo-chart>`. Their detail carries the chart event payload.
 *
 * @example
 * ```ts
 * const el = document.querySelector('holo-chart')!;
 * el.addEventListener('holochart-click', (event) => console.log(event.detail.points));
 * el.addEventListener('holochart-error', (event) => console.error(event.detail));
 * ```
 */
export type HoloChartEventMap = {
  [K in ChartEventName as `holochart-${K}`]: CustomEvent<ChartEvents[K]>;
} & { 'holochart-error': CustomEvent<unknown> };

declare global {
  interface HTMLElementTagNameMap {
    'holo-chart': HoloChartElement;
  }
}

const events = [
  'afterplot',
  'beforerender',
  'afterrender',
  'restyle',
  'redraw',
  'relayout',
  'resize',
  'relayouting',
  'hover',
  'unhover',
  'click',
  'sunburstclick',
  'treemapclick',
  'icicleclick',
  'doubleclick',
  'selecting',
  'selected',
  'deselect',
  'clickannotation',
  'legendclick',
  'legenddoubleclick',
  'animating',
  'animatingframe',
  'animated',
  'animationinterrupted',
  'transitioning',
  'transitioned',
  'transitioninterrupted',
  'webglcontextlost',
  'webglcontextrestored',
  'destroy',
] as const satisfies readonly ChartEventName[];

/** Share the element lifecycle between the module and classic entries. @internal */
export function registerElement(
  createChart: (host: HTMLElement, figure: FigureInput) => Chart,
  figureFromJSON: (json: string) => FigureInput,
  loadStartup: () => Promise<typeof import('./startup.ts')>,
): void {
  if (typeof customElements === 'undefined' || customElements.get('holo-chart')) return;

  class ChartElement extends HTMLElement implements HoloChartElement {
    static readonly observedAttributes = ['figure', 'loading', 'src'];

    #figure: FigureInput | null | undefined;
    #loaded: FigureInput | undefined;
    #config: FigureInput['config'];
    #template: Template;
    #chart: Chart | undefined;
    #scheduled = false;
    #revision = 0;
    #poster: AbortController | undefined;
    #startup: AbortController | undefined;

    get figure(): FigureInput | null {
      return this.#figure === undefined ? (this.#loaded ?? null) : this.#figure;
    }

    set figure(value: FigureInput | null) {
      if (this.#figure === undefined) this.#cancelWait();
      this.#figure = value;
      this.#schedule();
    }

    get config(): FigureInput['config'] {
      return this.#config;
    }

    set config(value: FigureInput['config']) {
      this.#config = value;
      this.#schedule();
    }

    get template(): Template {
      return this.#template;
    }

    set template(value: Template) {
      this.#template = value;
      this.#schedule();
    }

    get chart(): Chart | undefined {
      return this.#chart?.destroyed ? undefined : this.#chart;
    }

    connectedCallback(): void {
      // A property assigned before the element is defined would shadow its setter on upgrade.
      for (const key of ['figure', 'config', 'template'] as const) this.#upgrade(key);
      this.#schedule();
    }

    disconnectedCallback(): void {
      this.#destroyChart();
    }

    attributeChangedCallback(name: string, previous: string | null, next: string | null): void {
      if (previous === next) return;
      if (name !== 'figure') {
        if (name === 'src') this.#loaded = undefined;
        this.#cancelWait();
        this.#schedule();
        return;
      }
      try {
        this.figure = next === null ? null : figureFromJSON(next);
      } catch (error) {
        this.#emit('error', error);
      }
    }

    #upgrade<K extends 'figure' | 'config' | 'template'>(key: K): void {
      if (!Object.hasOwn(this, key)) return;
      const value = this[key];
      Reflect.deleteProperty(this, key);
      this[key] = value;
    }

    #schedule(): void {
      if (this.#scheduled || !this.isConnected) return;
      this.#scheduled = true;
      queueMicrotask(() => {
        this.#scheduled = false;
        if (this.isConnected) this.#sync();
      });
    }

    #sync(started = false): void {
      const figure = this.figure;
      if (!started && this.#prepare(figure)) return;
      if (!figure) {
        this.#destroyChart();
        return;
      }
      const input: FigureInput = {
        ...figure,
        config: { responsive: true, ...figure.config, ...this.#config },
        ...(this.#template === undefined
          ? {}
          : { layout: { ...figure.layout, template: this.#template } }),
      };
      const revision = ++this.#revision;
      const fail = (error: unknown): void => {
        if (revision === this.#revision && this.isConnected) this.#emit('error', error);
      };
      const drawn = (): void => {
        if (revision === this.#revision && this.isConnected && this.chart) this.#hidePoster();
      };
      try {
        if (this.chart) {
          void this.chart.react(input).then(drawn, fail);
          return;
        }
        const chart = (this.#chart = createChart(this, input));
        for (const event of events) {
          chart.on(event, (payload) => {
            if (event === 'destroy') this.#restorePoster();
            return this.#emit(event, payload);
          });
        }
        void chart.ready.then(drawn, fail);
      } catch (error) {
        fail(error);
      }
    }

    #prepare(figure: FigureInput | null): boolean {
      const fromMarkup = this.#figure === undefined && !figure;
      let loading = this.chart ? null : this.getAttribute('loading');
      if (
        fromMarkup
          ? !this.hasAttribute('src') &&
            !this.firstElementChild &&
            this.ownerDocument.readyState !== 'loading'
          : !figure || (loading !== 'lazy' && loading !== 'interaction')
      )
        return false;
      if (this.#startup) return true;
      const { signal } = (this.#startup = new AbortController());
      if (loading === 'interaction') {
        const activate = () => {
          loading = null;
        };
        this.addEventListener('pointerdown', activate, { signal });
        this.addEventListener('focusin', activate, { signal });
      }
      void loadStartup()
        .then(({ readFigure }) => readFigure(this, loading, fromMarkup, signal))
        .then((json) => {
          if (signal.aborted) return;
          if (json !== undefined) this.#loaded = figureFromJSON(json);
          this.#cancelWait();
          this.#sync(true);
        })
        .catch((error: unknown) => {
          if (signal.aborted) return;
          this.#cancelWait();
          this.#emit('error', error);
        });
      return true;
    }

    #cancelWait(): void {
      this.#startup?.abort();
      this.#startup = undefined;
    }

    #hidePoster(): void {
      if (this.#poster) return;
      const poster = this.querySelector(':scope > [slot="poster"]:not([hidden])');
      if (!poster) return;
      const { signal } = (this.#poster = new AbortController());
      const hide = (): void => {
        if (signal.aborted) return;
        poster.setAttribute('hidden', '');
        signal.addEventListener('abort', () => poster.removeAttribute('hidden'), { once: true });
      };
      void loadStartup()
        .then(({ finishPoster }) => finishPoster(poster, signal, hide))
        .catch(hide);
    }

    #restorePoster(): void {
      this.#poster?.abort();
      this.#poster = undefined;
    }

    #emit(event: ChartEventName | 'error', detail: unknown): boolean {
      return this.dispatchEvent(
        new CustomEvent(`holochart-${event}`, {
          detail,
          bubbles: true,
          composed: true,
          cancelable: true,
        }),
      );
    }

    #destroyChart(): void {
      this.#revision++;
      this.#cancelWait();
      this.#chart?.destroy();
      this.#chart = undefined;
      this.#restorePoster();
    }
  }

  customElements.define('holo-chart', ChartElement);
}
