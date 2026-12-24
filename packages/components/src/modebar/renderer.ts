import { lazyRenderer } from '../shared/lazy-view.ts';

/**
 * The modebar's renderer. Its toolbar loads on first use, and once the chart is drawn when it shows
 * on hover only. The classic scripts replace this module: they contain the toolbar
 * (`scripts/build/classic-feature-loader.ts`).
 */
export const modebarRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'modebar',
  used: ({ fullConfig }) => fullConfig?.displayModeBar !== false && fullConfig?.staticPlot !== true,
  deferred: ({ fullConfig }) => fullConfig?.displayModeBar !== true,
  load: () => import('./view.ts').then((m) => m.createModebarComponentView),
});
