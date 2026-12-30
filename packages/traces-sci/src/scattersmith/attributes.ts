/**
 * `scattersmith` attribute schema (CHART-11, ADR-002), following plotly.js
 * `traces/scattersmith/attributes.js`: the parts of each impedance, the subplot, and the scatter
 * attributes `scatterpolar` takes.
 */
import { attr } from '@mk7s/holochart-core';
import { planarScatterAttributes } from '../scatterpolar/attributes.ts';

/**
 * The attributes of `scattersmith` traces.
 *
 * @experimental
 * @example
 * ```ts
 * Object.keys(scattersmithAttributes.children); // ['real', 'imag', 'subplot', …]
 * ```
 */
export const scattersmithAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      real: attr.dataArray({
        editType: 'calc',
        role: 'data',
        description:
          'Real part of each impedance, normalized: divided by the characteristic impedance of the line, often 50 Ω. `imag` is the imaginary part.',
      }),
      imag: attr.dataArray({
        editType: 'calc',
        role: 'data',
        description:
          'Imaginary part of each impedance, normalized like `real`: above 0 for inductive loads, below for capacitive ones.',
      }),
      subplot: attr.subplotId({
        dflt: 'smith',
        editType: 'calc',
        description:
          "The Smith chart this trace is drawn on: `'smith'` (`layout.smith`), `'smith2'` (`layout.smith2`), ….",
      }),
      ...planarScatterAttributes,
      cliponaxis: attr.boolean({
        dflt: false,
        editType: 'plot',
        description:
          'Accepted for Plotly compatibility: markers and text at the edge are drawn whole, also with `true`. Points outside the circle (`real` below 0) are hidden; lines and fills are clipped to it.',
      }),
      fill: attr.enumerated({
        values: ['none', 'toself', 'tonext'],
        dflt: 'none',
        editType: 'plot',
        description:
          '`toself` closes the line (each run between gaps) into a filled shape; `tonext` fills between this trace and the previous scattersmith trace on the subplot (one should enclose the other), and acts like `toself` for the first trace.',
      }),
      hoverinfo: attr.flaglist({
        flags: ['real', 'imag', 'text', 'name'],
        extras: ['all', 'none', 'skip'],
        arrayOk: true,
        editType: 'none',
        description:
          "Which fields hover labels show (the two parts, the text and the trace name); `'skip'` also turns hover events off for this trace. Default `'all'`.",
      }),
    },
    {
      editType: 'calc',
      description:
        'Markers, lines, text and filled areas for normalized impedances `real + i·imag`, on a Smith chart (`layout.smith`).',
      examples: [{ type: 'scattersmith', real: [0.5, 1, 2], imag: [0.5, 1, -1], mode: 'markers' }],
    },
  ))();
