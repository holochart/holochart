/**
 * Entry of `holochart-graph.iife.min.js`: the `graph`, `chord` and `decisiontree` traces with
 * their layouts, which the main script loads when a figure first needs them. `graph3d` needs the
 * 3D scene and has its own script (`graph3d.ts`).
 */
import * as api from '../exports-graph.ts';
import { installFamily } from './family-pack.ts';

export const modules = [...api.tracesGraph, ...api.tracesDecisionTree];
installFamily('graph', modules, api);
