/**
 * `scatterpolar` attribute schema (plan E11.4, ADR-002), following plotly.js
 * `traces/scatterpolar/attributes.js`: `r` / `theta` (or `r0` + `dr`, `theta0` + `dtheta`), the
 * subplot, and scatter's modes, markers, lines (`linear` or `spline`), text and fills (`toself`,
 * `tonext`). Marker, text and selection attributes are scatter's own declarations.
 *
 * Not declared (deferred): `line.backoff`, `marker.gradient`, `fillpattern`.
 */
import { attr } from '@mk7s/holochart-core';
import { scatterAttributes } from '@mk7s/holochart-traces-basic';
import { polarCoordinateAttributes, polarHoverinfo } from '../polar/trace-attributes.ts';

const S = scatterAttributes.children;

/** Scatter's marker without what only x and y axes draw. */
const planarMarker = /* @__PURE__ */ (() => {
  const { angleref: _angleref, standoff: _standoff, ...children } = S.marker.children;
  return attr.object(children, {
    editType: S.marker.editType!,
    description: S.marker.description!,
    examples: [{ size: 10, symbol: 'diamond', color: '#5e74d5' }],
  });
})();

/** Scatter's attributes on a polar or ternary subplot. */
export const planarScatterAttributes = /* @__PURE__ */ (() => ({
  mode: S.mode,
  text: S.text,
  texttemplate: S.texttemplate,
  textposition: S.textposition,
  textfont: S.textfont,
  line: attr.object(
    {
      color: S.line.children.color,
      width: S.line.children.width,
      dash: S.line.children.dash,
      shape: attr.enumerated({
        values: ['linear', 'spline'],
        dflt: 'linear',
        editType: 'plot',
        description:
          "Interpolation between points: straight segments, or `'spline'` (centripetal Catmull-Rom, see `smoothing`), drawn in screen space as Plotly does.",
      }),
      smoothing: S.line.children.smoothing,
    },
    {
      editType: 'plot',
      description: 'Line style (`mode` `lines`). `shape` and `smoothing` also shape fills.',
    },
  ),
  connectgaps: S.connectgaps,
  marker: planarMarker,
  fillcolor: S.fillcolor,
  hoveron: S.hoveron,
  selected: S.selected,
  unselected: S.unselected,
}))();

/** @experimental */
export const scatterpolarAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      ...polarCoordinateAttributes,
      ...planarScatterAttributes,
      cliponaxis: attr.boolean({
        dflt: false,
        editType: 'plot',
        description:
          'Clip markers and text to the subplot outline. Lines and fills are always clipped; unclipped markers outside the radial range or sector are hidden, as in Plotly.',
      }),
      fill: attr.enumerated({
        values: ['none', 'toself', 'tonext'],
        dflt: 'none',
        editType: 'plot',
        description:
          '`toself` closes the line (each run between gaps) into a filled shape (radar charts); `tonext` fills the ring between this trace and the previous scatterpolar trace on the subplot (one should enclose the other), and acts like `toself` for the first trace.',
      }),
      hoverinfo: polarHoverinfo,
    },
    {
      editType: 'calc',
      description:
        'Markers, lines, text and filled areas (radar charts) at polar coordinates `r`, `theta` on a polar subplot (`layout.polar`).',
    },
  ))();
