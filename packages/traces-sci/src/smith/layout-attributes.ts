/**
 * `layout.smith`, `smith2`, … (CHART-11): the Smith chart container, following plotly.js
 * `plots/smith/layout_attributes.js`. The axis attributes reuse the cartesian declarations, as the
 * polar ones do.
 */
import { attr, xaxisSchema, type Children } from '@mk7s/holochart-core';
import { LINE_GRID, polarDomain } from '../polar/layout-attributes.ts';
import { pick, withEdit, withExample } from '../shared/axis-attributes.ts';

const TICKS = [
  'ticklen',
  'tickcolor',
  'showticklabels',
  'labelalias',
  'showtickprefix',
  'tickprefix',
  'showticksuffix',
  'ticksuffix',
  'tickfont',
  'tickformat',
  'layer',
];

/** What both axes have, around their `own` attributes. */
function axis(own: Children): Children {
  const { tickfont, ...ticks } = pick(TICKS, 'plot');
  return {
    visible: attr.boolean({
      dflt: true,
      editType: 'plot',
      description: 'Draw the axis (line, ticks, labels and grid).',
    }),
    showline: attr.boolean({ dflt: true, editType: 'plot', description: 'Draw the axis line.' }),
    showgrid: attr.boolean({ dflt: true, editType: 'plot', description: 'Draw the grid lines.' }),
    ...pick(LINE_GRID, 'plot'),
    ...ticks,
    tickfont: withExample(tickfont!, { size: 11, color: '#666' }),
    tickwidth: attr.number({
      min: 0,
      dflt: 2,
      editType: 'plot',
      description: 'Tick width in px.',
    }),
    ...own,
    hoverformat: withEdit(xaxisSchema.children.hoverformat, 'none'),
  };
}

const examples = [{ tickvals: [0.5, 1, 2], gridcolor: '#ddd' }];

/**
 * The `smith` subplot container family (`smith`, `smith2`, …).
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(smithAttributes.children); // ['domain', 'bgcolor', 'realaxis', 'imaginaryaxis', …]
 * ```
 */
export const smithAttributes = /* @__PURE__ */ (() =>
  attr.subplotObject(
    'smith',
    {
      domain: polarDomain,
      bgcolor: attr.color({
        dflt: '#fff',
        editType: 'plot',
        description: 'Background color of the circle.',
      }),
      realaxis: attr.object(
        axis({
          tickvals: attr.dataArray({
            editType: 'plot',
            description:
              'The labeled values, each with a grid circle. Defaults to `[0.2, 0.5, 1, 2, 5]`; values below 0 are left out.',
          }),
          side: attr.enumerated({
            values: ['top', 'bottom'],
            dflt: 'top',
            editType: 'plot',
            description: 'On which side of the axis line the labels are.',
          }),
          ticks: attr.enumerated({
            values: ['top', 'bottom', ''],
            dflt: '',
            editType: 'plot',
            description: 'On which side of the axis line ticks are drawn; `""` draws none.',
          }),
          tickangle: attr.angle({
            dflt: 90,
            editType: 'plot',
            description: 'Angle of the labels in degrees, clockwise from horizontal.',
          }),
        }),
        {
          editType: 'plot',
          description:
            'The axis of the real part (resistance), across the middle. Its grid lines are circles through the right end.',
          examples,
        },
      ),
      imaginaryaxis: attr.object(
        axis({
          tickvals: attr.dataArray({
            editType: 'plot',
            description:
              'The labeled values, each with a grid arc. Defaults to the values of the real axis, their negatives and 0.',
          }),
          ticks: attr.enumerated({
            values: ['outside', 'inside', ''],
            dflt: '',
            editType: 'plot',
            description: 'Whether ticks are drawn outside or inside the circle; `""` draws none.',
          }),
        }),
        {
          editType: 'plot',
          description:
            'The axis of the imaginary part (reactance), around the circle. Its grid lines are arcs to the right end.',
          examples,
        },
      ),
      uirevision: attr.any({
        editType: 'none',
        description: 'Persistence of user-driven changes. Defaults to `layout.uirevision`.',
      }),
    },
    {
      editType: 'calc',
      description:
        "A Smith chart: impedances, normalized so that 1 is a perfect match, drawn at their reflection coefficient. `smith2`, `smith3`, … declare more, referenced from scattersmith traces' `subplot` (`'smith2'`).",
      role: 'layout',
      examples: [{ realaxis: { tickvals: [0.2, 0.5, 1, 2, 5] }, bgcolor: '#fafafa' }],
    },
  ))();

/** What Smith trace modules spread into their `layoutSchema`. */
export const smithLayoutSchema = /* @__PURE__ */ (() => ({ smith: smithAttributes }))();
