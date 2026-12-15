import { lazyRenderer } from '../shared/lazy-view.ts';
import { annotationsOf } from './schema.ts';

export const annotationsRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'annotations',
  used: (ctx) => annotationsOf(ctx.fullLayout).some((a) => a.visible || a.clicktoshow !== false),
  load: () => import('./view.ts').then((module) => module.createAnnotationsView),
});
