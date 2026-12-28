/**
 * The templates every bundle knows (ADR-021): `holochart`, Holochart's default look, and
 * `plotly-classic` / `none`, Plotly's look. The runtime's shared registry registers them and makes
 * `holochart` its default; core itself applies none of them (a fresh `createRegistry()` has no
 * default template, so `supplyDefaults` stays Plotly-pure).
 *
 * They live in core, not in `@mk7s/holochart-themes`, so partial bundles (runtime + one trace
 * package) get the default look and `setDefaultTemplate('plotly-classic')` without the themes
 * package. The themes package re-exports these same objects.
 */
import { DEFAULT_COLORWAY, DEFAULT_FONT_FAMILY } from '../layout/schema.ts';
import type { Template } from './templates.ts';

/**
 * Name of the template the runtime's shared registry applies when `layout.template` is unset.
 * @internal
 */
export const DEFAULT_TEMPLATE_NAME = 'holochart';

/**
 * Font family of the default look. Charts draw it with the first family that is registered
 * (`fonts.register`) and otherwise with the renderer's bundled default font.
 * @experimental
 */
export const HOLOCHART_FONT_FAMILY = "'Helvetica Neue', Helvetica, Arial, sans-serif";

/**
 * Colorway of the default look: saturated mid-luminance hues, ordered so neighbours differ in hue
 * (red, blue, indigo, emerald, orange, teal, gold, magenta), each legible as a 1.25 px line on
 * the `#0a0a0f` background.
 * @experimental
 */
export const HOLOCHART_COLORWAY = [
  '#ea2a37',
  '#5e74d5',
  '#9962c0',
  '#118e36',
  '#cc540a',
  '#128b8b',
  '#997600',
  '#b8267e',
] as const;

const BG = '#0a0a0f';
const GRID = '#1a1a22';
const AXIS = '#2c2c38';
const ZERO = '#3e3e4c';
const TEXT = '#a4a7b5';
const TICK = '#80838f';
const TITLE = '#eceef4';

/**
 * Holochart's default look (ADR-021): a dark, dense chart. `#0a0a0f` paper and plot area, a faint
 * `#1a1a22` grid, `#2c2c38` axis lines with short outside ticks, 9 px text (8 px tick labels, an
 * 11 px left-aligned title) in Helvetica Neue, tight margins that axes, the title and the legend
 * grow as needed (`automargin`; the title and a top legend stack, and a 4 px `gutter` keeps grown
 * margins' content off the edge), a transparent horizontal legend above the plot area, dark hover labels, thin
 * lines and small markers, borderless bars, slim colorbars, tables with a raised header and faint
 * rules.
 *
 * Colorscales follow one rule on a dark background: **brighter means further from zero**.
 * - `sequential` is the "neon plasma" ramp: deep violet → violet → magenta → orange → pale yellow.
 *   It starts at a violet that still shows on the background, so the lowest values don't vanish.
 * - `sequentialminus` (data that is all negative) mirrors it in cool hues: pale cyan at the most
 *   negative value, fading to a dark (but visible) blue at zero, so negative-only and
 *   positive-only data are told apart by hue while brightness still encodes magnitude.
 * - `diverging` has a muted neutral midpoint (clearly lighter than the background, so values
 *   near zero stay visible), blue → cyan for negative values and magenta → orange for positive ones, both ends
 *   about equally bright. Light-midpoint scales like RdBu glare on a dark page and make the least
 *   interesting values the most prominent.
 */
export const holochartTemplate: Template = /* @__PURE__ */ (() => {
  // Starts at a violet that still reads on the background, so the lowest values show.
  const sequential = [
    [0, '#3a0ca3'],
    [0.3, '#6a00f4'],
    [0.6, '#ff2bd6'],
    [0.85, '#ff9e00'],
    [1, '#f9f871'],
  ];
  const colorbar = {
    thickness: 10,
    outlinewidth: 0,
    xpad: 6,
    ticks: 'outside',
    ticklen: 3,
    tickcolor: AXIS,
    tickfont: { size: 8, color: TICK },
  };
  const planar = { line: { width: 1.25 }, marker: { size: 4, line: { width: 0, color: BG } } };
  const polarAxis = {
    color: TEXT,
    linecolor: AXIS,
    gridcolor: '#202029',
    ticklen: 3,
    tickcolor: AXIS,
    tickfont: { size: 8, color: TICK },
  };
  const ternaryAxis = { ...polarAxis, title: { font: { size: 9, color: TEXT } } };
  // 3D scene axes (M6): the cartesian look on faint back walls a step above the background.
  const sceneAxis = {
    color: TEXT,
    linecolor: AXIS,
    gridcolor: '#24242e',
    zerolinecolor: ZERO,
    showbackground: true,
    backgroundcolor: '#111118',
    tickfont: { size: 8, color: TICK },
    title: { font: { size: 9, color: TEXT } },
  };
  const axis = {
    color: TEXT,
    showline: true,
    linecolor: AXIS,
    gridcolor: GRID,
    zerolinecolor: ZERO,
    ticks: 'outside',
    ticklen: 3,
    tickcolor: AXIS,
    tickfont: { size: 8, color: TICK },
    // Log in-between labels (2, 5, …) at full size: Plotly's `small digits` would be 6 px here.
    minorloglabels: 'complete',
    title: { font: { size: 9, color: TEXT }, standoff: 4 },
    automargin: true,
  };
  // Rising and falling prices (`ohlc`, `candlestick`): the colorway's emerald and red.
  const up = { line: { color: HOLOCHART_COLORWAY[3] } };
  const down = { line: { color: HOLOCHART_COLORWAY[0] } };
  return {
    layout: {
      paper_bgcolor: BG,
      plot_bgcolor: BG,
      font: { family: HOLOCHART_FONT_FAMILY, size: 9, color: TEXT },
      title: {
        font: { size: 11, color: TITLE },
        // Left-aligned: `xanchor: 'auto'` resolves to `left` at this `x`, and still centers a
        // figure's own `title.x: 0.5` (a common Plotly setting) instead of left-anchoring it.
        x: 0.01,
        // Top-left. `automargin` reserves the title's room on top of what the legend pushes, so
        // a top legend (even one wrapping to several rows) stacks under it instead of overlapping.
        y: 1,
        yanchor: 'top',
        pad: { t: 6, b: 4 },
        automargin: true,
      },
      colorway: [...HOLOCHART_COLORWAY],
      colorscale: {
        sequential,
        sequentialminus: [
          [0, '#c8f7ff'],
          [0.15, '#3fd0e0'],
          [0.4, '#2f7de1'],
          [0.7, '#2a1a8f'],
          [1, '#1f2a6b'],
        ],
        diverging: [
          [0, '#6fe3ff'],
          [0.25, '#2f7de1'],
          // Neutral, but lighter than the background so values near zero stay visible.
          [0.5, '#4b475c'],
          [0.75, '#ff2bd6'],
          [1, '#ff9e00'],
        ],
      },
      // A thin top band: the title and the legend push the top margin when there is one.
      // `gutter` keeps what grows a margin (automargin tick labels, the legend) off the edge.
      margin: { l: 40, r: 16, t: 16, b: 32, pad: 0, gutter: 4 },
      xaxis: {
        ...axis,
        // A framed overview strip (the slider background is the plot background).
        rangeslider: { bordercolor: AXIS, borderwidth: 1 },
        // Top right, out of the way of the legend at the top left; raised dark buttons.
        rangeselector: {
          x: 1,
          xanchor: 'right',
          bgcolor: '#15151d',
          activecolor: '#393946',
          bordercolor: AXIS,
          borderwidth: 1,
          font: { size: 9, color: TEXT },
        },
      },
      yaxis: axis,
      legend: {
        orientation: 'h',
        x: 0,
        xanchor: 'left',
        y: 1,
        yanchor: 'bottom',
        bgcolor: 'rgba(0,0,0,0)',
        font: { size: 9, color: TEXT },
        itemwidth: 30,
        tracegroupgap: 4,
      },
      hoverlabel: {
        bgcolor: '#15151d',
        bordercolor: ZERO,
        font: { size: 9, color: TITLE },
      },
      coloraxis: { colorbar },
      // Polar subplots: the plot background, the axis look, and a grid a step brighter than the
      // cartesian one (circles and spokes need the stronger cue, as in Plotly).
      polar: {
        bgcolor: BG,
        angularaxis: polarAxis,
        radialaxis: ternaryAxis,
      },
      ternary: { bgcolor: BG, aaxis: ternaryAxis, baxis: ternaryAxis, caxis: ternaryAxis },
      scene: { xaxis: sceneAxis, yaxis: sceneAxis, zaxis: sceneAxis },
      // Maps (the geo package): land a step above the background with lakes cut out of it, as
      // Plotly's templates show them; coastlines brighter than borders, which are brighter than
      // the graticule; the frame is an axis line. Plotly's own defaults (tan land, blue water,
      // #444 lines on white) are picked for a white page.
      geo: {
        bgcolor: BG,
        showland: true,
        landcolor: '#17171f',
        showlakes: true,
        lakecolor: BG,
        oceancolor: BG,
        rivercolor: '#26324a',
        coastlinecolor: ZERO,
        countrycolor: AXIS,
        subunitcolor: AXIS,
        framecolor: AXIS,
        lonaxis: { gridcolor: '#202029' },
        lataxis: { gridcolor: '#202029' },
      },
      modebar: { bgcolor: 'rgba(10,10,15,0.6)', color: '#4a4c58', activecolor: TEXT },
      annotationdefaults: { arrowcolor: TEXT, arrowwidth: 1, font: { color: TEXT } },
      shapedefaults: { line: { color: TEXT, width: 1 } },
    },
    data: {
      // Marker outlines (bubbles, or any width a figure sets) take the background color, which
      // separates overlapping markers on dark the way Plotly's white rims do on white.
      scatter: [
        {
          line: { width: 1.25 },
          marker: { size: 4, line: { width: 0, color: BG }, colorbar },
        },
      ],
      // Error bars default to Plotly's #444, which disappears on the dark background.
      bar: [
        {
          marker: { line: { width: 0 }, colorbar },
          error_x: { color: TICK },
          error_y: { color: TICK },
        },
      ],
      // A background-colored rim separates the slices.
      pie: [{ marker: { line: { color: BG, width: 1 } } }],
      // Polar traces look like their cartesian twins; stacked polar bars get a thin rim.
      scatterpolar: [planar],
      scatterternary: [planar],
      scattercarpet: [planar],
      // 3D scatter: scatter's background-colored rims, markers a step larger than 2D (Plotly's
      // 8 px reads heavy when dense, 4 px gets lost in depth), slim colorbars.
      scatter3d: [{ marker: { size: 5, line: { width: 0, color: BG }, colorbar } }],
      barpolar: [{ marker: { line: { color: BG, width: 0.5 }, colorbar } }],
      // Map scatter (the geo package): scatter's thin lines, small markers and background rims.
      scattergeo: [
        { line: { width: 1.25 }, marker: { size: 4, line: { width: 0, color: BG }, colorbar } },
      ],
      // Regions of a choropleth are told apart by a thin rim in the background color (Plotly's
      // #444 at 1 px reads as grey lines on a dark page). No colorscale here: the trace picks the
      // layout's sequential or diverging scale itself.
      choropleth: [{ colorbar, marker: { line: { color: BG, width: 0.5 } } }],
      // Histograms are bars: same borderless look and readable error bars.
      histogram: [
        {
          marker: { line: { width: 0 }, colorbar },
          error_x: { color: TICK },
          error_y: { color: TICK },
        },
      ],
      // Thin outlines and small points, like scatter (Plotly's 2 px / 6 px read heavy when dense).
      box: [{ line: { width: 1 }, marker: { size: 3, line: { width: 0, color: BG } } }],
      violin: [{ line: { width: 1 }, marker: { size: 3, line: { width: 0, color: BG } } }],
      // Financial traces: the colorway's luminance-matched emerald and red for rising and falling
      // prices (Plotly's #3D9970 / #FF4136 are picked for white) and thin lines, like box. Candle
      // bodies keep Plotly's default fill: the line color at half opacity.
      ohlc: [{ line: { width: 1 }, increasing: up, decreasing: down }],
      candlestick: [{ line: { width: 1 }, increasing: up, decreasing: down }],
      // Waterfalls: the same emerald and red for changes and the colorway's blue for sums
      // (Plotly's #3D9970 / #FF4136 / #4499FF), and thin connectors in the tick-label gray (Plotly's
      // #444 on white; the grid colors vanish at 1 px). Funnels: borderless like bars, connector
      // edges (when given a width) in the same gray. Funnel areas already outline their stages in
      // the paper color.
      waterfall: [
        {
          increasing: { marker: { color: HOLOCHART_COLORWAY[3] } },
          decreasing: { marker: { color: HOLOCHART_COLORWAY[0] } },
          totals: { marker: { color: HOLOCHART_COLORWAY[1] } },
          connector: { line: { color: TICK, width: 1 } },
        },
      ],
      funnel: [{ marker: { line: { width: 0 }, colorbar }, connector: { line: { color: TICK } } }],
      // Indicators: a bright number, deltas in the same emerald and red, and a gauge with the axis
      // look (a faint track and outline, short ticks, 8 px tick labels), a blue value bar (Plotly's
      // green reads as a status) and a bright threshold (Plotly's #444 vanishes on dark).
      indicator: [
        {
          number: { font: { color: TITLE } },
          delta: {
            increasing: { color: HOLOCHART_COLORWAY[3] },
            decreasing: { color: HOLOCHART_COLORWAY[0] },
          },
          gauge: {
            bgcolor: GRID,
            bordercolor: AXIS,
            bar: { color: HOLOCHART_COLORWAY[1] },
            threshold: { line: { color: TITLE } },
            axis: { ticklen: 3, tickcolor: AXIS, tickfont: { size: 8, color: TICK } },
          },
        },
      ],
      // Scatter plot matrices are dense small multiples: small points, slim colorbars.
      splom: [{ marker: { size: 3, line: { width: 0, color: BG }, colorbar } }],
      // Heatmap-like traces don't pick automatic colorscales (Plotly): give them the sequential
      // ramp, as plotly.py's templates do. Contours use it automatically (`autocolorscale`).
      heatmap: [{ colorscale: sequential, colorbar }],
      histogram2d: [{ colorscale: sequential, colorbar }],
      histogram2dcontour: [{ colorbar }],
      // Contour plots, like heatmaps, don't pick automatic colorscales (Plotly's `contour`).
      contour: [{ colorscale: sequential, colorbar }],
      // Surfaces, like heatmaps, don't pick automatic colorscales (Plotly's `surface`).
      surface: [{ colorscale: sequential, colorbar }],
      // Meshes and cones pick automatic colorscales (`autocolorscale`: the layout's ramps), so
      // only the slim colorbar; the mesh hover contour in the text gray (Plotly's #444 vanishes).
      mesh3d: [{ colorbar, contour: { color: TEXT } }],
      cone: [{ colorbar }],
      // 3D bars: thin background-colored edges (Plotly's-look #444 muddies dark bars), slim
      // colorbars.
      bar3d: [{ marker: { line: { color: BG, width: 1 }, colorbar } }],
      // Stream tubes, like cones, pick automatic colorscales: only the slim colorbar.
      streamtube: [{ colorbar }],
      // Isosurfaces and volumes, like meshes, pick automatic colorscales: only the slim colorbar.
      isosurface: [{ colorbar }],
      volume: [{ colorbar }],
      // Parallel coordinates and categories: the sequential ramp (parcoords defaults to Viridis),
      // slim colorbars, 9 px axis labels and 8 px tick and range labels (Plotly's 1/1.2 of the
      // layout font rounds up to 8 px for the labels too).
      parcoords: [
        {
          line: { colorscale: sequential, colorbar },
          labelfont: { size: 9, color: TEXT },
          tickfont: { size: 8, color: TICK },
          rangefont: { size: 8, color: TICK },
        },
      ],
      parcats: [
        {
          line: { colorbar },
          labelfont: { size: 9, color: TEXT },
          tickfont: { size: 8, color: TEXT },
        },
      ],
      // Sankey links in a translucent light gray (Plotly's white at 0.6 glares on dark; hover
      // brightens them to 0.5), nodes with a thin background-colored rim that separates them from
      // the links; labels use the 9 px layout font with the automatic halo.
      sankey: [
        {
          node: { line: { color: BG, width: 0.5 } },
          link: { color: 'rgba(164, 167, 181, 0.3)' },
        },
      ],
      // A raised header (the hover-label background) over background-colored cells, both with
      // faint 1 px rules; bright header text, 9 px throughout.
      table: [
        {
          header: {
            fill: { color: '#15151d' },
            line: { color: AXIS, width: 1 },
            font: { size: 9, color: TITLE },
          },
          cells: {
            fill: { color: BG },
            line: { color: GRID, width: 1 },
            font: { size: 9, color: TEXT },
          },
        },
      ],
    },
  };
})();

/**
 * Plotly's look, spelled out: the library's schema defaults (white paper and plot area, `#444`
 * text in Open Sans 12 px, the D3 category10 colorway, a light grid, Plotly's automatic
 * colorscales Reds / Blues / RdBu). `layout.template: 'plotly-classic'` renders exactly what
 * `layout.template: 'none'` (or `null`) renders; unlike `none` it can be the base of a
 * composition (`composeTemplates(plotlyClassicTemplate, …)`).
 */
export const plotlyClassicTemplate: Template = /* @__PURE__ */ (() => {
  const axis = { color: '#444' };
  return {
    layout: {
      paper_bgcolor: '#fff',
      plot_bgcolor: '#fff',
      font: { family: DEFAULT_FONT_FAMILY, size: 12, color: '#444' },
      colorway: [...DEFAULT_COLORWAY],
      colorscale: { sequential: 'Reds', sequentialminus: 'Blues', diverging: 'RdBu' },
      xaxis: axis,
      yaxis: axis,
    },
  };
})();

/** The empty template (plotly.py's `none`): schema defaults only, i.e. Plotly's look. */
export const noneTemplate: Template = {};
