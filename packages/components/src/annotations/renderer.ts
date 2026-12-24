import { lazyRenderer } from '../shared/lazy-view.ts';
import { annotationsOf } from './schema.ts';

/**
 * The annotations' renderer: drawing loads the first time a figure has an annotation. The classic
 * scripts replace this module: they contain it (`scripts/build/classic-feature-loader.ts`).
 */
export const annotationsRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'annotations',
  used: (ctx) => annotationsOf(ctx.fullLayout).length > 0,
  load: () => import('./view.ts').then((m) => m.createAnnotationsView),
});
