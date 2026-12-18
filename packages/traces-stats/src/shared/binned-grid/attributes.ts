import { attr } from '@mk7s/holochart-core';

/** `xbins` / `ybins` (Plotly `makeBinAttrs`). */
function binAttributes(letter: 'x' | 'y') {
  return attr.object(
    {
      start: attr.any({
        editType: 'calc',
        description: `First ${letter} bin edge. Default: the smallest sample, shifted down to a nice round value (integers get edges at half-integers). Dates as date strings; categories by their serial number (default -0.5).`,
      }),
      end: attr.any({
        editType: 'calc',
        description: `Where ${letter} bins stop: edges step by \`size\` from \`start\` until they reach or pass \`end\`. Default: the largest sample.`,
      }),
      size: attr.any({
        editType: 'calc',
        description: `Width of the ${letter} bins: a number, milliseconds or \`'M<n>'\` (months) on date axes, a number of categories on category axes. Default: a nice round size from \`nbins${letter}\` or the samples.`,
      }),
    },
    { editType: 'calc', description: `${letter.toUpperCase()} binning.` },
  );
}

/** Samples, aggregation and binning: shared by `histogram2d` and `histogram2dcontour`. */
export function histogram2dSampleAttributes() {
  return {
    x: attr.dataArray({
      editType: 'calc',
      role: 'data',
      description:
        'Sample x coordinates (numbers, dates or categories), binned along x. Required, with `y`.',
    }),
    y: attr.dataArray({
      editType: 'calc',
      role: 'data',
      description:
        'Sample y coordinates (numbers, dates or categories), binned along y. Required, with `x`.',
    }),
    z: attr.dataArray({
      editType: 'calc',
      description: 'Values aggregated by `histfunc` (one per sample); counts are used without.',
    }),
    marker: attr.object(
      {
        color: attr.dataArray({
          editType: 'calc',
          description: 'Aggregation values, used when `z` is not given.',
        }),
      },
      { editType: 'calc', description: 'Aggregation data (Plotly compatibility).' },
    ),
    histfunc: attr.enumerated({
      values: ['count', 'sum', 'avg', 'min', 'max'],
      dflt: 'count',
      editType: 'calc',
      description:
        'What each bin shows: the number of samples (`count`), or the `sum`, average (`avg`), `min` or `max` of their `z` values.',
    }),
    histnorm: attr.enumerated({
      values: ['', 'percent', 'probability', 'density', 'probability density'],
      dflt: '',
      editType: 'calc',
      description:
        'Normalization: none, the percentage or fraction of the total (`percent`, `probability`), per unit area (`density`: value / bin area), or both (`probability density`, integrating to 1).',
    }),
    nbinsx: attr.integer({
      min: 0,
      dflt: 0,
      editType: 'calc',
      description:
        'Maximum number of x bins when `xbins.size` is not given (a nice round size is picked). 0: automatic.',
    }),
    xbins: binAttributes('x'),
    nbinsy: attr.integer({
      min: 0,
      dflt: 0,
      editType: 'calc',
      description:
        'Maximum number of y bins when `ybins.size` is not given (a nice round size is picked). 0: automatic.',
    }),
    ybins: binAttributes('y'),
    autobinx: attr.boolean({
      editType: 'calc',
      description: 'Obsolete (Plotly compatibility): bins are automatic unless `xbins` sets them.',
    }),
    autobiny: attr.boolean({
      editType: 'calc',
      description: 'Obsolete (Plotly compatibility): bins are automatic unless `ybins` sets them.',
    }),
    bingroup: attr.string({
      dflt: '',
      editType: 'calc',
      description:
        'Default of `xbingroup` and `ybingroup` (suffixed per direction): traces with the same `bingroup` get matching x bins and matching y bins.',
    }),
    xbingroup: attr.string({
      dflt: '',
      editType: 'calc',
      description:
        'Traces (histogram2d, histogram2dcontour, and histograms with the same `bingroup`) on axes of the same type with the same group share their x bins.',
    }),
    ybingroup: attr.string({
      dflt: '',
      editType: 'calc',
      description: 'Like `xbingroup`, for y bins.',
    }),
    xhoverformat: attr.string({
      dflt: '',
      editType: 'none',
      description:
        'd3 number or date format of x values in hover labels. Default: the axis format.',
    }),
    yhoverformat: attr.string({
      dflt: '',
      editType: 'none',
      description:
        'd3 number or date format of y values in hover labels. Default: the axis format.',
    }),
    zhoverformat: attr.string({
      dflt: '',
      editType: 'none',
      description: 'd3 number format of z values in hover labels (and `%{z}` in templates).',
    }),
  } as const;
}
