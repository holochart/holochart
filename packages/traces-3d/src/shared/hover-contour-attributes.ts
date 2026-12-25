/** The `contour` container of `mesh3d`, `isosurface` and `volume` (drawn by `hover-contour.ts`). */
import { attr, type TraceDefaultsContext } from '@mk7s/holochart-core';

/** Plotly's `contour`: a line through the hovered point; `what` says which line. */
export function hoverContourAttribute(what: string) {
  return attr.object(
    {
      show: attr.boolean({
        dflt: false,
        editType: 'calc',
        description: `While hovering, draw the contour line through the hovered point: ${what}.`,
      }),
      color: attr.color({
        dflt: '#444',
        editType: 'calc',
        description: 'Color of the hover contour.',
      }),
      width: attr.number({
        min: 1,
        max: 16,
        dflt: 2,
        editType: 'calc',
        description: 'Width of the hover contour, px (Plotly draws 1 px whatever the width).',
      }),
    },
    {
      editType: 'calc',
      description: 'The contour drawn through the hovered point.',
      examples: [{ show: true, color: '#ffffff', width: 3 }],
    },
  );
}

/** Coerce `contour`: the style only when shown. */
export function supplyHoverContourDefaults(ctx: TraceDefaultsContext): void {
  if (!ctx.coerce<boolean>('contour.show')) return;
  ctx.coerce('contour.color');
  ctx.coerce('contour.width');
}
