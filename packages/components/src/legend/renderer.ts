import { lazyRenderer } from '../shared/lazy-view.ts';
import { legendShown } from './layout.ts';
import { legendIds } from './schema.ts';

export const legendRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'legend',
  used: (ctx) => legendIds(ctx.fullLayout).some((id) => legendShown(ctx.fullLayout, id)),
  load: () => import('./view.ts').then((module) => module.createLegendView),
});
