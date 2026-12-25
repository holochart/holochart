import { isDrawDragmode, type ComponentModule, type SubplotInfo } from '@mk7s/holochart-runtime';
import { LEGENDS, supplyLegendDefaults } from '../legend/schema.ts';
import { lazyRenderer } from '../shared/lazy-view.ts';
import { shapesOf } from '../shared/shapes.ts';
import { activeshapeAttributes, newshapeAttributes, supplyNewshapeDefaults } from './draw.ts';
import { shapeExtremes } from './geometry.ts';
import { shapesAttributes, supplyShapeDefaults } from './schema.ts';

/** The subplot drawn with axes `x` and `y`. */
export function subplotOf(
  subplots: ReadonlyMap<string, SubplotInfo>,
  x: { id: string } | undefined,
  y: { id: string } | undefined,
): SubplotInfo | undefined {
  if (!x || !y) return undefined;
  for (const sp of subplots.values()) if (sp.xaxis.id === x.id && sp.yaxis.id === y.id) return sp;
  return undefined;
}

/** The shapes component (`layout.shapes`, E5.5). */
export const shapesComponent: ComponentModule = {
  name: 'shapes',
  order: 35,
  layoutSchema: {
    shapes: shapesAttributes,
    newshape: newshapeAttributes,
    activeshape: activeshapeAttributes,
  },
  supplyLayoutDefaults(layoutIn, layoutOut, ctx) {
    supplyShapeDefaults(layoutOut);
    supplyNewshapeDefaults(layoutOut);
    // In the runtime the legend is defaulted before shapes (which draw above traces).
    // Shapes can introduce legend IDs and groups, including through templates.
    if (shapesOf(layoutOut).some((s) => s.showlegend && s.visible !== false)) {
      layoutOut.showlegend = true;
      if (layoutOut[LEGENDS]) supplyLegendDefaults(layoutIn, layoutOut, ctx);
    }
  },
  extremes: (ctx) => shapeExtremes(shapesOf(ctx.fullLayout), ctx.axes, ctx.fullData.length),
  draw: lazyRenderer({
    name: 'shapes',
    used: (ctx) =>
      shapesOf(ctx.fullLayout).some((shape) => shape.visible) ||
      isDrawDragmode(ctx.fullLayout['dragmode']),
    load: () =>
      import('./view.ts').then(
        ({ ShapesView }) =>
          (ctx) =>
            new ShapesView(ctx),
      ),
  }),
};
