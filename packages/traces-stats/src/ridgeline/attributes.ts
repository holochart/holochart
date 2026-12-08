/**
 * `ridgeline` attribute schema (backlog V3-C2): one kernel density curve per row, rows stacked
 * along y and overlapping like a joyplot. Not a plotly.js type.
 */
import { attr } from '@mk7s/holochart-core';

/**
 * The ridgeline schema. Common trace attributes (`name`, `opacity`, `hovertemplate`, …) come from core.
 * @experimental
 */
// A pure IIFE, so bundles without this trace drop the whole schema (E21.6).
export const ridgelineAttributes = /* @__PURE__ */ (() =>
  attr.object({
    x: attr.dataArray({
      editType: 'calc',
      description: 'The samples, along the x axis. Each row draws the density of its own samples.',
    }),
    y: attr.dataArray({
      editType: 'calc',
      description:
        'The row of each sample (usually a category). Without `y` every sample is in one row at y = 0.',
    }),
    bandwidth: attr.number({
      min: 0,
      editType: 'calc',
      description:
        "Bandwidth of the Gaussian kernel, in x units, for every row. Default: Silverman's rule per row, `1.059 · min(sd, IQR / 1.349) · n^(−1/5)` (at least 1% of the row's range).",
    }),
    spanmode: attr.enumerated({
      values: ['soft', 'hard'],
      dflt: 'soft',
      editType: 'calc',
      description:
        '`soft`: each curve runs two bandwidths past its extreme samples, down to almost zero; `hard`: it stops at them.',
    }),
    overlap: attr.number({
      min: 0,
      dflt: 1.5,
      editType: 'calc',
      description:
        'Height of the tallest peak, in rows: 1 reaches the next row, 1.5 overlaps it by half a row.',
    }),
    normalize: attr.enumerated({
      values: ['all', 'row'],
      dflt: 'all',
      editType: 'calc',
      description:
        "`all`: one scale for every row, so heights compare across rows; `row`: every row's peak is `overlap` rows high.",
    }),
    fillcolor: attr.color({
      editType: 'style',
      description: "Fill of every row without `colorscale`. Default: the trace's color.",
    }),
    colorscale: attr.colorscale({
      editType: 'style',
      description: 'When set, rows are filled along this colorscale, by `colorby`.',
    }),
    colorby: attr.enumerated({
      values: ['row', 'median'],
      dflt: 'row',
      editType: 'style',
      description:
        '`row`: the bottom row gets the start of the colorscale and the top row its end; `median`: rows are colored by their median sample.',
    }),
    line: attr.object(
      {
        color: attr.color({
          dflt: 'rgba(255, 255, 255, 0.9)',
          editType: 'style',
          description: 'Outline of each curve.',
        }),
        width: attr.number({
          min: 0,
          dflt: 1.5,
          editType: 'style',
          description: 'Outline width, px.',
        }),
      },
      { description: 'The outline drawn along the top of each curve.' },
    ),
  }))();
