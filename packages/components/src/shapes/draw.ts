/**
 * Attributes and defaults of drawn shapes: `layout.newshape` and `layout.activeshape` (plan E5.5),
 * after plotly.js `components/shapes/draw_newshape`. The drawing itself is in `outline.ts`, which
 * loads with the shapes view.
 */
import { attr, fontSchema, isPlainObject, type FullLayout } from '@mk7s/holochart-core';
import { contrastColor } from '../shared/shapes.ts';
import { inheritFont, type FullFont } from '../shared/text.ts';
import { shapeItemAttributes, type FullShape } from './schema.ts';

// ---- Attributes ---------------------------------------------------------------------------------

/** `layout.newshape`: how drawn shapes look (Plotly's `newshape`, the attributes shapes have). */
export const newshapeAttributes = attr.object(
  {
    visible: shapeItemAttributes.visible,
    showlegend: shapeItemAttributes.showlegend,
    name: attr.string({ description: 'Legend name for newly drawn shapes.' }),
    legend: shapeItemAttributes.legend,
    legendgroup: shapeItemAttributes.legendgroup,
    legendrank: shapeItemAttributes.legendrank,
    line: attr.object(
      {
        color: attr.color({
          description:
            'Outline color. Default: a color contrasting with `plot_bgcolor` (`#444` on light, `#fff` on dark).',
        }),
        width: attr.number({ min: 0, dflt: 4, description: 'Outline width, px.' }),
        dash: attr.string({
          dflt: 'solid',
          description: 'Outline dash style (as `shapes[].line.dash`).',
        }),
      },
      { description: 'Outline of new shapes.' },
    ),
    fillcolor: attr.color({
      dflt: 'rgba(0,0,0,0)',
      description: 'Fill of new closed shapes (`drawopenpath` shapes are not filled).',
    }),
    fillrule: shapeItemAttributes.fillrule,
    opacity: attr.number({
      min: 0,
      max: 1,
      dflt: 1,
      description: 'Opacity of new shapes (the outline drawn while dragging shows at half of it).',
    }),
    layer: shapeItemAttributes.layer,
    drawdirection: attr.enumerated({
      values: ['ortho', 'horizontal', 'vertical', 'diagonal'],
      dflt: 'diagonal',
      description:
        'Constrains `drawline`, `drawrect` and `drawcircle` drags (as in Plotly): `diagonal` is free; `ortho` makes lines horizontal or vertical; `vertical` spans the plot height (rectangles; lines are vertical at the pointer); `horizontal` spans the plot width.',
    }),
    label: attr.object(
      {
        text: attr.string({ dflt: '', description: 'Label text of new shapes.' }),
        texttemplate: attr.string({
          dflt: '',
          description: 'Label template of new shapes (as `shapes[].label.texttemplate`).',
        }),
        texttemplatefallback: attr.any({
          dflt: '-',
          description:
            'Shown for a variable with no value (as `shapes[].label.texttemplatefallback`).',
        }),
        font: fontSchema('Label font. Defaults to `layout.font`.'),
        textposition: shapeItemAttributes.label.children.textposition,
        textangle: shapeItemAttributes.label.children.textangle,
        xanchor: shapeItemAttributes.label.children.xanchor,
        yanchor: shapeItemAttributes.label.children.yanchor,
        padding: shapeItemAttributes.label.children.padding,
      },
      { description: 'Label of new shapes.' },
    ),
  },
  {
    editType: 'none',
    description:
      'Style of shapes drawn with the draw `dragmode`s (`drawline`, `drawopenpath`, `drawclosedpath`, `drawcircle`, `drawrect`).',
  },
);

/** `layout.activeshape`: how the shape selected for erasing looks. */
export const activeshapeAttributes = attr.object(
  {
    fillcolor: attr.color({
      dflt: 'rgb(255,0,255)',
      description: 'Fill of the active shape (open paths stay unfilled).',
    }),
    opacity: attr.number({
      min: 0,
      max: 1,
      dflt: 0.5,
      description: 'Opacity of the active shape.',
    }),
  },
  {
    editType: 'plot',
    description:
      'The active shape: an `editable` shape clicked to select it (the `eraseshape` modebar button removes it).',
  },
);

/** A defaulted `layout.newshape`. */
export interface FullNewShape {
  visible: boolean | 'legendonly';
  showlegend: boolean;
  name?: string;
  legend?: string;
  legendgroup: string;
  legendrank?: number;
  line: { color: string; width: number; dash: string };
  fillcolor: string;
  fillrule: 'evenodd' | 'nonzero';
  opacity: number;
  layer: FullShape['layer'];
  drawdirection: 'ortho' | 'horizontal' | 'vertical' | 'diagonal';
  label: Omit<FullShape['label'], 'textposition' | 'yanchor'> &
    Partial<Pick<FullShape['label'], 'textposition' | 'yanchor'>>;
}

/**
 * Dependent `newshape` defaults (plotly.js `draw_newshape/defaults.js`): the line color contrasts
 * with `plot_bgcolor` (the defaulted one, so themes count; Plotly reads the input), the label
 * font inherits `layout.font` and its position depends on whether `dragmode` draws lines.
 * Idempotent.
 */
export function supplyNewshapeDefaults(layoutOut: FullLayout): void {
  const ns = layoutOut['newshape'];
  if (!isPlainObject(ns)) return;
  const line = isPlainObject(ns['line']) ? ns['line'] : (ns['line'] = {});
  line['color'] ??= contrastColor(layoutOut['plot_bgcolor'] ?? '#fff');
  const label = ns['label'];
  if (!isPlainObject(label)) return;
  label['font'] = inheritFont(label['font'] as Partial<FullFont>, layoutOut.font as FullFont);
  label['textposition'] ??= layoutOut.dragmode === 'drawline' ? 'middle' : 'middle center';
}
