/** The script build takes `plot.ts` instead (`packages/holochart/tsdown.config.ts`). */
import { lazyComponentRenderer } from '../shared/lazy-component.ts';
import { smithSubplotIds } from './layout-defaults.ts';

export const smithRenderer = /* @__PURE__ */ lazyComponentRenderer(
  (ctx) => smithSubplotIds(ctx.fullLayout).length > 0,
  () => import('./plot.ts').then((m) => m.smithRenderer),
);
