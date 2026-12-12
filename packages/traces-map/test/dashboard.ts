import { setWorkerUrl } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import worker from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { FigureInput } from '@mk7s/holochart-core';
import { contextBudget } from '@mk7s/holochart-render';
import { createChart, register, type Chart } from '@mk7s/holochart-runtime';
import { scatter } from '@mk7s/holochart-traces-basic';
import { tracesMap } from '../src/index.ts';

setWorkerUrl(worker);
register(scatter, ...tracesMap);

const container = document.querySelector<HTMLElement>('#dashboard')!;
const charts: Chart[] = [];
const layout = { width: 220, height: 160, margin: { t: 10, b: 10, l: 10, r: 10 } };
const map = { style: 'white-bg', zoom: 2 };
const config = { sharedRenderer: true, displayModeBar: false, pixelRatio: 1 };
const marker = (color: string) => ({ size: 12, color });
const mapTrace = (color: string, subplot = 'map') => ({
  type: 'scattermap',
  subplot,
  lon: [0],
  lat: [0],
  mode: 'markers',
  marker: marker(color),
});

function add(figure: FigureInput) {
  const cell = document.createElement('div');
  cell.style.cssText = 'position:relative;width:220px;height:160px';
  container.append(cell);
  charts.push(createChart(cell, { ...figure, config }));
}

function dispose() {
  for (const chart of charts.splice(0)) chart.destroy();
  container.replaceChildren();
  return contextBudget();
}

Object.assign(window, {
  mapDashboard: {
    async mount() {
      add({
        data: [mapTrace('#ca3756'), mapTrace('#175eb2', 'map2')],
        layout: {
          ...layout,
          map: { ...map, domain: { x: [0, 0.45] } },
          map2: { ...map, domain: { x: [0.55, 1] } },
        },
      });
      add({ data: [mapTrace('#8b411c')], layout: { ...layout, map } });
      add({ data: [mapTrace('#8051c3')], layout: { ...layout, map } });
      const axis = { visible: false, range: [-1, 1] };
      for (let i = 0; i < 2; i++) {
        add({
          data: [{ type: 'scatter', x: [0], y: [0], mode: 'markers', marker: marker('#c68016') }],
          layout: { ...layout, xaxis: axis, yaxis: axis },
        });
      }
      await Promise.all(charts.map((chart) => chart.ready));
      return {
        budget: contextBudget(),
        shared: charts.map((chart) => chart.three.root.shared),
        lost: charts.some((chart) => chart.three.root.contextLost),
      };
    },
    async update() {
      await Promise.all([
        charts[0]!.relayout({ 'map.center.lon': 2 }),
        charts[1]!.relayout({ 'map.zoom': 3, 'map.bearing': 15 }),
        charts[2]!.restyle({ 'marker.size': 14 }),
        charts[3]!.restyle({ 'marker.size': 18 }),
        charts[4]!.restyle({ 'marker.size': 20 }),
      ]);
      return contextBudget();
    },
    async image() {
      const url = await charts[0]!.toImage();
      return { url, budget: contextBudget() };
    },
    dispose,
  },
});
