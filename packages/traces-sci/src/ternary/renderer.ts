/** The script build takes `plot.ts` instead (`packages/holochart/tsdown.config.ts`). */
import { lazyComponentRenderer } from '../shared/lazy-component.ts';
import { ternarySubplotIds } from './layout-defaults.ts';

export const ternaryRenderer = /* @__PURE__ */ lazyComponentRenderer(
  (ctx) => ternarySubplotIds(ctx.fullLayout).length > 0,
  () => import('./plot.ts').then((m) => m.ternaryRenderer),
);
