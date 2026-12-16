/** Drawing loads on first use; pure helper import paths remain available. */
import { loadLinesMarkers3D } from '@mk7s/holochart-render';
import type { TraceRenderer } from '@mk7s/holochart-runtime';
import type { Scatter3dCalc } from './calc.ts';
import { lazyTraceRenderer } from '../shared/lazy-view.ts';
export {
  lineColors,
  textAnchor3d,
  textLabels3d,
  errorSegments,
  lineRender3d,
  lineMesh3d,
} from './plot-data.ts';
const renderer = /* @__PURE__ */ lazyTraceRenderer<Scatter3dCalc>('scatter3d', () =>
  Promise.all([import('./view.ts'), loadLinesMarkers3D()]).then(([mod]) => mod.scatter3dRenderer),
);
export const scatter3dRenderer: TraceRenderer<Scatter3dCalc> = renderer;
