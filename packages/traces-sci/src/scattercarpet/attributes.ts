/**
 * `scattercarpet` attribute schema (CHART-11, ADR-002), following plotly.js
 * `traces/scattercarpet/attributes.js`: `a` and `b`, the carpet they are on, and the scatter
 * attributes `scatterpolar` takes.
 */
import { attr } from '@mk7s/holochart-core';
import { planarScatterAttributes } from '../scatterpolar/attributes.ts';

const coordinate = (letter: 'a' | 'b') =>
  attr.dataArray({
    editType: 'calc',
    role: 'data',
    description: `Value of each point on the \`${letter}axis\` of its carpet: a number, or a date or category name if the carpet holds those. Points outside the carpet are hidden.`,
  });

/**
 * The attributes of `scattercarpet` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(scattercarpetAttributes.children); // ['carpet', 'a', 'b', 'mode', …]
 * ```
 */
export const scattercarpetAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      carpet: attr.string({
        editType: 'calc',
        description:
          "The `carpet` id of the carpet this trace is drawn on. Without a match, it is the figure's first carpet. The trace takes the x and y axis of its carpet.",
      }),
      a: coordinate('a'),
      b: coordinate('b'),
      ...planarScatterAttributes,
      // Containers of their own, for types of their own.
      line: {
        ...planarScatterAttributes.line,
        examples: [{ color: '#5e74d5', width: 3, shape: 'spline' }],
      },
      marker: { ...planarScatterAttributes.marker },
      fill: attr.enumerated({
        values: ['none', 'toself', 'tonext'],
        dflt: 'none',
        editType: 'plot',
        description:
          '`toself` closes the line (each run between gaps) into a filled shape; `tonext` fills between this trace and the previous scattercarpet trace on the subplot (one should enclose the other), and acts like `toself` for the first trace.',
      }),
      hoverinfo: attr.flaglist({
        flags: ['a', 'b', 'text', 'name'],
        extras: ['all', 'none', 'skip'],
        arrayOk: true,
        editType: 'none',
        description:
          "Which fields hover labels show besides `y`: `a`, `b`, the text and the trace name; `'skip'` also turns hover events off for this trace. Default `'all'`.",
      }),
      zorder: attr.integer({
        dflt: 0,
        editType: 'plot',
        description:
          'Drawing order among the traces of the subplot: higher is on top. At equal `zorder`, these traces are above carpets and below scatter traces.',
      }),
    },
    {
      editType: 'calc',
      description:
        'Markers, lines, text and filled areas at values `a` and `b` of a carpet (a `carpet` trace of the figure).',
      examples: [{ type: 'scattercarpet', a: [4, 4.5, 5], b: [1, 2.5, 3], mode: 'lines' }],
    },
  ))();
