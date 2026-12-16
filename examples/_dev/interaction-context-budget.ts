import { createChart, type Chart } from '@mk7s/holochart';
import { contextBudget, reserveWebGLContext } from '@mk7s/holochart-render';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Interaction: shared map and chart context budget',
  description: 'Four offline MapLibre maps and four charts share the seven-context limit.',
  tags: ['dev', 'interaction', 'no-visual-test'],
  size: { width: 800, height: 320 },
};

export function run(el: HTMLElement): ExampleHandle {
  const maps: MapLibreMap[] = [];
  const charts: Chart[] = [];
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(4,200px);';
  el.appendChild(grid);
  let disposed = false;
  const cell = () => {
    const element = document.createElement('div');
    element.style.cssText = 'position:relative;width:200px;height:160px;';
    grid.appendChild(element);
    return element;
  };
  const dispose = () => {
    disposed = true;
    for (const chart of charts.splice(0)) chart.destroy();
    for (const map of maps.splice(0)) map.remove();
    grid.remove();
    delete (window as unknown as { __contextBudget?: unknown }).__contextBudget;
  };
  const ready = (async () => {
    const [maplibre, worker] = await Promise.all([
      import('maplibre-gl'),
      import('maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'),
    ]);
    if (disposed) return;
    maplibre.setWorkerUrl(worker.default);
    const addMap = async () => {
      const release = reserveWebGLContext('map');
      const container = cell();
      let map: MapLibreMap;
      try {
        map = new maplibre.Map({
          container,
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
        container.remove();
        throw error;
      }
      map.once('remove', release);
      maps.push(map);
      await map.once('load');
      map.redraw();
    };
    for (let i = 0; i < 4; i++) await addMap();
    for (let i = 0; i < 4; i++) {
      charts.push(
        createChart(cell(), {
          data: [{ type: 'scatter', x: [0, 1, 2], y: [1, 3, 2] }],
          layout: { title: { text: `Chart ${i + 1}` }, margin: { l: 24, r: 8, t: 24, b: 24 } },
          config: { sharedRenderer: 'auto', displayModeBar: false },
        }),
      );
    }
    await Promise.all(charts.map((chart) => chart.ready));
    Object.assign(window, {
      __contextBudget: {
        snapshot: contextBudget,
        shared: () => charts.map((chart) => chart.three.root.shared),
        lost: () =>
          maps.some((map) => map.getCanvas().getContext('webgl2')!.isContextLost()) ||
          charts.some((chart) => chart.three.root.contextLost),
        addMap,
        removeMap: () => maps.pop()?.remove(),
        tryDedicated: () => {
          const container = cell();
          try {
            createChart(container, { config: { sharedRenderer: false } }).destroy();
          } finally {
            container.remove();
          }
        },
        dispose,
      },
    });
  })().catch((error: unknown) => {
    dispose();
    throw error;
  });
  return { ready, dispose };
}
