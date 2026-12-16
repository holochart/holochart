/** Calc-only C5 probe; full chart append acceptance includes additional stages. */
import { calcOf } from '../../../packages/traces-finance/src/__testing__/figure.ts';
import { candlestick } from '../../../packages/traces-finance/src/candlestick/index.ts';
const n = 100_000,
  x = Array.from({ length: n }, (_, i) => i),
  open = x.map(() => 10),
  high = x.map(() => 12),
  low = x.map(() => 9),
  close = x.map(() => 11);
const initial = calcOf({ type: 'candlestick', x, open, high, low, close });
let previous = initial.calc;
const times: number[] = [];
for (let i = 0; i < 51; i++) {
  x.push(n + i);
  open.push(10);
  high.push(12);
  low.push(9);
  close.push(11);
  const trace = { ...initial.trace, x, open, high, low, close, _length: x.length };
  const edit = {
    at: 'end' as const,
    start: previous.length,
    count: 1,
    trimmed: 0,
    previous: previous.length,
    length: x.length,
    keys: ['x', 'open', 'high', 'low', 'close'],
  };
  const t = performance.now();
  previous = (await candlestick.calcAppend!(previous, trace, initial.ctx, edit))!;
  times.push(performance.now() - t);
}
const sorted = times.slice(1).sort((a, b) => a - b);
console.log(
  JSON.stringify({
    scope:
      'calcAppend only; excludes defaults,extremes,cross-trace,layout,geometry,GPU and rendering',
    bars: n,
    iterations: 50,
    firstMs: times[0],
    medianMs: sorted[25],
    p95Ms: sorted[47],
    maxMs: sorted.at(-1),
  }),
);
