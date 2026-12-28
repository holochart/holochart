/**
 * `carpet` attribute schema (CHART-11), following plotly.js `traces/carpet/attributes.js` and
 * `axis_attributes.js`: the points of the grid and its two curved axes. Attributes of Plotly's
 * axes that do nothing on a carpet (`range`, `autorange`, `nticks`, …) are left out, but `linecolor`, which its templates set.
 */
import { attr, traceFontSchema, xaxisSchema, type ItemsNode } from '@mk7s/holochart-core';
import { pick, withEdit, withExample } from '../shared/axis-attributes.ts';

const coordinate = (letter: 'x' | 'y', without: string) =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `${letter} of each point: a row per \`b\` value with a value per \`a\`, or a flat list with one entry per entry of \`a\` and \`b\`.${without}`,
  });

const parameter = (letter: 'a' | 'b', part: string) =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `\`${letter}\` of each ${part} of points, ascending or descending: numbers, dates or category names. With a flat \`x\` or \`y\`, the \`${letter}\` of each point.`,
  });

const start = (letter: 'a' | 'b') =>
  attr.number({
    dflt: 0,
    editType: 'calc',
    description: `First \`${letter}\` value when \`${letter}\` is not given.`,
  });

const step = (letter: 'a' | 'b') =>
  attr.number({
    dflt: 1,
    editType: 'calc',
    description: `Step between \`${letter}\` values when \`${letter}\` is not given.`,
  });

/** The first or last line of an axis. */
const boundary = (which: 'start' | 'end', where: string) => ({
  [`${which}line`]: attr.boolean({
    dflt: true,
    editType: 'plot',
    description: `Draw a line where the axis ${where}, over the grid lines.`,
  }),
  [`${which}linecolor`]: attr.color({
    editType: 'plot',
    description: `Color of the ${which} line. Default: the axis' \`color\`.`,
  }),
  [`${which}linewidth`]: attr.number({
    min: 0,
    editType: 'plot',
    description: `Width of the ${which} line, in px. Default: \`gridwidth\`.`,
  }),
});

function axis(letter: 'a' | 'b') {
  const cartesian = xaxisSchema.children;
  const ticks = pick(
    [
      'showtickprefix',
      'tickprefix',
      'showticksuffix',
      'ticksuffix',
      'labelalias',
      'showexponent',
      'exponentformat',
      'minexponent',
      'separatethousands',
      'tickangle',
      'tickformat',
    ],
    'calc',
  );
  const stops = withEdit(cartesian.tickformatstops as ItemsNode, 'calc');
  return attr.object(
    {
      type: attr.enumerated({
        values: ['-', 'linear', 'date', 'category'],
        dflt: '-',
        editType: 'calc',
        description: `Axis type. \`'-'\` detects it from \`${letter}\`.`,
      }),
      ...pick(['autotypenumbers'], 'calc'),
      color: attr.color({
        editType: 'plot',
        description:
          "Default color of everything on this axis: labels, title and lines. Grid lines take it at 30% opacity. Default: the trace's `color`, which leaves labels and title in `font.color`.",
      }),
      smoothing: attr.number({
        min: 0,
        max: 1.3,
        dflt: 1,
        editType: 'calc',
        description: `How much the lines along \`${letter}\` curve between the points: 0 for straight lines, 1 for a Catmull-Rom spline. Needs three \`${letter}\` values.`,
      }),
      title: attr.object(
        {
          text: attr.string({ dflt: '', editType: 'plot', description: 'Title of the axis.' }),
          font: withExample(withEdit(cartesian.title.children.font, 'plot'), { size: 14 }),
          offset: attr.number({
            dflt: 10,
            editType: 'plot',
            description: 'Space between the title and the tick labels, in px.',
          }),
        },
        {
          editType: 'plot',
          description: 'Axis title, drawn along the edge of the carpet.',
          examples: [{ text: 'Wing sweep' }],
        },
      ),
      cheatertype: attr.enumerated({
        values: ['index', 'value'],
        dflt: 'value',
        editType: 'calc',
        description: `Without \`x\`: space the grid by the \`${letter}\` values, or evenly.`,
      }),
      tickmode: attr.enumerated({
        values: ['linear', 'array'],
        dflt: 'array',
        editType: 'calc',
        description: `Where grid lines go: \`array\` follows the \`${letter}\` values (see \`arraytick0\`, \`arraydtick\`), \`linear\` steps by \`dtick\` from \`tick0\`.`,
      }),
      tick0: attr.number({
        min: 0,
        dflt: 0,
        editType: 'calc',
        description: 'A value with a grid line, for `tickmode: linear`.',
      }),
      dtick: attr.number({
        min: 0,
        dflt: 1,
        editType: 'calc',
        description: 'Step between grid lines, for `tickmode: linear`.',
      }),
      arraytick0: attr.integer({
        min: 0,
        dflt: 0,
        editType: 'calc',
        description: `Index of the first \`${letter}\` value with a grid line, for \`tickmode: array\`.`,
      }),
      arraydtick: attr.integer({
        min: 1,
        dflt: 1,
        editType: 'calc',
        description: `Draw every how many \`${letter}\` values a grid line, for \`tickmode: array\`.`,
      }),
      showticklabels: attr.enumerated({
        values: ['start', 'end', 'both', 'none'],
        dflt: 'start',
        editType: 'calc',
        description: 'At which ends of the grid lines their values are written.',
      }),
      ...ticks,
      tickformatstops: {
        ...stops,
        item: withExample(stops.item, { dtickrange: [null, 0.1], value: '.2f' }),
      },
      tickfont: withExample(withEdit(cartesian.tickfont, 'plot'), {
        size: 11,
        color: '#666',
      }),
      labelpadding: attr.integer({
        dflt: 10,
        editType: 'plot',
        description: 'Space between a grid line and its label, in px.',
      }),
      labelprefix: attr.string({
        editType: 'none',
        description: `What hover labels write before the \`${letter}\` value of traces on this carpet. Default: \`${letter} = \`.`,
      }),
      labelsuffix: attr.string({
        dflt: '',
        editType: 'none',
        description: `What hover labels write after the \`${letter}\` value of traces on this carpet.`,
      }),
      showgrid: attr.boolean({ dflt: true, editType: 'plot', description: 'Draw the grid lines.' }),
      gridcolor: attr.color({
        editType: 'plot',
        description: "Color of the grid lines. Default: the axis' `color` at 30% opacity.",
      }),
      gridwidth: attr.number({
        min: 0,
        dflt: 1,
        editType: 'plot',
        description: 'Width of the grid lines, in px.',
      }),
      griddash: withEdit(cartesian.griddash, 'plot'),
      minorgridcount: attr.integer({
        min: 0,
        dflt: 0,
        editType: 'calc',
        description: 'How many thinner lines to draw between two grid lines.',
      }),
      minorgridcolor: attr.color({
        editType: 'plot',
        description: 'Color of the minor grid lines. Default: `gridcolor` at 6% opacity.',
      }),
      minorgridwidth: attr.number({
        min: 0,
        editType: 'plot',
        description: 'Width of the minor grid lines, in px. Default: `gridwidth`.',
      }),
      minorgriddash: withEdit(cartesian.griddash, 'plot'),
      linecolor: attr.color({
        editType: 'none',
        description:
          "Accepted because Plotly's templates set it, but not drawn, as in Plotly: see `startlinecolor` and `endlinecolor`.",
      }),
      ...boundary('start', 'begins'),
      ...boundary('end', 'ends'),
    },
    {
      editType: 'calc',
      description: `The \`${letter}\` axis: grid lines at constant \`${letter}\`, with their labels and title.`,
      examples: [{ title: { text: 'Wing sweep' }, ticksuffix: '°', minorgridcount: 4 }],
    },
  );
}

/**
 * The attributes of `carpet` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(carpetAttributes.children); // ['carpet', 'a', 'a0', 'da', 'b', …]
 * ```
 */
export const carpetAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      carpet: attr.string({
        editType: 'calc',
        description:
          "A name for this carpet, which `scattercarpet` and `contourcarpet` traces give as their `carpet` to be drawn on it. They take the figure's first carpet when none has their name.",
      }),
      a: parameter('a', 'column'),
      a0: start('a'),
      da: step('a'),
      b: parameter('b', 'row'),
      b0: start('b'),
      db: step('b'),
      x: coordinate(
        'x',
        ' Left out, the grid is slanted by `cheaterslope` and the x axis, which then means nothing, is hidden (a cheater plot).',
      ),
      y: coordinate('y', ''),
      cheaterslope: attr.number({
        dflt: 1,
        editType: 'calc',
        description:
          'Without `x`: how far rows shift to the left from the first `b` to the last, in widths of the grid. Negative values shift them to the right.',
      }),
      color: attr.color({
        editType: 'plot',
        description:
          'Default color of the lines of both axes. Labels and titles take `font.color`.',
      }),
      font: withExample(
        traceFontSchema('Default font of the labels and titles.', 'plot', 'plot', false),
        { size: 12 },
      ),
      aaxis: axis('a'),
      baxis: axis('b'),
      zorder: attr.integer({
        dflt: 0,
        editType: 'plot',
        description:
          'Drawing order among the traces of the subplot: higher is on top. At equal `zorder`, carpets are above filled contours and below lines and markers.',
      }),
    },
    {
      editType: 'calc',
      description:
        'A grid over two parameters `a` and `b`, drawn where it lies in x and y: the axes of a carpet plot.',
      examples: [
        {
          type: 'carpet',
          a: [1, 2],
          b: [4, 6],
          y: [
            [1, 2],
            [3, 5],
          ],
        },
      ],
    },
  ))();
