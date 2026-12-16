import { createChart } from '../../../../packages/holochart/src/index.ts';

export interface PriceProbeOptions {
  type: 'candlestick' | 'ohlc';
  count: number;
  samples: number;
  autorange: boolean;
  diagnostics: boolean;
}
export interface PriceProbeSample {
  callMs: number;
  readyMs: number;
  passes: { total: number; phases: Record<string, number> }[];
}
declare global {
  interface Window {
    __priceAppendBench: {
      run(options: PriceProbeOptions): Promise<{
        renderer: string;
        first: PriceProbeSample;
        warm: PriceProbeSample[];
        length: number;
      }>;
    };
  }
}

window.__priceAppendBench = {
  async run(options) {
    const host = document.getElementById('chart')!;
    const x = Float64Array.from({ length: options.count }, (_, i) => i);
    const prices = {
      open: Float64Array.from(x, () => 10),
      high: Float64Array.from(x, () => 12),
      low: Float64Array.from(x, () => 9),
      close: Float64Array.from(x, () => 11),
    };
    const chart = createChart(host, {
      data: [{ type: options.type, x, ...prices }],
      layout: {
        width: 640,
        height: 400,
        showlegend: false,
        xaxis: {
          rangeslider: { visible: false },
          ...(options.autorange ? {} : { range: [0, options.count + options.samples + 1] }),
        },
        yaxis: options.autorange ? {} : { range: [8, 13] },
      },
      config: { debug: options.diagnostics, displayModeBar: false },
    });
    const debug = console.debug;
    let passes: PriceProbeSample['passes'] = [];
    console.debug = (message, data) => {
      if (message === '[holochart] pipeline timings (wall-clock ms, including calc waits)')
        passes.push(data);
    };
    try {
      await chart.ready;
      const gl = chart.three.renderer.getContext();
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      const renderer = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
      const samples: PriceProbeSample[] = [];
      for (let i = 0; i <= options.samples; i++) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        passes = [];
        const update = {
          x: [[options.count + i]],
          open: [[10]],
          high: [[12]],
          low: [[9]],
          close: [[11]],
        };
        const start = performance.now();
        const ready = chart.extendTraces(update, [0]);
        const callMs = performance.now() - start;
        await ready;
        samples.push({ callMs, readyMs: performance.now() - start, passes });
      }
      const length = (chart.getCalcdata(0) as { length: number }).length;
      if (length !== options.count + options.samples + 1) throw new Error('Append did not finish');
      return { renderer, first: samples[0]!, warm: samples.slice(1), length };
    } finally {
      console.debug = debug;
      chart.destroy();
    }
  },
};
