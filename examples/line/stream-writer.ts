import { createChart, streamTrace } from '@mk7s/holochart';
import { gaussian, rng } from '../_lib/rng.ts';
import type { ExampleHandle, ExampleMeta } from '../_lib/types.ts';

/**
 * `streamTrace` (V3-S2): a source that sends two thousand readings a second, as an async iterable,
 * piped into a line. The writer buffers the readings and appends them once per animation frame,
 * keeps the last 20 000 points (`maxPoints`) and slides the x axis to show the last 10 seconds
 * (`window`). A polite live region tells screen-reader users the newest value every 15 seconds.
 *
 * Compare `line/streaming`, which calls `extendTraces` itself on a timer, once per reading.
 */
export const meta: ExampleMeta = {
  title: 'Line: a 2 kHz stream through streamTrace',
  description:
    'Two thousand readings a second from an async iterable, coalesced into one append per frame, with a sliding 10-second window.',
  tags: ['line', 'streaming', 'live', 'performance', 'no-visual-test'],
};

/** Readings per second. */
const RATE = 2000;
/** Readings per message: the source sends a batch every 10 ms. */
const BATCH = RATE / 100;

/** A seeded sensor: batches of `{ x, y }` readings every 10 ms until `signal` aborts. */
async function* sensor(signal: AbortSignal): AsyncGenerator<{ x: number; y: number }[]> {
  const normal = gaussian(rng(41));
  let value = 0;
  let n = 0;
  while (!signal.aborted) {
    await new Promise((resolve) => setTimeout(resolve, 10));
    const batch: { x: number; y: number }[] = [];
    for (let i = 0; i < BATCH; i++) {
      const t = n++ / RATE;
      value += normal() * 0.05 + (Math.sin(t * 1.3) * 2 - value) * 0.01;
      batch.push({ x: t, y: value });
    }
    yield batch;
  }
}

export function run(el: HTMLElement): ExampleHandle {
  const chart = createChart(el, {
    data: [{ type: 'scatter', mode: 'lines', name: 'Sensor', x: [], y: [] }],
    layout: {
      title: { text: 'Sensor, 2,000 readings a second, last 10 seconds' },
      xaxis: { title: { text: 'Time (s)' } },
      yaxis: { title: { text: 'Reading' } },
    },
  });

  const abort = new AbortController();
  const stream = streamTrace(chart, 0, {
    maxPoints: 20_000,
    window: 10,
    announce: {
      format: (p) => `Sensor ${Number(p['y']).toFixed(2)} at ${Number(p['x']).toFixed(1)} s`,
    },
  });
  const ready = chart.ready.then(() => {
    if (!abort.signal.aborted) stream.pipe(sensor(abort.signal));
  });

  return {
    ready,
    renderer: chart.three.renderer,
    dispose() {
      abort.abort();
      void stream.close().catch(() => undefined);
      chart.destroy();
    },
  };
}
