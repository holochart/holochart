/**
 * `scatterternary` attribute schema (CHART-3, ADR-002), following plotly.js
 * `traces/scatterternary/attributes.js`: `a`, `b`, `c` and their `sum`, the subplot, and the scatter
 * attributes `scatterpolar` takes.
 */
import { attr } from '@mk7s/holochart-core';
import { planarScatterAttributes } from '../scatterpolar/attributes.ts';

const component = (name: string, corner: string) =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `Amount of component \`${name}\` (100% at the ${corner} corner) in each point. One of \`a\`, \`b\` and \`c\` may be left out: it is then what the other two leave of \`sum\`. The three are scaled to \`ternary.sum\`.`,
  });

/**
 * The attributes of `scatterternary` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(scatterternaryAttributes.children); // ['a', 'b', 'c', 'sum', 'subplot', …]
 * ```
 */
export const scatterternaryAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      a: component('a', 'top'),
      b: component('b', 'bottom left'),
      c: component('c', 'bottom right'),
      sum: attr.number({
        min: 0,
        dflt: 0,
        editType: 'calc',
        description:
          'What `a`, `b` and `c` add up to, when one of them is left out. 0 takes `ternary.sum`.',
      }),
      subplot: attr.subplotId({
        dflt: 'ternary',
        editType: 'calc',
        description:
          "The ternary subplot this trace is drawn on: `'ternary'` (`layout.ternary`), `'ternary2'` (`layout.ternary2`), ….",
      }),
      ...planarScatterAttributes,
      cliponaxis: attr.boolean({
        dflt: false,
        editType: 'plot',
        description:
          'Accepted for Plotly compatibility: markers and text at the edge are drawn whole, also with `true`. Points outside the triangle are hidden; lines and fills are clipped to it.',
      }),
      fill: attr.enumerated({
        values: ['none', 'toself', 'tonext'],
        dflt: 'none',
        editType: 'plot',
        description:
          '`toself` closes the line (each run between gaps) into a filled shape; `tonext` fills between this trace and the previous scatterternary trace on the subplot (one should enclose the other), and acts like `toself` for the first trace.',
      }),
      hoverinfo: attr.flaglist({
        flags: ['a', 'b', 'c', 'text', 'name'],
        extras: ['all', 'none', 'skip'],
        arrayOk: true,
        editType: 'none',
        description:
          "Which fields hover labels show (the text, the three components and the trace name); `'skip'` also turns hover events off for this trace. Default `'all'`.",
      }),
    },
    {
      editType: 'calc',
      description:
        'Markers, lines, text and filled areas for three components `a`, `b`, `c` with a constant sum, on a ternary subplot (`layout.ternary`).',
      examples: [{ type: 'scatterternary', a: [0.2, 0.5], b: [0.3, 0.1], mode: 'markers' }],
    },
  ))();
