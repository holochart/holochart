import { lazyRenderer } from '../shared/lazy-view.ts';

export const modebarRenderer = /* @__PURE__ */ lazyRenderer({
  name: 'modebar',
  used: ({ fullConfig }) => fullConfig?.displayModeBar !== false && fullConfig?.staticPlot !== true,
  load: () => import('./view.ts').then((module) => module.createModebarComponentView),
});
