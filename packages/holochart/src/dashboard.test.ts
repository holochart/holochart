// @vitest-environment jsdom
import type { Chart, FigureInput } from '@mk7s/holochart-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createDashboard, type DashboardCard, type DashboardOptions } from './dashboard.ts';

/** The observers made, with a way to report cards as near the viewport. */
class FakeObserver {
  static readonly all: FakeObserver[] = [];
  readonly targets = new Set<Element>();
  readonly callback: (entries: { target: Element; isIntersecting: boolean }[]) => void;
  constructor(callback: FakeObserver['callback']) {
    this.callback = callback;
    FakeObserver.all.push(this);
  }
  observe(target: Element) {
    this.targets.add(target);
  }
  unobserve(target: Element) {
    this.targets.delete(target);
  }
  disconnect() {
    this.targets.clear();
  }
  report(near: (target: Element) => boolean) {
    this.callback([...this.targets].map((target) => ({ target, isIntersecting: near(target) })));
  }
}

const observer = () => FakeObserver.all.at(-1)!;

function setup(cards: number | DashboardCard[], options: Partial<DashboardOptions> = {}) {
  const el = document.createElement('div');
  const made: { el: HTMLElement; figure: FigureInput; destroy: ReturnType<typeof vi.fn> }[] = [];
  const list =
    typeof cards === 'number'
      ? Array.from({ length: cards }, (_, i) => ({ figure: { data: [{ y: [i] }] } }))
      : cards;
  const dashboard = createDashboard(el, list, {
    createChart: (host, figure) => {
      const chart = { el: host, figure, destroy: vi.fn() };
      made.push(chart);
      return Object.assign(chart, { ready: Promise.resolve(chart) }) as unknown as Chart;
    },
    ...options,
  });
  const hosts = [...dashboard.element.children] as HTMLElement[];
  return { el, dashboard, hosts, made };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  FakeObserver.all.length = 0;
});

describe('createDashboard', () => {
  it('lays cards out in a grid that wraps', () => {
    const { el, dashboard, hosts } = setup(
      [
        { figure: {}, label: 'Revenue', wide: true },
        { figure: {}, height: '40vh' },
      ],
      { minWidth: 200, height: 150, gap: '2rem', lazy: false },
    );
    expect(el.firstChild).toBe(dashboard.element);
    expect(dashboard.element.style.gridTemplateColumns).toContain('200px');
    expect(dashboard.element.style.gap).toBe('2rem');
    expect(hosts.map((h) => h.style.height)).toEqual(['150px', '40vh']);
    expect(hosts[0]!.style.gridColumn).toBe('1 / -1');
    expect(hosts[0]!.getAttribute('role')).toBe('group');
    expect(hosts[0]!.getAttribute('aria-label')).toBe('Revenue');
    expect(hosts[1]!.hasAttribute('role')).toBe(false);
  });

  it('starts each chart once, when its card comes near the viewport', async () => {
    vi.stubGlobal('IntersectionObserver', FakeObserver);
    const figure = vi.fn(() => Promise.resolve({ data: [{ y: [9] }] }));
    const { dashboard, hosts, made } = setup([{ figure: {} }, { figure }, { figure: {} }]);
    expect(made).toHaveLength(0);

    observer().report((target) => target === hosts[0]);
    await dashboard.ready;
    expect(made.map((chart) => chart.el)).toEqual([hosts[0]]);
    expect(figure).not.toHaveBeenCalled();
    expect(dashboard.charts.map(Boolean)).toEqual([true, false, false]);

    observer().report((target) => target === hosts[1]);
    await vi.waitFor(() => expect(dashboard.charts[1]).toBeDefined());
    expect(made[1]!.figure).toMatchObject({ data: [{ y: [9] }], config: { responsive: true } });
    expect(await dashboard.mount(1)).toBe(dashboard.charts[1]);
    expect(figure).toHaveBeenCalledTimes(1);

    expect(await dashboard.mountAll()).toEqual(dashboard.charts);
    expect(made).toHaveLength(3);
  });

  it('starts every chart without a viewport to watch, and keeps a figure’s own config', async () => {
    const { dashboard, made } = setup([
      { figure: { config: { responsive: false } } },
      { figure: {} },
    ]);
    await dashboard.ready;
    expect(made.map((chart) => chart.figure.config?.responsive)).toEqual([false, true]);
    await expect(dashboard.mount(5)).rejects.toThrow('No card 5 (of 2)');
    await expect(setup(0).dashboard.ready).resolves.toBeUndefined();
  });

  it('reports a chart that fails, draws the others, and can try again', async () => {
    const error = new Error('offline');
    const figure = vi
      .fn<() => Promise<FigureInput>>()
      .mockRejectedValueOnce(error)
      .mockResolvedValue({});
    const onError = vi.fn();
    const { dashboard } = setup([{ figure }, { figure: {} }], { lazy: false, onError });
    await dashboard.ready;
    expect(onError.mock.calls).toEqual([[error, 0]]);
    expect(dashboard.charts.map(Boolean)).toEqual([false, true]);
    await dashboard.mount(0);
    expect(dashboard.charts[0]).toBeDefined();

    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    await setup([{ figure: () => Promise.reject(error) }]).dashboard.ready;
    expect(log).toHaveBeenCalledWith('Dashboard chart failed', error);
  });

  it('destroys its charts, and does not start one that was still loading', async () => {
    let load = (_: FigureInput) => {};
    const pending = new Promise<FigureInput>((resolve) => (load = resolve));
    const onError = vi.fn();
    const { el, dashboard, made } = setup([{ figure: {} }, { figure: () => pending }], {
      lazy: false,
      onError,
    });
    await vi.waitFor(() => expect(made).toHaveLength(1));
    const loading = dashboard.mount(1);
    dashboard.destroy();
    load({});
    await expect(loading).rejects.toThrow('destroyed');
    await dashboard.ready;
    expect(made).toHaveLength(1);
    expect(made[0]!.destroy).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
    expect(el.childElementCount).toBe(0);
  });
});
