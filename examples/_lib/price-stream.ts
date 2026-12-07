import { createChart, type Figure } from '@mk7s/holochart';
import type { ExampleHandle } from './types.ts';
export function priceStream(el: HTMLElement, type: 'candlestick' | 'ohlc'): ExampleHandle {
  const input = {
    x: [0, 1, 2],
    open: [2, 3, 3],
    high: [4, 4, 4],
    low: [1, 2, 2],
    close: [3, 3, 2],
  };
  const figure: Figure = {
    data: [{ type, ...input }],
    layout: {
      template: 'none',
      margin: { l: 45, r: 15, t: 20, b: 35 },
      xaxis: { range: [-1, 10], rangeslider: { visible: false } },
      yaxis: { range: [0, 8] },
      showlegend: false,
    },
    config: { displayModeBar: false },
  };
  const chart = createChart(el, figure);
  let n = 3;
  let previousBuffer: ArrayBufferLike | undefined;
  let reused = 0;
  const add = async () => {
    const x = n++,
      o = 2 + (x % 3),
      c = o + (x % 2 ? 1 : -1),
      patch = {
        x: [[x]],
        open: [[o]],
        high: [[Math.max(o, c) + 1]],
        low: [[Math.min(o, c) - 1]],
        close: [[c]],
      };
    await chart.extendTraces(patch, [0]);
    const buffer = (chart.getCalcdata(0) as { close: Float64Array }).close.buffer;
    if (buffer === previousBuffer) reused++;
    previousBuffer = buffer;
  };
  const button = document.createElement('button');
  button.textContent = 'Append bar';
  button.addEventListener('click', () => void add());
  if (new URLSearchParams(location.search).get('test') !== '1') el.append(button);
  Object.assign(window, {
    __priceStream: {
      chart,
      add,
      get reused() {
        return reused;
      },
      async reference() {
        await chart.react({ data: chart.data, layout: chart.layout, config: figure.config });
      },
      async reset() {
        n = 3;
        await chart.react(figure);
      },
    },
  });
  return {
    ready: chart.ready.then(() => undefined),
    dispose() {
      button.remove();
      chart.destroy();
      delete (window as unknown as { __priceStream?: unknown }).__priceStream;
    },
  };
}
