/**
 * What `@mk7s/holochart/core` registers. Modules with side effects that more than one entry imports
 * live in this folder, and each is a build entry of its own (`dist/setup/`): `sideEffects` in
 * package.json has to name their files, which it can't for a shared chunk with a hash. An app
 * bundler would drop such a chunk, and the registrations with it.
 */
import { axesComponent, modebarComponent, titleComponent } from '@mk7s/holochart-components';
import { register, registry } from '@mk7s/holochart-runtime';
import { effectsComponent } from '../effects/component.ts';
import { onDemand } from '../on-demand/index.ts';
import { view3dComponent } from '../view3d/component.ts';

register(axesComponent, titleComponent, modebarComponent, view3dComponent, effectsComponent);
registry.onDemand = onDemand;
