/**
 * `beeswarm` attribute schema (backlog V3-C2, V2-E19): one marker per sample along x, pushed
 * sideways (along y) just enough that no two markers overlap. Not a plotly.js type.
 */
import { attr } from '@mk7s/holochart-core';

/**
 * The beeswarm schema. Common trace attributes (`name`, `opacity`, `hovertemplate`, …) come from core.
 * @experimental
 */
// A pure IIFE, so bundles without this trace drop the whole schema (E21.6).
export const beeswarmAttributes = /* @__PURE__ */ (() =>
  attr.object({
    x: attr.dataArray({ editType: 'calc', description: 'The samples, along the x axis.' }),
    y: attr.dataArray({
      editType: 'calc',
      description:
        'The row of each sample (usually a category): each row is a swarm of its own. Without `y` every sample is in one row at y = 0.',
    }),
    text: attr.dataArray({ editType: 'calc', description: 'Hover text of each sample.' }),
    side: attr.enumerated({
      values: ['both', 'positive', 'negative'],
      dflt: 'both',
      editType: 'plot',
      description:
        '`both`: markers spread above and below the row; `positive`: only above; `negative`: only below.',
    }),
    gap: attr.number({
      min: 0,
      dflt: 1,
      editType: 'plot',
      description: 'Space between neighboring markers, px.',
    }),
    marker: attr.object(
      {
        size: attr.number({
          min: 0,
          dflt: 6,
          editType: 'plot',
          description: 'Marker diameter, px.',
        }),
        color: attr.color({
          editType: 'style',
          description: "Marker fill without `colorscale`. Default: the trace's color.",
        }),
        colorscale: attr.colorscale({
          editType: 'style',
          description: 'When set, markers are colored by their x value along this colorscale.',
        }),
        opacity: attr.number({
          min: 0,
          max: 1,
          dflt: 1,
          editType: 'style',
          description: 'Marker opacity.',
        }),
        line: attr.object(
          {
            color: attr.color({
              dflt: 'rgba(0, 0, 0, 0)',
              editType: 'style',
              description: 'Outline color.',
            }),
            width: attr.number({
              min: 0,
              dflt: 0,
              editType: 'style',
              description: 'Outline width, px.',
            }),
          },
          { description: 'Outline of each marker.' },
        ),
      },
      { description: 'Size, color and outline of the markers.' },
    ),
  }))();
