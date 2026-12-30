import type { Chart, FigureInput } from '@mk7s/holochart-runtime';

/**
 * One chart of a dashboard.
 *
 * @example
 * ```ts
 * const card: DashboardCard = {
 *   figure: () => fetch('/figures/revenue.json').then((r) => r.json()),
 *   label: 'Revenue',
 *   wide: true,
 * };
 * ```
 */
export interface DashboardCard {
  /**
   * The chart's figure, or a function that returns it. The function is called when the card is about
   * to be seen, so its data is not loaded before.
   */
  figure: FigureInput | (() => FigureInput | Promise<FigureInput>);
  /** Names the card for screen readers, also while its chart has not started. */
  label?: string;
  /** Take the whole row. Default false. */
  wide?: boolean;
  /** Height of this card: px, or a CSS length. Default: the dashboard's. */
  height?: number | string;
}

/**
 * Layout and start-up of a dashboard.
 *
 * @example
 * ```ts
 * const options: DashboardOptions = { createChart, minWidth: 280, height: '40vh', gap: 24 };
 * ```
 */
export interface DashboardOptions {
  /** `createChart` of the entry whose chart types the figures use, such as `@mk7s/holochart`. */
  createChart: (el: HTMLElement, figure: FigureInput) => Chart;
  /** Narrowest card: as many fit in a row as this allows. px, or a CSS length. Default 320. */
  minWidth?: number | string;
  /** Height of a card: px, or a CSS length. Default 280. */
  height?: number | string;
  /** Space between cards: px, or a CSS length. Default 16. */
  gap?: number | string;
  /** Start each chart when its card comes near the viewport. `false` starts all. Default true. */
  lazy?: boolean;
  /** Receives the error of a chart that could not start on its own. Default: the console. */
  onError?: (error: unknown, index: number) => void;
}

/**
 * A running dashboard, from {@link createDashboard}.
 *
 * @example
 * ```ts
 * const dashboard: Dashboard = createDashboard(el, cards, { createChart });
 * await dashboard.ready;
 * ```
 */
export interface Dashboard {
  /** The grid, which `createDashboard` appended to its host. */
  readonly element: HTMLElement;
  /** The charts by card, `undefined` for those that have not started. */
  readonly charts: readonly (Chart | undefined)[];
  /** Resolves when the charts near the viewport at the start are drawn, or have failed. */
  readonly ready: Promise<void>;
  /** Start one chart now, wherever its card is, and wait until it is drawn. */
  mount(index: number): Promise<Chart>;
  /** Start every chart and wait until all are drawn, for example to link or export them. */
  mountAll(): Promise<Chart[]>;
  /** Destroy the charts and remove the grid. */
  destroy(): void;
}

/** How far from the viewport a card may be when its chart starts. */
const START_MARGIN = '25%';

const length = (value: number | string) => (typeof value === 'number' ? `${value}px` : value);

/**
 * Lay out charts in a grid that fits its columns to the width of `el`. Each chart starts when its card
 * comes near the viewport, so a page with hundreds of charts opens as fast as one with a few.
 * Charts resize with their cards.
 *
 * @example
 * ```ts
 * import { createChart } from '@mk7s/holochart';
 * import { createDashboard } from '@mk7s/holochart/dashboard';
 *
 * const cards = [
 *   { figure: { data: [{ type: 'bar', y: [12, 19, 16] }] }, label: 'Revenue', wide: true },
 *   { figure: () => fetch('/figures/orders.json').then((r) => r.json()), label: 'Orders' },
 * ];
 * const dashboard = createDashboard(el, cards, { createChart });
 * // When the page is left:
 * dashboard.destroy();
 * ```
 */
export function createDashboard(
  el: HTMLElement,
  cards: readonly DashboardCard[],
  options: DashboardOptions,
): Dashboard {
  const { createChart, minWidth = 320, height = 280, gap = 16, lazy = true } = options;
  const reportError =
    options.onError ?? ((error: unknown) => console.error('Dashboard chart failed', error));
  const charts: (Chart | undefined)[] = cards.map(() => undefined);
  const starting = new Map<number, Promise<Chart>>();
  let destroyed = false;

  const grid = el.ownerDocument.createElement('div');
  Object.assign(grid.style, {
    display: 'grid',
    gap: length(gap),
    gridTemplateColumns: `repeat(auto-fit, minmax(min(100%, ${length(minWidth)}), 1fr))`,
  });
  const hosts = cards.map((card) => {
    const host = el.ownerDocument.createElement('div');
    // Without it a grid item never gets narrower than its canvas.
    host.style.minWidth = '0';
    host.style.height = length(card.height ?? height);
    if (card.wide) host.style.gridColumn = '1 / -1';
    if (card.label !== undefined) {
      host.setAttribute('role', 'group');
      host.setAttribute('aria-label', card.label);
    }
    grid.append(host);
    return host;
  });
  el.append(grid);

  async function start(index: number): Promise<Chart> {
    const card = cards[index];
    if (!card) throw new RangeError(`No card ${index} (of ${cards.length})`);
    const figure = typeof card.figure === 'function' ? await card.figure() : card.figure;
    if (destroyed) throw new Error('The dashboard was destroyed');
    const chart = createChart(hosts[index]!, {
      ...figure,
      config: { responsive: true, ...figure.config },
    });
    charts[index] = chart;
    await chart.ready;
    return chart;
  }

  function mount(index: number): Promise<Chart> {
    let chart = starting.get(index);
    if (!chart) {
      chart = start(index);
      starting.set(index, chart);
      // A figure that failed to load can be asked for again.
      chart.catch(() => {
        if (!charts[index]) starting.delete(index);
      });
    }
    return chart;
  }

  const autoMount = (indices: readonly number[]) =>
    Promise.all(
      indices.map((index) =>
        mount(index).catch((error: unknown) => {
          if (!destroyed) reportError(error, index);
        }),
      ),
    );

  let observer: IntersectionObserver | undefined;
  let settle = () => {};
  const ready = new Promise<void>((resolve) => {
    settle = resolve;
    const indices = [...hosts.keys()];
    if (!lazy || indices.length === 0 || typeof IntersectionObserver === 'undefined') {
      void autoMount(indices).then(() => resolve());
      return;
    }
    observer = new IntersectionObserver(
      (entries) => {
        const near = entries.filter((entry) => entry.isIntersecting).map(({ target }) => target);
        for (const host of near) observer?.unobserve(host);
        void autoMount(near.map((host) => hosts.findIndex((h) => h === host))).then(() =>
          resolve(),
        );
      },
      // `scrollMargin` is the same margin for a dashboard inside an element that scrolls.
      { rootMargin: START_MARGIN, scrollMargin: START_MARGIN } as IntersectionObserverInit,
    );
    for (const host of hosts) observer.observe(host);
  });

  return {
    element: grid,
    charts,
    ready,
    mount,
    mountAll: () => Promise.all(cards.map((_, index) => mount(index))),
    destroy() {
      destroyed = true;
      observer?.disconnect();
      for (const chart of charts) chart?.destroy();
      grid.remove();
      settle();
    },
  };
}
