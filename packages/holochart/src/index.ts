/**
 * @mk7s/holochart — the full bundle: core, the chart runtime, and every built-in trace and
 * component registered into the shared registry (ADR-019), 3D scenes and traces included. For
 * smaller bundles, import `@mk7s/holochart-runtime` and register only the modules you use (E21.1).
 *
 * The classic entry loads basic traces first and adds families on demand. The standalone
 * `holochart-all.iife.min.js` entry includes this bundle and the geo package.
 */
import { builtinComponents } from '@mk7s/holochart-components';
import { registerBuiltinColors, registerTimeZones } from '@mk7s/holochart-core';
import { provideCpuPointIndexPreparer } from '@mk7s/holochart-render';
import * as runtime from '@mk7s/holochart-runtime';
import { builtinThemes } from '@mk7s/holochart-themes';
import { traces3d } from '@mk7s/holochart-traces-3d';
import { prepareBasicPointIndex } from '@mk7s/holochart-traces-basic';
import { traces2d } from './traces-2d.ts';
import { withView3D } from './view3d/index.ts';

/** Every built-in module, registered through the same public `register` API plugins use (E22.1). */
export const builtins: readonly runtime.Registrable[] = withView3D([
  ...traces2d,
  ...traces3d,
  ...builtinComponents,
]);

// `fx` declares the hover and drag attributes: a chart registers it, but `validate` may run first.
runtime.register(...builtins, runtime.fxComponent, ...builtinThemes);
// Every named palette and colorscale of plan E8.2 (partial bundles opt in; see core `colors`).
registerBuiltinColors();
registerTimeZones();
provideCpuPointIndexPreparer(prepareBasicPointIndex);

export * from './exports-core.ts';
export * from './exports-validate.ts';
export * from './exports-basic.ts';
export * from './exports-stats.ts';
export * from './exports-sci.ts';
export * from './exports-carpet.ts';
export * from './exports-contourcarpet.ts';
export * from './exports-smith.ts';
export * from './exports-finance.ts';
export * from './exports-hier.ts';
export * from './exports-express.ts';
export * from './exports-3d.ts';
