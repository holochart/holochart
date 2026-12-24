/**
 * Entry of `holochart-graph3d.iife.min.js`: the `graph3d` trace, drawn in the 3D add-on's scene.
 * The main script loads it when a figure first needs it; the page loads
 * `holochart-3d.iife.min.js` itself, as for the other 3D traces.
 */
import {
  forceLayout3d,
  graph3d,
  graph3dAttributes,
  GRAPH3D_ARRANGEMENTS,
  layeredLayout3d,
  tracesGraph3d,
} from '@mk7s/holochart-traces-graph';
import { installFamily } from './family-pack.ts';

export const modules = tracesGraph3d;
installFamily('graph3d', modules, {
  forceLayout3d,
  graph3d,
  graph3dAttributes,
  GRAPH3D_ARRANGEMENTS,
  layeredLayout3d,
  tracesGraph3d,
});
