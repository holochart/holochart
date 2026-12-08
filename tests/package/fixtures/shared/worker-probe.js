import { createChart } from '@mk7s/holochart';
import '@mk7s/holochart/graph';
import { forceLayout, layoutInWorker } from '@mk7s/holochart-traces-graph';

/** Same packed-package worker probe in Vite, webpack and Next's client bundle. */
export async function runWorkerProbe() {
  const completed = [],
    warnings = [],
    rows = [];
  const NativeWorker = globalThis.Worker;
  globalThis.Worker = class extends NativeWorker {
    constructor(...args) {
      super(...args);
      this.jobs = new Map();
      this.addEventListener('message', ({ data }) => {
        if (data?.type === 'done' && this.jobs.has(data.id)) completed.push(this.jobs.get(data.id));
      });
    }
    postMessage(message, ...options) {
      if (message?.type === 'calc') this.jobs.set(message.id, message.task);
      if (message?.type === 'layout') this.jobs.set(message.id, `graph:${message.arrangement}`);
      return super.postMessage(message, ...options);
    }
  };
  const warn = console.warn;
  console.warn = (...messages) => {
    warnings.push(messages.join(' '));
    warn(...messages);
  };
  const same = (a, b) => a.length === b.length && a.every((value, i) => value === b[i]);
  const bytesOf = (array) => new Uint8Array(array.buffer, array.byteOffset, array.byteLength);
  const buffers = (value, result = new Map()) => {
    if (ArrayBuffer.isView(value)) result.set(value.buffer, new Uint8Array(value.buffer.slice(0)));
    else if (value && typeof value === 'object')
      for (const item of Object.values(value)) buffers(item, result);
    return result;
  };
  const attached = (snapshot) =>
    [...snapshot].every(([buffer, bytes]) => same(new Uint8Array(buffer), bytes));
  const field = () => {
    const n = 7,
      x = [],
      y = [],
      z = [],
      value = [];
    for (let k = 0; k < n; k++)
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          x.push(i);
          y.push(j);
          z.push(k);
          value.push(Math.hypot(i - 3, j - 3, k - 3));
        }
    return Object.fromEntries(
      Object.entries({ x, y, z, value }).map(([key, array]) => [key, Float64Array.from(array)]),
    );
  };
  const layout = {
    width: 320,
    height: 240,
    showlegend: false,
    xaxis: { visible: false },
    yaxis: { visible: false },
    scene: { xaxis: { visible: false }, yaxis: { visible: false }, zaxis: { visible: false } },
  };
  const image = async (trace, worker) => {
    const div = document.createElement('div');
    document.body.append(div);
    const chart = createChart(div, { data: [trace], layout, config: { worker, staticPlot: true } });
    try {
      await chart.ready;
      return await chart.toImage({ width: 320, height: 240, format: 'png' });
    } finally {
      chart.destroy();
      div.remove();
    }
  };
  const drawGraph = async (nodes, worker) => {
    const before = completed.filter((name) => name === 'graph:force').length;
    const div = document.createElement('div');
    document.body.append(div);
    const source = Int32Array.from({ length: nodes }, (_, i) => i);
    const chart = createChart(div, {
      data: [
        {
          type: 'graph',
          arrangement: 'force',
          force: { ticks: 2 },
          node: { size: new Float64Array(nodes).fill(6) },
          link: { source, target: source.map((i) => (i + 1) % nodes) },
        },
      ],
      layout,
      config: worker === undefined ? { staticPlot: true } : { staticPlot: true, worker },
    });
    try {
      await chart.ready;
      return {
        mode: chart.fullData[0].worker,
        jobs: completed.filter((name) => name === 'graph:force').length - before,
      };
    } finally {
      chart.destroy();
      div.remove();
    }
  };
  try {
    for (const type of [
      'scatter',
      'histogram2d',
      'histogram2dcontour',
      'contour',
      'isosurface',
      'volume',
      'volume-raymarch',
      'streamtube',
    ]) {
      let trace;
      if (type === 'scatter' || type.startsWith('histogram')) {
        const x = Float64Array.from({ length: 4000 }, (_, i) => i % 71);
        const y = Float64Array.from(x, (_, i) => i % 37);
        trace = {
          type,
          x,
          y,
          showscale: false,
          ...(type === 'scatter' ? { mode: 'markers', marker: { size: 3 } } : {}),
        };
      } else if (type === 'contour') {
        trace = {
          type,
          showscale: false,
          z: [
            Float64Array.from([0, 1, 2, 3]),
            Float64Array.from([1, NaN, 3, 4]),
            Float64Array.from([2, 3, 4, 5]),
          ],
        };
      } else {
        const f = field();
        trace =
          type === 'streamtube'
            ? {
                type,
                x: f.x,
                y: f.y,
                z: f.z,
                u: Float64Array.from(f.x, () => 1),
                v: Float64Array.from(f.y, () => 0.3),
                w: Float64Array.from(f.z, () => 0.1),
                starts: { x: [1], y: [1], z: [1] },
                showscale: false,
              }
            : {
                ...f,
                type: type === 'volume-raymarch' ? 'volume' : type,
                ...(type.startsWith('volume')
                  ? { render: type === 'volume-raymarch' ? 'raymarch' : 'isosurfaces' }
                  : {}),
                showscale: false,
                isomin: 1,
                isomax: 3,
                surface: { count: 2 },
              };
      }
      const snapshot = buffers(trace);
      const native = await image(trace, false),
        worker = await image(trace, true);
      rows.push({
        type,
        comparison: 'png',
        equal: native === worker,
        attached: attached(snapshot),
      });
    }
    const graph = {
      nodes: 8,
      source: Int32Array.from([0, 1, 2, 3, 4, 5, 6]),
      target: Int32Array.from([1, 2, 3, 4, 5, 6, 7]),
      weight: Float64Array.from({ length: 7 }, () => 1),
      halfWidth: new Float64Array(8),
      halfHeight: new Float64Array(8),
      x: new Float64Array(8).fill(NaN),
      y: new Float64Array(8).fill(NaN),
    };
    const snapshot = buffers(graph),
      options = { ticks: 40, seed: 42 };
    const native = forceLayout(graph, options),
      worker = await layoutInWorker(graph, 'force', options);
    rows.push({
      type: 'graph-force',
      comparison: 'position-bytes',
      equal:
        same(bytesOf(native.x), bytesOf(worker.x)) && same(bytesOf(native.y), bytesOf(worker.y)),
      attached: attached(snapshot),
    });
    const graphDefault = {
      small: await drawGraph(32),
      large: await drawGraph(1_000),
      disabled: await drawGraph(1_000, false),
    };
    return { rows, completed: [...new Set(completed)], warnings, graphDefault };
  } finally {
    globalThis.Worker = NativeWorker;
    console.warn = warn;
  }
}
