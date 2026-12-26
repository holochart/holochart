/**
 * `scatter` attribute schema (plan E9.1–E9.3, E9.7, ADR-002): the single source of truth for the
 * trace's types, validation, defaults, edit types and docs. Names and semantics follow plotly.js
 * `traces/scatter/attributes.js`.
 *
 * Edit types decide how much work an update costs: anything that moves points or changes the
 * autorange padding is `calc`; what only re-reads the trace when drawing (line shape, text) is
 * `plot`; colors, widths and opacities are `style` (buffer or uniform updates only).
 *
 * `fillpattern` is the shared pattern fill (E8.10).
 *
 * Fills link across traces (`tonext*` to the previous trace, stacking), so what changes a trace's
 * drawn path (`line.shape`, `line.smoothing`, `connectgaps`) also declares `crossTraceCalc`: the
 * trace filled to this one redraws too.
 */
import { attr, type EditFlag, type PrimitiveValue } from '@mk7s/holochart-core';
import { isCustomSymbol, MARKER_SYMBOLS, SYMBOL_VARIANTS } from '@mk7s/holochart-render';
import { colorscaleAttributes } from '../shared/colorscale.ts';
import { patternAttributes } from '../shared/pattern.ts';
import { errorBarAttributes } from '../shared/error-bars/index.ts';
import { TEXT_POSITIONS } from './text-position.ts';

/**
 * Every accepted `marker.symbol` value, as in Plotly: names with variant suffixes
 * (`'diamond-open-dot'`), numeric codes (`102`) and numeric strings (`'102'`).
 * @internal
 */
export const SCATTER_SYMBOLS: readonly PrimitiveValue[] = MARKER_SYMBOLS.flatMap((def) =>
  SYMBOL_VARIANTS.flatMap((suffix, variant) => {
    const code = def.code + 100 * variant;
    return [def.name + suffix, code, String(code)];
  }),
);

/** `line.shape` values (plotly.js). @internal */
export const LINE_SHAPES = ['linear', 'spline', 'hv', 'vh', 'hvh', 'vhv'] as const;

/** `fill` values (plotly.js). @internal */
export const FILL_MODES = [
  'none',
  'tozeroy',
  'tozerox',
  'tonexty',
  'tonextx',
  'toself',
  'tonext',
] as const;

/** Edit type of what shapes the drawn path, which the next trace's `tonext*` fill follows too. */
const PATH_EDIT: readonly EditFlag[] = ['plot', 'crossTraceCalc'];

const coordinate = (letter: 'x' | 'y') =>
  ({
    data: attr.dataArray({
      editType: 'calc',
      role: 'data',
      description: `${letter} coordinates: numbers, dates or category names depending on the axis type.`,
    }),
    start: attr.any({
      dflt: 0,
      editType: 'calc',
      description: `Starting ${letter} coordinate when \`${letter}\` is not given: point \`i\` is at \`${letter}0 + i·d${letter}\`.`,
    }),
    step: attr.number({
      dflt: 1,
      editType: 'calc',
      description: `Step between implicit ${letter} coordinates (see \`${letter}0\`).`,
    }),
    period: attr.any({
      editType: 'calc',
      description: `Only on date or linear ${letter} axes: snap each ${letter} value to its period of this length (ms, or \`'M<n>'\` months on date axes), positioned per \`${letter}periodalignment\`.`,
    }),
    period0: attr.any({
      editType: 'calc',
      description: `A period boundary for \`${letter}period\`. Default: 2000-01-01 on date axes (a Sunday for weekly periods), 0 otherwise.`,
    }),
    periodalignment: attr.enumerated({
      values: ['start', 'middle', 'end'],
      dflt: 'middle',
      editType: 'calc',
      description: `Where points sit within their \`${letter}period\`.`,
    }),
  }) as const;

const X = coordinate('x');
const Y = coordinate('y');

/** Plotly's `textfont` for scatter: every field may be one value per point. */
const textfont = attr.object(
  {
    family: attr.string({
      noBlank: true,
      strict: true,
      arrayOk: true,
      editType: 'plot',
      description: 'CSS font family of the text labels, or one per point.',
    }),
    size: attr.number({
      min: 1,
      arrayOk: true,
      editType: 'plot',
      description: 'Font size in CSS px, or one per point.',
    }),
    color: attr.color({
      arrayOk: true,
      editType: 'style',
      description: 'Text color, or one per point.',
    }),
    weight: attr.integer({
      min: 1,
      max: 1000,
      extras: ['normal', 'bold'],
      editType: 'plot',
      description: 'Font weight: a CSS numeric weight, `normal` or `bold`.',
    }),
    style: attr.enumerated({
      values: ['normal', 'italic'],
      editType: 'plot',
      description: 'Font style.',
    }),
  },
  {
    editType: 'plot',
    description: 'Font of the text labels (`mode` `text`). Defaults to `layout.font`.',
  },
);

/** `selected` / `unselected` point styles (E6.3). */
const selectionStyle = (which: 'selected' | 'unselected') =>
  attr.object(
    {
      marker: attr.object(
        {
          opacity: attr.number({
            min: 0,
            max: 1,
            editType: 'style',
            description: `Marker opacity of ${which} points.${which === 'unselected' ? ' Default: 0.2 × the marker opacity when no selected/unselected opacity is set.' : ''}`,
          }),
          color: attr.color({
            editType: 'style',
            description: `Marker color of ${which} points.`,
          }),
          size: attr.number({
            min: 0,
            editType: 'style',
            description: `Marker size (px) of ${which} points.`,
          }),
        },
        {
          editType: 'style',
          description: `Marker style of ${which} points.`,
        },
      ),
      textfont: attr.object(
        {
          color: attr.color({
            editType: 'style',
            description: `Text color of ${which} points.`,
          }),
        },
        {
          editType: 'style',
          description: `Text style of ${which} points.`,
        },
      ),
    },
    {
      editType: 'style',
      description: `Style of ${which} points while a selection is active (box/lasso select, \`selectedpoints\`).`,
    },
  );

/**
 * The scatter schema. Common trace attributes (`name`, `opacity`, `xaxis`, …) come from core.
 * @experimental
 */
export const scatterAttributes = attr.object(
  {
    x: X.data,
    x0: X.start,
    dx: X.step,
    xperiod: X.period,
    xperiod0: X.period0,
    xperiodalignment: X.periodalignment,
    y: Y.data,
    y0: Y.start,
    dy: Y.step,
    yperiod: Y.period,
    yperiod0: Y.period0,
    yperiodalignment: Y.periodalignment,
    mode: attr.flaglist({
      flags: ['lines', 'markers', 'text'],
      extras: ['none'],
      editType: 'calc',
      description:
        "Drawing mode. Defaults to `'lines+markers'` below 20 points, else `'lines'` (Plotly rule).",
    }),
    text: attr.string({
      arrayOk: true,
      dflt: '',
      editType: 'plot',
      description: 'Text per point: the labels of `mode` `text`, and hover text.',
    }),
    texttemplate: attr.string({
      arrayOk: true,
      dflt: '',
      editType: 'plot',
      description:
        "Template for the text labels, e.g. `'%{y:.2f}'` or `'%{x|%b %d}'` (d3-format / d3-time-format after `:` / `|`). Keys: `x`, `y`, `text`, `customdata`, `marker.size`, `marker.color`, `meta`. Overrides `text`.",
    }),
    texttemplatefallback: attr.any({
      dflt: '-',
      editType: 'plot',
      description:
        'Shown in place of a `texttemplate` variable that has no value. `false` shows the variable as written (`%{…}`).',
    }),
    textposition: attr.enumerated({
      values: TEXT_POSITIONS,
      dflt: 'middle center',
      arrayOk: true,
      editType: 'plot',
      description: 'Where text labels sit relative to their point (and marker), or one per point.',
    }),
    textfont,
    line: attr.object(
      {
        color: attr.color({
          editType: 'style',
          description:
            'Line color. Defaults to the marker color (when a single color) or the colorway.',
        }),
        width: attr.number({
          min: 0,
          dflt: 2,
          editType: 'style',
          description: 'Line width in CSS px.',
        }),
        dash: attr.string({
          dflt: 'solid',
          editType: 'style',
          description:
            "Dash style: `'solid'`, `'dot'`, `'dash'`, `'longdash'`, `'dashdot'`, `'longdashdot'`, or a dash list such as `'5px,10px,2px'`.",
        }),
        backoff: attr.number({
          min: 0,
          extras: ['auto'],
          dflt: 'auto',
          arrayOk: true,
          editType: 'plot',
          description:
            "Distance in CSS px the line stops before the marker it leads to, or one per point: every marker for `shape: 'linear'`, the last one for steps, none for `'spline'`. `'auto'` ends it at the back of arrow symbols and adds `marker.standoff`. Only with markers whose `angle` is 0.",
        }),
        shape: attr.enumerated({
          values: LINE_SHAPES,
          dflt: 'linear',
          editType: PATH_EDIT,
          description:
            "Interpolation between points: straight, `'spline'` (centripetal Catmull-Rom, see `smoothing`), or steps (`'hv'`: horizontal then vertical, …).",
        }),
        smoothing: attr.number({
          min: 0,
          max: 1.3,
          dflt: 1,
          editType: PATH_EDIT,
          description: "Spline tension for `shape: 'spline'`: 0 is straight, 1.3 the smoothest.",
        }),
        simplify: attr.boolean({
          dflt: true,
          editType: 'plot',
          description:
            'Decimate dense monotonic lines to at most 4 vertices per pixel column (min/max, visually lossless). Recomputed when zooming changes the scale.',
        }),
      },
      {
        editType: 'plot',
        description: 'Line style (`mode` `lines`). `shape` and `smoothing` also shape fills.',
      },
    ),
    connectgaps: attr.boolean({
      dflt: false,
      editType: PATH_EDIT,
      description: 'Connect lines across missing (`null`, `NaN`) points instead of breaking them.',
    }),
    fill: attr.enumerated({
      values: FILL_MODES,
      dflt: 'none',
      editType: 'calc',
      description:
        "Area to fill with `fillcolor`. Default `'none'`, or `'tonexty'` (`'tonextx'` for `orientation: 'h'`) in a `stackgroup`. `'tozeroy'` / `'tozerox'` fill to y = 0 / x = 0; `'tonexty'` / `'tonextx'` fill to the previous trace on the subplot (in the same `stackgroup`), joining the end points with straight lines, and act like `'tozero…'` without one; `'toself'` closes the line (each segment when it has gaps) into a shape; `'tonext'` fills between this trace and the previous one when one encloses the other (like `'toself'` without one). Fills follow `line.shape`.",
    }),
    fillcolor: attr.color({
      editType: 'style',
      description:
        'Fill color. Default: the line color (else the marker color, else the colorway color) at half opacity.',
    }),
    fillgradient: attr.object(
      {
        type: attr.enumerated({
          values: ['radial', 'horizontal', 'vertical', 'none'],
          dflt: 'none',
          editType: 'plot',
          description:
            "Gradient direction: along x (`'horizontal'`), along y (`'vertical'`), or outwards from the center of the fill's bounding box (`'radial'`).",
        }),
        start: attr.number({
          editType: 'plot',
          description:
            'Where the gradient starts (colorscale position 0), as a value on the axis of the gradient direction. Default: the lowest value of the fill along that axis. Ignored for `radial`.',
        }),
        stop: attr.number({
          editType: 'plot',
          description:
            'Where the gradient ends (colorscale position 1), as a value on the axis of the gradient direction. Default: the highest value of the fill along that axis. Ignored for `radial`.',
        }),
        colorscale: attr.colorscale({
          editType: 'style',
          description:
            'Gradient colors: a colorscale from the lowest to the highest value along the gradient direction, or from the center outwards for `radial`.',
        }),
      },
      {
        editType: 'plot',
        description:
          'A color gradient drawn instead of `fillcolor` (which still colors hover labels).',
      },
    ),
    fillpattern: patternAttributes('area', false),
    stackgroup: attr.string({
      dflt: '',
      editType: 'calc',
      description:
        "Stack this trace on the previous traces of the same group on its subplot: their y values add up (x values for `orientation: 'h'`). Stacking turns `fill` on (`'tonexty'` / `'tonextx'`) and makes `mode` default to `'lines'`. Only numeric (linear or log) value axes stack.",
    }),
    orientation: attr.enumerated({
      values: ['v', 'h'],
      editType: 'calc',
      description:
        "Stacking direction in a `stackgroup`: `'v'` adds y values, `'h'` x values. The first trace of the group that sets it decides; default `'h'` when only `x` is given, else `'v'`. With `layout.scattermode: 'group'`, the points move along x (`'v'`, the default) or y (`'h'`).",
    }),
    offsetgroup: attr.string({
      dflt: '',
      editType: 'calc',
      description:
        "With `layout.scattermode: 'group'`: traces with the same offset group share one slot, also with the bars of that `offsetgroup` on the same position axis. Default: a slot of its own.",
    }),
    alignmentgroup: attr.string({
      dflt: '',
      editType: 'calc',
      description:
        "With `layout.scattermode: 'group'`: traces on the same position axis with the same alignment group split each position between their offset groups; different alignment groups lay out independently.",
    }),
    groupnorm: attr.enumerated({
      values: ['', 'fraction', 'percent'],
      dflt: '',
      editType: 'calc',
      description:
        "Normalize each position's `stackgroup` total to 1 (`'fraction'`) or 100 (`'percent'`). The first trace of the group that sets it decides.",
    }),
    stackgaps: attr.enumerated({
      values: ['infer zero', 'interpolate'],
      dflt: 'infer zero',
      editType: 'calc',
      description:
        'What a `stackgroup` trace contributes where other traces of the group have a position it lacks (or where its value is missing): zero, or a value interpolated linearly between its neighbors (constant beyond its ends). The first trace of the group that sets it decides.',
    }),
    hoveron: attr.flaglist({
      flags: ['points', 'fills'],
      editType: 'style',
      description:
        "What hover reacts to: points (markers, line vertices) and/or the filled area, which reports the trace. Default `'fills'` for `'toself'` / `'tonext'` fills without markers or text, else `'points'`. Fills hover (in every hovermode) only when no point is under the pointer.",
    }),
    marker: attr.object(
      {
        color: attr.color({
          arrayOk: true,
          editType: 'style',
          animatable: true,
          description:
            'Marker fill color, one CSS color per point, or numbers mapped through `colorscale`. Defaults to the colorway.',
        }),
        ...colorscaleAttributes({ colorAttr: 'marker.color', showscale: true, coloraxis: true }),
        size: attr.number({
          min: 0,
          dflt: 6,
          arrayOk: true,
          // Sizes pad the autorange, so they invalidate calc (extremes), like Plotly.
          editType: 'calc',
          animatable: true,
          description:
            'Marker diameter in CSS px, or one value per point (scaled by `sizeref`/`sizemode`).',
        }),
        sizemode: attr.enumerated({
          values: ['diameter', 'area'],
          dflt: 'diameter',
          editType: 'calc',
          description:
            'How per-point `size` values become px: proportional to the diameter or to the area (bubble charts).',
        }),
        sizeref: attr.number({
          dflt: 1,
          editType: 'calc',
          description: 'Divides per-point `size` values (bubble charts; see `sizemode`).',
        }),
        sizemin: attr.number({
          min: 0,
          dflt: 0,
          editType: 'calc',
          description: 'Minimum radius (px) of markers with per-point `size` values.',
        }),
        symbol: attr.enumerated({
          values: SCATTER_SYMBOLS,
          accepts: isCustomSymbol,
          dflt: 'circle',
          arrayOk: true,
          editType: 'style',
          description:
            "Marker symbol: a name (`'diamond-open'`), a Plotly numeric code, a custom symbol registered with `symbols.register` (with the same `-open` / `-dot` variants), a `'text:…'` glyph such as `'text:🚀'`, or one per point.",
        }),
        image: attr.string({
          strict: true,
          arrayOk: true,
          editType: 'style',
          description:
            'Image sprites: a URL or data URI drawn instead of the symbol in a `size` × `size` square (keeping its aspect ratio), or one per point (empty entries keep the symbol). `opacity` applies; `color` and `line` do not. Cross-origin URLs need CORS headers.',
        }),
        opacity: attr.number({
          min: 0,
          max: 1,
          arrayOk: true,
          editType: 'style',
          animatable: true,
          description:
            'Marker opacity (multiplied by the trace `opacity`), or one per point. Default 1, 0.7 for bubbles.',
        }),
        angle: attr.angle({
          dflt: 0,
          arrayOk: true,
          editType: 'style',
          description: 'Marker rotation in degrees, clockwise, or one per point.',
        }),
        angleref: attr.enumerated({
          values: ['previous', 'up'],
          dflt: 'up',
          editType: 'plot',
          description:
            "What `angle` is measured from: `'up'` on the screen, or the direction from the `'previous'` point, which makes arrows along a line. With `'previous'`, a marker with no point right before it is not drawn.",
        }),
        standoff: attr.number({
          min: 0,
          dflt: 0,
          arrayOk: true,
          editType: 'plot',
          description:
            'Distance in CSS px to move the marker back from its point, against the direction it points in, or one per point.',
        }),
        gradient: attr.object(
          {
            type: attr.enumerated({
              values: ['radial', 'horizontal', 'vertical', 'none'],
              dflt: 'none',
              arrayOk: true,
              editType: 'style',
              description:
                'Direction of the gradient, or one per point. `color` is at the center (`radial`), the right (`horizontal`) or the bottom (`vertical`).',
            }),
            color: attr.color({
              arrayOk: true,
              editType: 'style',
              description:
                'Color the gradient starts with, or one per point. It ends with `marker.color`. Default black.',
            }),
          },
          {
            editType: 'style',
            description: 'A gradient that fills the markers. Open symbols and images have none.',
            examples: [{ type: 'radial', color: '#ffffff' }],
          },
        ),
        maxdisplayed: attr.number({
          min: 0,
          dflt: 0,
          editType: 'plot',
          description:
            'Draw at most this many markers (evenly strided over the data); 0 draws all.',
        }),
        aggregate: attr.enumerated({
          values: ['auto', 'density', 'hexbin', 'kde', false],
          dflt: false,
          editType: 'plot',
          description:
            "Holochart extension. Draw the markers as point density instead: the number of points under each pixel, binned on the GPU and coloured on a log scale from one point to the densest pixel in view. `'auto'` switches between density and markers as zooming changes the points per pixel (see `aggregatethreshold`); `'density'` always aggregates; `'hexbin'` always aggregates into hexagons of `aggregatesize`; `'kde'` draws a 2D kernel density estimate, the counts smoothed by a Gaussian of `aggregatesize` px on the GPU and coloured on a linear scale; `false` (the default) always draws markers. Colours come from `colorscale` when set, else from a ramp of the marker colour. Cartesian scatter above 16,777,216 points pages its GPU positions, keeps `'auto'` in density mode, and does not pick individual points.",
        }),
        aggregatesize: attr.number({
          min: 2,
          dflt: 10,
          editType: 'plot',
          description:
            "Holochart extension. With `aggregate: 'hexbin'`, the hexagons' radius (centre to corner) in CSS px; with `aggregate: 'kde'`, the Gaussian kernel's standard deviation (the bandwidth) in CSS px. Either keeps its size on screen as you zoom, so zooming in resolves finer detail in data units.",
        }),
        aggregatethreshold: attr.number({
          min: 0,
          dflt: 1,
          editType: 'plot',
          description:
            "Holochart extension. With `aggregate: 'auto'`, points in view per CSS px of plot area above which markers are drawn as density. Zooming back in switches to markers below half this value, except in paged Cartesian scatter.",
        }),
        line: attr.object(
          {
            color: attr.color({
              arrayOk: true,
              editType: 'style',
              description:
                'Marker outline color, one per point, or numbers mapped through its `colorscale`.',
            }),
            ...colorscaleAttributes({
              colorAttr: 'marker.line.color',
              showscale: false,
              coloraxis: true,
            }),
            width: attr.number({
              min: 0,
              arrayOk: true,
              editType: 'style',
              description:
                'Marker outline width in CSS px, or one per point. Default 0, 1 for bubbles.',
            }),
          },
          { editType: 'style', description: 'Marker outline.' },
        ),
      },
      { editType: 'calc', description: 'Marker style (`mode` `markers`).' },
    ),
    selected: selectionStyle('selected'),
    unselected: selectionStyle('unselected'),
    error_x: errorBarAttributes('x'),
    error_y: errorBarAttributes('y'),
    cliponaxis: attr.boolean({
      dflt: true,
      editType: 'plot',
      description:
        'Clip markers and text to the subplot. With `false`, those at the edge of the plot show whole, above the other traces of the subplot, and points outside the axis ranges are hidden. Lines, fills and error bars are always clipped, and so is everything in the 2.5D view.',
    }),
    zorder: attr.integer({
      dflt: 0,
      editType: 'plot',
      description:
        'Stacking order among the traces of a subplot: higher is drawn on top. At equal `zorder`, scatter traces draw above bars (Plotly’s layer order), then in trace order.',
    }),
  },
  {
    description:
      'Scatter: markers, lines, text labels and filled or stacked areas at x/y positions.',
  },
);

/** Layout attributes owned by `scatter` (coerced when a scatter trace is present). @internal */
export const scatterLayoutAttributes = /* @__PURE__ */ (() =>
  ({
    scattermode: attr.enumerated({
      values: ['group', 'overlay'],
      dflt: 'overlay',
      editType: 'calc',
      description:
        "How scatter points at the same position combine: drawn over each other (`'overlay'`), or side by side like grouped bars (`'group'`), one slot per trace or `offsetgroup`.",
    }),
    scattergap: attr.number({
      min: 0,
      max: 1,
      editType: 'calc',
      description:
        "With `scattermode: 'group'`: the gap between the points of neighboring positions, as a fraction of the position slot. Default: `bargap` with grouped bars, else 0.2.",
    }),
  }) as const)();
