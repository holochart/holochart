/**
 * The annotations component (plan E5.4): `layout.annotations[]` text with optional arrows,
 * anchored to data, axis domains or paper, drawn in the overlay.
 *
 * This module has the attributes, defaults and margin push; drawing and pointer input (`view.ts`)
 * load the first time a figure has an annotation.
 */
import type { ComponentModule } from '@mk7s/holochart-runtime';
import { oracleMeasure } from '../shared/text.ts';
import { annotationExtremes } from './extremes.ts';
import { subplotTitlePush } from './margin.ts';
import { annotationsRenderer } from './renderer.ts';
import { annotationsAttributes, supplyAnnotationDefaults } from './schema.ts';

/** The annotations component (`layout.annotations`, E5.4). */
export const annotationsComponent: ComponentModule = {
  name: 'annotations',
  order: 40,
  layoutSchema: { annotations: annotationsAttributes },
  supplyLayoutDefaults(_layoutIn, layoutOut, ctx) {
    supplyAnnotationDefaults(layoutOut, ctx);
  },
  // Only `makeSubplots` titles on the top row push (see `subplotTitlePush`).
  pushMargin: (ctx) => subplotTitlePush(ctx.fullLayout, oracleMeasure),
  extremes: (ctx) =>
    annotationExtremes(ctx.fullLayout, ctx.axes, ctx.fullData.length, oracleMeasure),
  draw: annotationsRenderer,
};
