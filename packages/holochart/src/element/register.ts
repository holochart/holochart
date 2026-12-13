import type { Chart, ChartEventName, ChartEvents } from '@mk7s/holochart-runtime';
import type { FigureInput } from '@mk7s/holochart-core';

type Template = NonNullable<FigureInput['layout']>['template'];

/** A chart hosted by the `<holo-chart>` custom element. */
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

/** DOM events dispatched by `<holo-chart>`. Their detail carries the chart event payload. */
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
): void {
  if (typeof customElements === 'undefined' || customElements.get('holo-chart')) return;

  class ChartElement extends HTMLElement implements HoloChartElement {
    static readonly observedAttributes = ['figure'];

    #figure: FigureInput | null = null;
    #config: FigureInput['config'];
    #template: Template;
    #chart: Chart | undefined;
    #scheduled = false;
    #revision = 0;
    #hiddenPoster: Element | undefined;
    #posterFade: Animation | undefined;

    get figure(): FigureInput | null {
      return this.#figure;
    }

    set figure(value: FigureInput | null) {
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

    attributeChangedCallback(_name: string, previous: string | null, next: string | null): void {
      if (previous === next) return;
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

    #sync(): void {
      const figure = this.#figure;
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

    #hidePoster(): void {
      if (this.#hiddenPoster || this.#posterFade) return;
      const poster = this.querySelector(':scope > [slot="poster"]:not([hidden])');
      if (!poster) return;
      const hide = (): void => {
        this.#hiddenPoster = poster;
        poster.setAttribute('hidden', '');
      };
      const motion = this.ownerDocument.defaultView?.matchMedia(
        '(prefers-reduced-motion: no-preference)',
      );
      if (!motion?.matches || !poster.animate) {
        hide();
        return;
      }
      const fade = (this.#posterFade = poster.animate([{ opacity: 1 }, { opacity: 0 }], {
        duration: 150,
        fill: 'forwards',
      }));
      void fade.finished.then(
        () => {
          if (this.#posterFade !== fade) return;
          hide();
          this.#posterFade = undefined;
          fade.cancel();
        },
        () => undefined,
      );
    }

    #restorePoster(): void {
      this.#posterFade?.cancel();
      this.#posterFade = undefined;
      this.#hiddenPoster?.removeAttribute('hidden');
      this.#hiddenPoster = undefined;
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
      this.#chart?.destroy();
      this.#chart = undefined;
      this.#restorePoster();
    }
  }

  customElements.define('holo-chart', ChartElement);
}
