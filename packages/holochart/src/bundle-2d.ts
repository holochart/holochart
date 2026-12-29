/**
 * The initial registry and API of the classic script. Optional families register into the
 * same registry as this core when their scripts load.
 */
import { builtinComponents } from '@mk7s/holochart-components';
import { registerBuiltinColors, registerTimeZones } from '@mk7s/holochart-core';
import { provideCpuPointIndexPreparer } from '@mk7s/holochart-render';
import * as runtime from '@mk7s/holochart-runtime';
import { builtinThemes } from '@mk7s/holochart-themes';
import { basicTraces, prepareBasicPointIndex } from '@mk7s/holochart-traces-basic';
import { withCoreView3D } from './view3d/core.ts';

/**
 * The built-in modules of the initial script, registered through the same
 * public API plugins use (E22.1).
 */
export const builtins: readonly runtime.Registrable[] = withCoreView3D([
  ...basicTraces,
  ...builtinComponents,
]);

// `fx` declares the hover and drag attributes: a chart registers it, but `validate` may run first.
runtime.register(...builtins, runtime.fxComponent, ...builtinThemes);
// Every named palette and colorscale of plan E8.2 (partial bundles opt in; see core `colors`).
registerBuiltinColors();
registerTimeZones();
provideCpuPointIndexPreparer(prepareBasicPointIndex);

export * from './exports-core.ts';
export { plotSchema, validate } from './exports-validate.ts';
export * from './exports-basic.ts';
