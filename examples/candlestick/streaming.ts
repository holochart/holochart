import { priceStream } from '../_lib/price-stream.ts';
import type { ExampleMeta } from '../_lib/types.ts';
export const meta: ExampleMeta = {
  title: 'Candlestick: streaming',
  description: 'Append price bars using incremental calc.',
  tags: ['candlestick', 'streaming', 'no-visual-test'],
  size: { width: 640, height: 400 },
};
export const run = (el: HTMLElement) => priceStream(el, 'candlestick');
