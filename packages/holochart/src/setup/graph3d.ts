/**
 * Registers 3D graphs, with their scene, for `@mk7s/holochart/auto`. It names the trace modules, so an app's bundler
 * leaves out the rest of their package; the public entry exports all of it.
 */
import { register } from '@mk7s/holochart-runtime';
import { sceneComponent } from '@mk7s/holochart-traces-3d';
import { graph3d } from '@mk7s/holochart-traces-graph';

register(sceneComponent, graph3d);
