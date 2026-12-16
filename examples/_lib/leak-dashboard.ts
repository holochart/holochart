import { componentsReady, createChart, purge, type Chart, type Figure } from '@mk7s/holochart';
import { contextBudget, reserveWebGLContext } from '@mk7s/holochart-render';
import type { Map as MapLibreMap } from 'maplibre-gl';

const FAMILIES = ['cartesian', 'density', 'hierarchy', 'scene', 'fields', 'volumes'] as const;
const frame = () => new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));

/** Concurrent native calcs, text, 2D/3D views and maps, sharing the page's context budget. */
export async function mixedDashboardCycle(
  stage: HTMLElement,
  figures: Record<string, (variant: 0 | 1) => Figure>,
  round: number,
) {
  const [maplibre, worker] = await Promise.all([
    import('maplibre-gl'),
    import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
  ]);
  maplibre.setWorkerUrl(worker.default);
  if (window.__prototypes) window.__prototypes.map = maplibre.Map.prototype;
  const dashboard = document.createElement('div');
  dashboard.style.cssText = 'display:grid;grid-template-columns:repeat(4,360px);';
  stage.appendChild(dashboard);
  const maps: MapLibreMap[] = [];
  const charts: { chart: Chart; cell: HTMLElement; figure: (variant: 0 | 1) => Figure }[] = [];
  const cell = () => {
    const el = document.createElement('div');
    el.style.cssText = 'position:relative;width:360px;height:260px;';
    dashboard.appendChild(el);
    return el;
  };
  try {
    for (let i = 0; i < 2; i++) {
      const release = reserveWebGLContext('map');
      let map: MapLibreMap;
      try {
        map = new maplibre.Map({
          container: cell(),
          style: {
            version: 8,
            sources: {},
            layers: [
              { id: 'ground', type: 'background', paint: { 'background-color': '#d5e8db' } },
            ],
          },
          attributionControl: false,
          canvasContextAttributes: { preserveDrawingBuffer: true },
        });
      } catch (error) {
        release();
        throw error;
      }
      map.once('remove', release);
      maps.push(map);
      await map.once('load');
    }
    for (const name of FAMILIES) {
      const figure = (variant: 0 | 1): Figure => {
        const source = figures[name]!(variant);
        return {
          ...source,
          config: { ...source.config, worker: false, sharedRenderer: 'auto' },
        };
      };
      const container = cell();
      charts.push({ chart: createChart(container, figure(0)), cell: container, figure });
    }
    const settle = async () => {
      await Promise.all(
        charts.map(async ({ chart }) => {
          await chart.ready;
          await componentsReady(chart);
        }),
      );
      await frame();
    };
    await settle();
    const mounted = contextBudget();
    const shared = charts.map(({ chart }) => chart.three.root.shared);
    const lost =
      charts.some(({ chart }) => chart.three.root.contextLost) ||
      maps.some((map) => map.getCanvas().getContext('webgl2')!.isContextLost());
    for (const { chart } of charts) {
      const canvas = chart.three.root.canvas;
      const rect = canvas.getBoundingClientRect();
      canvas.dispatchEvent(
        new PointerEvent('pointermove', {
          bubbles: true,
          pointerType: 'mouse',
          clientX: rect.left + rect.width / 2,
          clientY: rect.top + rect.height / 2,
        }),
      );
    }
    await frame();
    await Promise.all(charts.map(({ chart, figure }) => chart.react(figure(1))));
    await settle();
    await Promise.all(charts.map(({ chart }) => chart.relayout({ width: 320, height: 240 })));
    await settle();
    const renderers = [...new Set(charts.map(({ chart }) => chart.three.renderer))];
    // Alternate both teardown order and the public teardown entry point.
    if (round % 2) charts.reverse();
    for (const { chart, cell: container } of charts.splice(0)) {
      if (round % 2) purge(container);
      else chart.destroy();
    }
    for (const map of maps.splice(0)) map.remove();
    return {
      families: [...FAMILIES],
      mounted,
      shared,
      lost,
      retired: contextBudget(),
      held: {
        contexts: renderers.filter((renderer) => !renderer.getContext().isContextLost()).length,
        geometries: renderers.reduce((n, r) => n + r.info.memory.geometries, 0),
        textures: renderers.reduce((n, r) => n + r.info.memory.textures, 0),
        programs: renderers.reduce((n, r) => n + (r.info.programs?.length ?? 0), 0),
      },
    };
  } finally {
    for (const { chart } of charts) chart.destroy();
    for (const map of maps) map.remove();
    dashboard.remove();
  }
}
