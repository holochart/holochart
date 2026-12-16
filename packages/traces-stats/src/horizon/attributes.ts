/**
 * `horizon` attribute schema (backlog V3-C2): many series as thin rows, each folded into colored
 * bands so a row a few pixels tall still reads. Not a plotly.js type.
 */
import { attr } from '@mk7s/holochart-core';

/**
 * The horizon schema. Common trace attributes (`name`, `opacity`, `hovertemplate`, …) come from core.
 * @experimental
 */
// A pure IIFE, so bundles without this trace drop the whole schema (E21.6).
export const horizonAttributes = /* @__PURE__ */ (() =>
  attr.object({
    z: attr.dataArray({
      editType: 'calc',
      description: 'The series, one row each: `z[row][column]`.',
    }),
    x: attr.dataArray({
      editType: 'calc',
      description: 'Position of each column along x (shared by every row). Default: 0, 1, 2, …',
    }),
    y: attr.dataArray({
      editType: 'calc',
      description: 'Label of each row (usually a category). Default: 0, 1, 2, …',
    }),
    bands: attr.integer({
      min: 1,
      max: 6,
      dflt: 3,
      editType: 'calc',
      description:
        'Bands each row is folded into: values past one band wrap to the bottom of the row in a darker color.',
    }),
    origin: attr.number({
      dflt: 0,
      editType: 'calc',
      description: 'The value rows are folded around: above it is positive, below negative.',
    }),
    bandsize: attr.number({
      min: 0,
      editType: 'calc',
      description:
        'Value range of one band. Default: the largest distance from `origin` in any row, divided by `bands`, so every row shares one scale.',
    }),
    mode: attr.enumerated({
      values: ['mirror', 'offset'],
      dflt: 'mirror',
      editType: 'calc',
      description:
        '`mirror`: negative values grow up from the bottom of the row, like positive ones; `offset`: they hang down from the top.',
    }),
    rowgap: attr.number({
      min: 0,
      max: 0.45,
      dflt: 0.06,
      editType: 'calc',
      description: 'Space left above and below each row, as a fraction of the row spacing.',
    }),
    positive: attr.object(
      {
        color: attr.color({
          dflt: '#2166ac',
          editType: 'style',
          description: 'Color of the top positive band; lower bands are lighter.',
        }),
      },
      { description: 'Style of the bands above `origin`.' },
    ),
    negative: attr.object(
      {
        color: attr.color({
          dflt: '#b2182b',
          editType: 'style',
          description: 'Color of the top negative band; lower bands are lighter.',
        }),
      },
      { description: 'Style of the bands below `origin`.' },
    ),
  }))();
