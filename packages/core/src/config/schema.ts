/**
 * Config schema (plan E1.9): non-visual, per-chart behavior. Config has its own schema so it gets
 * validation, defaults and generated docs like data and layout. Changing config re-creates the
 * chart, so edit types here are informational.
 */
import { attr } from '../schema/attr.ts';

/** The config schema. @experimental */
export const configSchema = attr.object(
  {
    responsive: attr.boolean({
      dflt: false,
      description: 'Resize the chart when its container or the window resizes.',
    }),
    staticPlot: attr.boolean({
      dflt: false,
      description: 'Render once with no interactivity (no hover, zoom or modebar).',
    }),
    displayModeBar: attr.enumerated({
      values: ['hover', true, false],
      dflt: 'hover',
      description: 'Show the modebar always (`true`), never (`false`) or on hover.',
    }),
    shareable: attr.boolean({
      dflt: false,
      description:
        'Show the Share button for copying a chart URL, opening the Holochart playground, and exporting images.',
    }),
    modeBarButtonsToRemove: attr.infoArray({
      items: attr.string(),
      freeLength: true,
      dflt: [],
      description: 'Names of default modebar buttons to remove.',
    }),
    modeBarButtonsToAdd: attr.any({
      dflt: [],
      description: 'Extra modebar buttons: names of built-in buttons or custom button objects.',
    }),
    displaylogo: attr.boolean({
      dflt: true,
      description: 'Compatibility only: accepted and ignored; the modebar has no logo.',
    }),
    scrollZoom: attr.flaglist({
      flags: ['cartesian', 'scene', 'geo', 'map'],
      extras: [true, false],
      dflt: 'scene+geo+map',
      description:
        'Which subplot kinds zoom on mouse wheel. `true`/`false` enable/disable all of them.',
    }),
    topojsonURL: attr.string({
      dflt: '',
      description:
        'Where the geo package fetches basemap files from (`<url>/world_110m.json`, …), in ' +
        "Plotly's topojson layout. Empty (the default) uses the data bundled with the package " +
        'and fetches nothing; Plotly itself defaults to its CDN.',
    }),
    doubleClick: attr.enumerated({
      values: [false, 'reset', 'autosize', 'reset+autosize'],
      dflt: 'reset+autosize',
      description: 'What double-clicking the plot area does.',
    }),
    doubleClickDelay: attr.number({
      min: 0,
      dflt: 300,
      description: 'Maximum delay between two clicks of a double-click, in milliseconds.',
    }),
    editable: attr.boolean({
      dflt: false,
      description:
        'Enable annotation-position, arrow-tail and shape editing. Other editing is not implemented; see `edits`.',
    }),
    edits: attr.object(
      {
        annotationPosition: attr.boolean({ dflt: false, description: 'Drag annotations.' }),
        annotationTail: attr.boolean({ dflt: false, description: 'Drag annotation arrow tails.' }),
        annotationText: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Annotation text editing is not implemented.',
        }),
        axisTitleText: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Axis title editing is not implemented.',
        }),
        colorbarPosition: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Colorbar dragging is not implemented.',
        }),
        colorbarTitleText: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Colorbar title editing is not implemented.',
        }),
        legendPosition: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Legend dragging is not implemented.',
        }),
        legendText: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Legend trace-name editing is not implemented.',
        }),
        shapePosition: attr.boolean({ dflt: false, description: 'Drag and resize shapes.' }),
        titleText: attr.boolean({
          dflt: false,
          description:
            'Compatibility only: accepted and ignored. Figure title editing is not implemented.',
        }),
      },
      { description: 'Fine-grained editability, overriding `editable` per element.' },
    ),
    locale: attr.string({
      dflt: 'en-US',
      noBlank: true,
      description:
        "Locale of UI strings and number and date formats, e.g. `'de'` or `'de-CH'` (which falls back to `de`, then English). Locales come from `locales` or `register()` (`@mk7s/holochart-locales` ships plotly.js's).",
    }),
    locales: attr.any({
      dflt: {},
      description:
        "Locales for this chart only, by name: `{ de: { dictionary, format } }`, in plotly.js's locale shape. Looked up before registered ones.",
    }),
    ariaLabel: attr.string({
      dflt: '',
      description:
        'The chart\'s accessible name (`aria-label`), read by screen readers. Empty: `layout.meta.description` when set, else the figure title followed by an automatic summary ("Line chart with 3 traces"). Holochart only.',
    }),
    a11y: attr.object(
      {
        summaries: attr.boolean({
          dflt: true,
          description:
            'Add generated summaries of trends and extremes ("Revenue rises from 1.2M in Jan to 3.4M in Dec") to what screen readers get. Their code loads after the first draw. Holochart only.',
        }),
        dataTable: attr.enumerated({
          values: ['hidden', 'visible', false],
          dflt: 'hidden',
          description:
            "The traces' data tables: `'hidden'` for screen readers only (first 100 rows), `'visible'` shown below the chart with every row (virtualized), `false` none. Holochart only.",
        }),
        patterns: attr.boolean({
          dflt: false,
          description:
            'Give bars, histograms, polar bars, filled areas (`fillpattern`) and pie slices a distinct pattern each, as an encoding redundant with color, unless the trace or template sets one. Holochart only.',
        }),
        reducedMotion: attr.enumerated({
          values: ['auto', true, false],
          dflt: 'auto',
          description:
            "Snap transitions and drill-down tweens instead of animating them: `'auto'` when the user's system asks for reduced motion (the `prefers-reduced-motion` media query), `true` always, `false` never. Holochart only.",
        }),
        keyboard: attr.boolean({
          dflt: true,
          description:
            'Keyboard access: Tab reaches the plot area (the arrows step through the data, `+` / `-` zoom) and the legend items. Holochart only.',
        }),
      },
      { description: 'Accessibility options. Holochart only.' },
    ),
    toImageButtonOptions: attr.object(
      {
        format: attr.enumerated({
          values: ['png', 'jpeg', 'webp', 'svg', 'pdf'],
          dflt: 'png',
          description: 'Image format.',
        }),
        filename: attr.string({ dflt: 'newplot', noBlank: true, description: 'File name.' }),
        width: attr.number({ min: 1, description: 'Width in CSS pixels (defaults to the chart).' }),
        height: attr.number({
          min: 1,
          description: 'Height in CSS pixels (defaults to the chart).',
        }),
        scale: attr.number({ min: 0, dflt: 1, description: 'Resolution multiplier.' }),
      },
      { description: 'Options for the modebar "download image" button.' },
    ),
    pixelRatio: attr.number({
      min: 0.25,
      max: 8,
      extras: ['auto'],
      dflt: 'auto',
      description:
        'Renderer pixel ratio. `auto` uses `window.devicePixelRatio`, up to `maxPixelRatio`.',
    }),
    maxPixelRatio: attr.number({
      min: 0.25,
      max: 8,
      dflt: 2,
      description:
        'Upper limit of the pixel ratio that `pixelRatio: "auto"` takes from the display. Raise it for sharper output on 3× screens, at the cost of drawing more pixels.',
    }),
    antialias: attr.boolean({
      dflt: true,
      description: 'Request an antialiased WebGL context (fixed at context creation).',
    }),
    powerPreference: attr.enumerated({
      values: ['default', 'high-performance', 'low-power'],
      dflt: 'default',
      description: 'WebGL context power preference hint.',
    }),
    sharedRenderer: attr.enumerated({
      values: ['auto', true, false],
      dflt: 'auto',
      description:
        'Draw through one WebGL context shared by every chart on the page instead of a context per chart (browsers keep about 16, fewer on mobile). `auto` gives the first 4 charts a context of their own and shares for the rest. `false` always takes a context.',
    }),
    offscreen: attr.enumerated({
      values: ['release', 'pause', 'draw'],
      dflt: 'release',
      description:
        'What a chart does while it is scrolled out of view (with a margin of a quarter of the viewport). `release` draws no frames until it is back in view and, after 10 s out of view, frees the GPU memory of its geometry, which is uploaded again when it next draws. `pause` only holds the frames. `draw` keeps drawing. The canvas keeps its last frame either way.',
    }),
    worker: attr.enumerated({
      values: [true, false, 'auto'],
      dflt: false,
      description:
        'Default execution preference for traces with worker support: graph layout, histogram/contour grids, isosurface/volume preparation, streamtube integration and scatter interaction indexes. `auto` switches on above each algorithm’s data-size threshold; other traces remain on the main thread. When this setting is omitted, the 2D graph trace uses its own `auto` default. Whatever the setting, the hover index of a scatter trace of 1,000,000 points or more is built in a worker on first hover (in slices on the main thread where no worker can be created).',
    }),
    hoverRenderer: attr.enumerated({
      values: ['dom'],
      dflt: 'dom',
      description:
        'Compatibility only: accepted and ignored. Hover labels always use positioned HTML over the canvas (`dom`).',
    }),
    renderHover: attr.fn({
      description:
        'Custom hover label: `(points) => HTMLElement | null`. Return `null`/`undefined` to use the built-in label. A function, so it is not serializable.',
    }),
    strict: attr.boolean({
      dflt: false,
      description:
        'Throw on the first validation error instead of warning (once per attribute path).',
    }),
    debug: attr.boolean({
      dflt: false,
      description: 'Log update plans and pipeline timings to the console.',
    }),
    untrusted: attr.boolean({
      dflt: false,
      description:
        'Treat the figure as untrusted input, such as one a model wrote: check figure-supplied URLs against `allowedOrigins`, remove links in text and custom modebar icons, and limit trace count, array and string lengths and nesting. Set it after any config that came with the figure, so the figure cannot turn it off.',
    }),
    allowedOrigins: attr.infoArray({
      items: attr.string(),
      freeLength: true,
      dflt: [],
      description:
        "With `untrusted`: the origins (`'https://cdn.example.com'`, or `'self'` for the page's own) that `layout.images`, `marker.image`, custom `geojson` and `topojsonURL` may load from. `data:` URLs need no entry.",
    }),
  },
  { editType: 'plot', description: 'Chart configuration (non-visual behavior).' },
);
