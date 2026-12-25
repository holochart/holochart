import {
  componentsReady,
  createChart,
  sceneFor,
  type Figure,
  type TraceInput,
} from '@mk7s/holochart';
import { gridField, linspace } from '../_lib/streamtube-data.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

export const meta: ExampleMeta = {
  title: 'Interaction: scene axis clipping',
  description: 'Fragment clipping and picking at fixed and reversed scene ranges.',
  tags: ['dev', '3d', 'interaction', 'no-visual-test'],
  size: { width: 500, height: 500 },
};

type Family =
  | 'mesh3d'
  | 'cone'
  | 'streamtube'
  | 'bar3d'
  | 'bar3d-standard'
  | 'sprite'
  | 'sphere'
  | 'line'
  | 'dash'
  | 'tube'
  | 'ribbon'
  | 'text'
  | 'errors'
  | 'projection'
  | 'surface';
const traces: Record<Family, TraceInput> = {
  sprite: {
    type: 'scatter3d',
    mode: 'markers',
    x: [0.5, 1.4],
    y: [0, 0],
    z: [0, 0],
    marker: { size: 50, color: '#d62728' },
  },
  sphere: {
    type: 'scatter3d',
    mode: 'markers',
    x: [0.5, 1.4],
    y: [0, 0],
    z: [0, 0],
    marker: { render: 'sphere', size: 50, color: '#d62728' },
  },
  line: {
    type: 'scatter3d',
    mode: 'lines',
    x: [-2, 0, 2],
    y: [0, 0, 0],
    z: [0, 0, 0],
    line: { width: 14, color: '#d62728' },
  },
  dash: {
    type: 'scatter3d',
    mode: 'lines',
    x: [-2, 0, 2],
    y: [0, 0, 0],
    z: [0, 0, 0],
    line: { width: 14, color: '#d62728', dash: 'dash' },
  },
  tube: {
    type: 'scatter3d',
    mode: 'lines',
    x: [-2, 0, 2],
    y: [0, 0, 0],
    z: [0, 0, 0],
    line: { render: 'tube', radius: 0.04, color: '#d62728', material: { type: 'flat' } },
  },
  ribbon: {
    type: 'scatter3d',
    mode: 'lines',
    x: [-2, 0, 2],
    y: [0, 0, 0],
    z: [0, 0, 0],
    line: {
      render: 'ribbon',
      ribbon: { axis: 'y', width: 0.3 },
      color: '#d62728',
      material: { type: 'flat' },
    },
  },
  text: {
    type: 'scatter3d',
    mode: 'text',
    x: [0.5, 1.4],
    y: [0, 0],
    z: [0, 0],
    text: ['MMMM', 'MMMM'],
    textfont: { color: '#d62728', size: 30 },
    textposition: 'middle center',
  },
  errors: {
    type: 'scatter3d',
    mode: 'none',
    x: [0],
    y: [0],
    z: [0],
    error_x: { type: 'constant', value: 2, thickness: 14, color: '#d62728' },
  },
  projection: {
    type: 'scatter3d',
    mode: 'markers',
    x: [0.5, 1.4],
    y: [0, 0],
    z: [0, 0],
    marker: { size: 10, color: '#d62728' },
    projection: { z: { show: true, scale: 8 } },
  },
  surface: {
    type: 'scatter3d',
    mode: 'none',
    x: [-2, 2, 2, -2],
    y: [-0.4, -0.4, 0.4, 0.4],
    z: [0, 0, 0, 0],
    surfaceaxis: 2,
    surfacecolor: '#d62728',
  },
  mesh3d: {
    type: 'mesh3d',
    x: [-2, 2, 2, -2],
    y: [-0.4, -0.4, 0.4, 0.4],
    z: [0, 0, 0, 0],
    i: [0, 0],
    j: [1, 2],
    k: [2, 3],
    facecolor: ['#d62728', '#d62728'],
    lighting: { ambient: 1, diffuse: 0, specular: 0 },
  },
  cone: {
    type: 'cone',
    x: [0],
    y: [0],
    z: [0],
    u: [4],
    v: [0],
    w: [0],
    sizemode: 'raw',
    sizeref: 1,
    anchor: 'tail',
    colorscale: [
      [0, '#d62728'],
      [1, '#d62728'],
    ],
    showscale: false,
    lighting: { ambient: 1, diffuse: 0, specular: 0 },
  },
  streamtube: {
    type: 'streamtube',
    ...gridField(linspace(9, -2, 2), linspace(3, -1, 1), linspace(3, -1, 1), (x) => [
      2 + x / 3,
      0,
      0,
    ]),
    starts: { x: [-2], y: [0], z: [0] },
    sizeref: 0.3,
    showscale: false,
    colorscale: [
      [0, '#d62728'],
      [1, '#d62728'],
    ],
    lighting: { ambient: 1, diffuse: 0, specular: 0 },
  },
  bar3d: {
    type: 'bar3d',
    x: [0],
    y: [0],
    z: [1],
    base: -0.5,
    width: 4,
    depth: 0.6,
    marker: { color: '#d62728', line: { width: 0 } },
    lighting: { ambient: 1, diffuse: 0, specular: 0 },
  },
  'bar3d-standard': {
    type: 'bar3d',
    x: [0],
    y: [0],
    z: [1],
    base: -0.5,
    width: 4,
    depth: 0.6,
    marker: { color: '#d62728', line: { width: 0 } },
    material: { type: 'standard', roughness: 1 },
  },
};

export function run(el: HTMLElement): ExampleHandle {
  const axis = { range: [-1, 1], visible: false };
  const figure: Figure = {
    data: [traces.mesh3d],
    layout: {
      template: 'none',
      margin: { l: 0, r: 0, t: 0, b: 0 },
      showlegend: false,
      scene: {
        xaxis: axis,
        yaxis: axis,
        zaxis: axis,
        aspectmode: 'cube',
        camera: {
          eye: { x: 0, y: 0, z: 2 },
          up: { x: 0, y: 1, z: 0 },
          projection: { type: 'orthographic' },
        },
      },
    },
    config: { displayModeBar: false, sharedRenderer: false },
  };
  const chart = createChart(el, figure);
  let dataOffset = 0;
  const settle = async () => {
    await chart.ready;
    await componentsReady(chart);
    await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  };
  const hook = {
    chart,
    async cull(name: 'cone' | 'bar3d', outside: boolean, origin = 0, opacity = 1) {
      await hook.family(name, origin);
      await chart.restyle({ x: [[origin + (outside ? 100 : 0)]], opacity });
      let draws = 0;
      let object: import('three').Object3D | undefined;
      for (const v of chart.three.viewports)
        v.scene.traverse((o) => {
          if (o.name === (name === 'cone' ? 'holochart:cones' : 'holochart:bar3d')) object = o;
        });
      if (!object) throw new Error('Missing instanced drawable');
      const before = object.onBeforeRender;
      object.onBeforeRender = function (...args) {
        draws++;
        before.apply(this, args);
      };
      await settle();
      chart.three.root.renderNow();
      object.onBeforeRender = before;
      return { draws, culled: object.frustumCulled };
    },
    async family(name: Family, offset = 0) {
      dataOffset = offset;
      const trace = traces[name] as Record<string, unknown>;
      const starts = trace['starts'] as { x: number[]; y: number[]; z: number[] } | undefined;
      await chart.react({
        ...figure,
        data: [
          {
            ...trace,
            x: (trace['x'] as number[]).map((x) => x + offset),
            ...(starts ? { starts: { ...starts, x: starts.x.map((x) => x + offset) } } : {}),
          } as TraceInput,
        ],
        layout: {
          ...figure.layout,
          scene: { ...figure.layout?.scene, xaxis: { ...axis, range: [offset - 1, offset + 1] } },
        },
      });
      await settle();
    },
    async range(range: [number, number]) {
      await chart.relayout({ 'scene.xaxis.range': range.map((x) => x + dataOffset) });
      await settle();
    },
    async boundary(name: 'sprite' | 'sphere', perspective = false, translucent = false, x = 0.95) {
      await hook.family(name);
      await chart.restyle({
        x: [[x]],
        y: [[0]],
        z: [[0]],
        'marker.size': 100,
        'marker.opacity': translucent ? 0.6 : 1,
      });
      await chart.relayout({
        'scene.camera.projection.type': perspective ? 'perspective' : 'orthographic',
      });
      await settle();
    },
    async resize(width: number, height: number) {
      await chart.relayout({ width, height });
      await chart.resize();
      await settle();
    },
    project(x: number, y: number, z: number) {
      const scene = sceneFor(chart.fullLayout!, chart.fullData[0]!)!;
      const point = scene.toWorld(x + dataOffset, y, z);
      const screen = scene.project(...point);
      const rect = chart.three.root.canvas.getBoundingClientRect();
      return { x: rect.left + screen.x, y: rect.top + screen.y };
    },
  };
  Object.assign(window, { __sceneClip: hook });
  return {
    ready: settle(),
    dispose() {
      chart.destroy();
      delete (window as unknown as { __sceneClip?: unknown }).__sceneClip;
    },
  };
}
