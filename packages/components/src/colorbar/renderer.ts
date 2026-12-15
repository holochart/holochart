import { lazyRenderer } from '../shared/lazy-view.ts';
import { colorbarEntries, moduleLookup } from './layout.ts';

export const colorbarRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'colorbar',
  used: (ctx) => colorbarEntries(ctx.fullData, ctx.fullLayout, moduleLookup(ctx)).length > 0,
  load: () => import('./view.ts').then((module) => module.createColorbarView),
});
