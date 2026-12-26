/**
 * `histogram2d` attribute schema (plan E10.2, ADR-002), following plotly.js'
 * `histogram2d/attributes.js`: the samples (`x`, `y`, and `z` or `marker.color` for `histfunc`),
 * the binning (`nbinsx` / `xbins`, `bingroup`, …), the heatmap styling (`xgap`, `ygap`,
 * `zsmooth`, cell labels) and the `z` colorscale.
 *
 * The sample and binning attributes are shared with `histogram2dcontour`
 * ({@link histogram2dSampleAttributes}).
 */
import { attr } from '@mk7s/holochart-core';
import { histogram2dSampleAttributes } from '../shared/binned-grid/attributes.ts';
import { cellTextFont } from '../shared/grid/attributes.ts';
import { zColorscaleAttributes } from '../shared/grid/colorscale.ts';

/**
 * The histogram2d schema. Common trace attributes (`name`, `opacity`, `xaxis`, …) come from core.
 * @experimental
 */
// A pure IIFE, so bundles without this trace drop the whole schema (E21.6).
export const histogram2dAttributes = /* @__PURE__ */ (() =>
  attr.object(
    {
      ...histogram2dSampleAttributes(),
      xgap: attr.number({
        min: 0,
        dflt: 0,
        editType: 'style',
        description: 'Horizontal gap between cells, in px (only without `zsmooth`).',
      }),
      ygap: attr.number({
        min: 0,
        dflt: 0,
        editType: 'style',
        description: 'Vertical gap between cells, in px (only without `zsmooth`).',
      }),
      zsmooth: attr.enumerated({
        values: ['fast', 'best', false],
        dflt: false,
        editType: 'style',
        description:
          "Cell smoothing: none (`false`, flat cells), `'fast'` (bilinear between cell centers, by cell index) or `'best'` (bilinear between cell centers in data space, exact for uneven bins). Drawn on the GPU either way.",
      }),
      texttemplate: attr.string({
        dflt: '',
        editType: 'plot',
        description:
          'Label drawn in every cell: `%{z}` (the bin value), `%{x}`, `%{y}` (bin centers), with optional d3 formats (`%{z:.1f}`). Empty: no labels.',
      }),
      texttemplatefallback: attr.any({
        dflt: '-',
        editType: 'plot',
        description:
          'Shown in place of a `texttemplate` variable that has no value. `false` shows the variable as written (`%{…}`).',
      }),
      textfont: cellTextFont,
      zorder: attr.integer({
        dflt: 0,
        editType: 'plot',
        description:
          'Stacking order among the traces of a subplot: higher is drawn on top. At equal `zorder`, heatmap-like traces draw below bars and scatter traces (Plotly’s layer order).',
      }),
      ...zColorscaleAttributes('style'),
    },
    {
      description:
        '2D histogram: samples binned along x and y, counted (or aggregated) per cell and drawn as a heatmap.',
    },
  ))();
