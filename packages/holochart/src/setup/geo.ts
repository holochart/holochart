/**
 * Registers the maps for `@mk7s/holochart/auto`. It names the trace modules, so an app's bundler
 * leaves out the rest of their package; the public entry exports all of it.
 */
import { register } from '@mk7s/holochart-runtime';
import { choropleth, scattergeo } from '@mk7s/holochart-traces-geo';

register(scattergeo, choropleth);
