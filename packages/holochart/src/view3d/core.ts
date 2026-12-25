/**
 * The 2.5D wrappers carried by the basic classic chart bundle. Each has a module of its own, so
 * `@mk7s/holochart/bar` doesn't bring scatter and pie.
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { bar, pie, scatter } from '@mk7s/holochart-traces-basic';
import { view3dComponent } from './component.ts';
import { effectsComponent } from '../effects/component.ts';
import { extrudedBar, installBarExtruder } from './bar.ts';
import { extrudedPie } from './pie.ts';
import { extrudedScatter } from './scatter.ts';

/** Install the shared views, keeping their optional trace wrappers on their own entries. */
export function withCoreView3D(modules: readonly Registrable[]): Registrable[] {
  installBarExtruder();
  return [
    ...modules.map((m) =>
      m === bar ? extrudedBar : m === scatter ? extrudedScatter : m === pie ? extrudedPie : m,
    ),
    view3dComponent,
    effectsComponent,
  ];
}
