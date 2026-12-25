/**
 * `layout.ternary`, `ternary2`, … (CHART-3): the ternary subplot container, following plotly.js
 * `plots/ternary/layout_attributes.js`. The axis attributes reuse the cartesian declarations, as
 * the polar ones do.
 */
import { attr, xaxisSchema, type ItemsNode, type SchemaNode } from '@mk7s/holochart-core';
import { LINE_GRID, pick, polarDomain, TICKS, withEdit } from '../polar/layout-attributes.ts';

const uirevision = attr.any({
  editType: 'none',
  description: 'Persistence of zooming and panning. Defaults to the `uirevision` of its parent.',
});

/** `node` with an example value, for its generated type. */
const withExample = <N extends SchemaNode>(node: N, example: unknown): N => ({
  ...node,
  examples: [example],
});

/** Plotly's tick attributes of a ternary axis. */
function ticks() {
  const picked = pick(
    TICKS.filter((k) => k !== 'nticks' && k !== 'minorloglabels'),
    'plot',
  );
  const stops = picked.tickformatstops as ItemsNode;
  return {
    ...picked,
    tickfont: withExample(picked.tickfont!, { size: 11, color: '#666' }),
    tickformatstops: {
      ...stops,
      item: withExample(stops.item, { dtickrange: [null, 0.1], value: '.1%' }),
    },
  };
}

function axis(corner: string, description: string) {
  return attr.object(
    {
      title: attr.object(
        {
          text: attr.string({
            editType: 'plot',
            description: `Title at the ${corner} corner. Defaults to \`Component A\`, \`B\` or \`C\`.`,
          }),
          font: withExample(withEdit(xaxisSchema.children.title.children.font, 'plot'), {
            size: 14,
          }),
        },
        {
          editType: 'plot',
          description: 'Axis title, drawn at the corner where the axis is 100%.',
          examples: [{ text: 'Clay' }],
        },
      ),
      min: attr.number({
        min: 0,
        dflt: 0,
        editType: 'plot',
        description:
          'The smallest value shown. The largest is `sum` minus the `min` of the other two axes. If the three add up to `sum` or more, all are set to 0.',
      }),
      showline: attr.boolean({ dflt: true, editType: 'plot', description: 'Draw the axis line.' }),
      showgrid: attr.boolean({ dflt: true, editType: 'plot', description: 'Draw the grid lines.' }),
      ...pick(LINE_GRID, 'plot'),
      ...ticks(),
      nticks: attr.integer({
        min: 1,
        dflt: 6,
        editType: 'plot',
        description: 'Maximum number of ticks for `tickmode: auto`.',
      }),
      hoverformat: withEdit(xaxisSchema.children.hoverformat, 'none'),
      uirevision,
    },
    {
      editType: 'plot',
      description,
      examples: [{ title: { text: 'Clay' }, min: 0.2, ticksuffix: '%' }],
    },
  );
}

/**
 * The `ternary` subplot container family (`ternary`, `ternary2`, …).
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(ternaryAttributes.children); // ['domain', 'bgcolor', 'sum', 'aaxis', …]
 * ```
 */
export const ternaryAttributes = /* @__PURE__ */ (() =>
  attr.subplotObject(
    'ternary',
    {
      domain: polarDomain,
      bgcolor: attr.color({
        dflt: '#fff',
        editType: 'plot',
        description: 'Background color of the triangle.',
      }),
      sum: attr.number({
        min: 0,
        dflt: 1,
        editType: 'calc',
        description:
          'What the three components of a point add up to: `1` for fractions, `100` for percentages. Points are scaled to it.',
      }),
      aaxis: axis('top', 'The axis of component `a`, along the left side: 100% is the top corner.'),
      baxis: axis(
        'bottom left',
        'The axis of component `b`, along the bottom: 100% is the bottom left corner.',
      ),
      caxis: axis(
        'bottom right',
        'The axis of component `c`, along the right side: 100% is the bottom right corner.',
      ),
      uirevision,
    },
    {
      editType: 'calc',
      description:
        "A ternary subplot: a triangle for three components with a constant sum. `ternary2`, `ternary3`, … declare more, referenced from ternary traces' `subplot` (`'ternary2'`).",
      role: 'layout',
      examples: [{ sum: 100, aaxis: { title: { text: 'Clay' } } }],
    },
  ))();

/** What ternary trace modules spread into their `layoutSchema`. */
export const ternaryLayoutSchema = /* @__PURE__ */ (() => ({ ternary: ternaryAttributes }))();
