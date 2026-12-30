import bundleEntries from '../../../packages/holochart/src/generated/entries.json' with { type: 'json' };
import path from 'node:path';

/**
 * Bundle-size budgets (plan E21.1, §5 "Size tracking"). Single source of truth for
 * `tests/bundle/size/bundle.ts` (which builds one measurement bundle per entry) and
 * `.size-limit.ts` (which measures them). See docs/release/bundle-size.md.
 *
 * **Changing a `limit` below?** Add a line to the ledger in `policy.ts` that names the cause (what
 * grew, by how much, why it is not lazy or trimmed); `pnpm test` and `pnpm size` fail without it,
 * and the full ESM bundle's budget may not pass its hard ceiling (plan R9, "Budget policy" in the
 * doc above). The comments on the entries below are the history from before the policy.
 *
 * Sizes are minified + gzipped, in decimal kB (1 kB = 1000 bytes, size-limit's unit). Every ESM
 * entry is bundled from the packages' built `dist/` with all dependencies included except `three`
 * (a peer dependency, ADR-003), so a number is what that import adds to an app that already has
 * three. The IIFE bundles three itself (ADR-015) and has its own budget.
 *
 * An ESM entry's size is its **initial** chunk (what loads before the page runs); code behind a
 * dynamic `import()` (the SDF text engine, E21.5) is measured separately as that entry's lazy
 * chunks (see bundle.ts), reported per entry and gated by a `lazyOf` row. Some lazy chunks are
 * measured on their own ({@link LAZY_PARTS}): the fill primitive (E21.6), loaded the first time a
 * chart draws a fill, the views of the controls (E21.6: update menus, sliders, range selector,
 * range slider, selection outlines), loaded the first time a figure uses one, the animation code
 * (E7.3, E7.4: transitions, frames, `animate`), loaded the first time a chart animates, and the
 * built-in default font's faces (E2.18), of which a page loads one at a time, and only the faces
 * its text uses.
 */

export const ROOT = path.resolve(import.meta.dirname, '../../..');
/** Measurement bundles (gitignored via `dist/`). */
export const OUT_DIR = path.join(ROOT, 'tests/bundle/size/dist');

/** Built ESM entry of a workspace package, e.g. `packageDist('runtime')`. */
export function packageDist(dir: string, entry = 'index.js'): string {
  return path.join(ROOT, 'packages', dir, 'dist', entry);
}

/** `export *` of a package, or named exports when every wanted name exists (see bundle.ts). */
export interface EntryImport {
  /** Directory under `packages/`. */
  pkg: string;
  /** Optional ESM subpath's built entry, e.g. worker.js. Default index.js. */
  entry?: string;
  /** Names a typical app imports. Omitted: the whole package (`export *`). */
  names?: readonly string[];
  /** Imported for its side effects only (`import '…'`), as a registering entry is. */
  sideEffect?: boolean;
}

export interface SizeEntry {
  /** Stable id: output file name and key in the JSON report. */
  id: string;
  /** Label shown by size-limit and in the CI report. */
  name: string;
  /** Budget, e.g. `'90 kB'`. Omitted: measured and reported, but not gated. */
  limit?: string;
  /** What the entry re-exports (bundled by bundle.ts). */
  imports?: readonly EntryImport[];
  /** A server-only entry. Measure its own glue with Node builtins and npm dependencies external. */
  nodeOnly?: boolean;
  /** A prebuilt file measured as-is (relative to the repo root), instead of `imports`. */
  file?: string;
  /** Measure the lazy (dynamically imported) chunks of the entry with this id, instead. */
  lazyOf?: string;
  /** With `lazyOf`: measure this part of the lazy chunks ({@link LAZY_PARTS}) instead. */
  lazyPart?: string;
  /** Write the initial chunk only: its lazy chunks are other rows' ({@link subpathRows}). */
  initialOnly?: boolean;
}

/** The built-in default font's faces (TeX Gyre Heros as `data:` URL modules, one chunk each). */
export const FONT_PARTS = ['font-regular', 'font-bold', 'font-italic', 'font-bolditalic'] as const;

/**
 * Lazy chunks measured separately from the rest of an entry's lazy code (a chunk belongs to a part
 * when all its modules do, see {@link lazyPartOf}): the fill primitive (plan E21.6: render's
 * `dist/fill-lazy.js` and earcut, which only it uses), the controls' views (E21.6: components'
 * `dist/controls-*.js`, one chunk per component, summed), the animation code (E7.3, E7.4:
 * runtime's `dist/animation-*.js`), the line level of detail (E16.2: traces-basic's
 * `dist/line-lod-*.js`), the custom marker symbols and image sprites (E8.11: render's
 * `dist/custom-markers-*.js`), the style rules and functions (E8.5, E8.6: runtime's
 * `dist/styles-*.js`), the pattern fills (E8.10: render's `dist/pattern-code-*.js`), the sankey
 * flow particles (E13.5c: traces-hier's `dist/flow-*.js`), the accessibility code (E17.2, E17.3:
 * runtime's `dist/summary-*.js` and `dist/table-view-*.js`), the keyboard access (E6.5, E17.4:
 * runtime's `dist/keyboard-*.js`, components' `dist/legend-keys-*.js`), hover, clicks and drags
 * (SPLIT-4: runtime's `dist/interactions-*.js`), the legend scrolling
 * (E5.2: components' `dist/legend-scroll-*.js`), the 3D mesh primitive with its lighting, material
 * types and transparency sorting (E2.11, E8.7, E2.14: render's `dist/mesh-lazy-*.js`), the 3D
 * lines, sprites and spheres (E14.2: render's `dist/lines-markers-3d-*.js`), the 2.5D view and
 * extrusion primitive (E8.9: render's `dist/extrusion-lazy-*.js`), the 2.5D view component's view
 * (E8.9: the full bundle's `dist/view3d-*.js`), the trace packages' accessibility code (S2.14:
 * `dist/a11y-*.js` of each trace package), the graph package's layout code (G7:
 * `dist/layout-code-*.js`) and the {@link FONT_PARTS}.
 */
export const LAZY_PARTS = [
  'text-engine',
  'pdf-export',
  'svg-export',
  'csv-export',
  'chart-insights',
  'headless-map-description-data',
  'modebar-export-status',
  'pie-view',
  'fill',
  'controls',
  'colorbar-view',
  'legend-view',
  'modebar-view',
  'annotations-view',
  'edit-controls',
  'animation',
  'pipeline-debug',
  'host-template',
  'lod',
  'markers',
  'style',
  'pattern',
  'flow',
  'a11y',
  'keyboard',
  'interactions',
  'legend-scroll',
  'mesh',
  'lines-markers-3d',
  'extrusion',
  'view3d',
  'trace-a11y',
  'graph-layout-code',
  'graph-layout-fallback',
  'graph-link-index',
  'graph-link-bundling',
  'stats-calc',
  'stats-native-calc',
  'contour-view',
  'parallel-view',
  'hierarchy-view',
  'indicator-view',
  'sci-view',
  'smith-view',
  'table-trace-view',
  'price-stream',
  'scatter3d-view',
  'basic-calc',
  'cpu-index-preparation',
  '3d-calc',
  'calc-host',
  'geo-projections',
  'map-layout-layers',
  'map-clusters',
  'map-overlay',
  'dataset-files',
  'map-keyboard',
  'map-descriptions',
  'map-density-view',
  'map-density-pages',
  'map-scatter-density',
  'map-scatter-view',
  'map-scatter-details',
  'map-maki-icons',
  'map-attribution-export',
  'geo-globe',
  'geo-globe-flow',
  'geo-globe-elevation',
  'geo-country-names',
  'geo-base-110m',
  'geo-extras-110m',
  'geo-base-50m',
  'geo-extras-50m',
  ...FONT_PARTS,
] as const;

const FONT_MODULE = /[\\/]texgyreheros-(regular|bold|italic|bolditalic)(?:-[\w-]+)?\.(?:js|ts)$/;

const TEXT_ENGINE_MODULE =
  /[\\/]render[\\/]dist[\\/](?:text-runtime|text-decoration|troika-three-text\.esm)-[\w-]+\.js$/;

const PDF_EXPORT_MODULE =
  /[\\/](?:runtime[\\/]dist[\\/]pdf-[\w-]+\.js|node_modules[\\/](?:brotli|dfa|fflate|fontkit|linebreak|pdfkit|png-js|restructure|svg-to-pdfkit|unicode-properties|unicode-trie)[\\/].+)$/;
const SVG_EXPORT_MODULE =
  /[\\/](?:runtime[\\/](?:dist[\\/]svg-[\w-]+\.js|src[\\/]export[\\/]svg(?:-[\w-]+)?\.ts)|render[\\/](?:dist[\\/]line-geometry\.js|src[\\/]line-geometry\.ts))$/;

/** render's lazily loaded fill chunk (built or from sources), and earcut. */
const FILL_MODULE =
  /[\\/](?:render[\\/](?:dist[\\/]fill-lazy\.js|src[\\/]primitives[\\/]fill(?:-lazy|-triangulate|-arrangement|\.glsl)?\.ts)|node_modules[\\/]earcut[\\/].*)$/;

/**
 * components' lazily loaded views and the code only they use (`src/shared/lazy-view.ts`): built
 * (`dist/controls-*.js`), or from sources.
 */
const CONTROLS_MODULE =
  /[\\/]components[\\/](?:dist[\\/]controls-[\w-]+\.js|src[\\/](?:(?:updatemenus|sliders|rangeslider|selections)[\\/]view|rangeselector[\\/](?:rangeselector|step)|updatemenus[\\/]commands|(?:rangeslider|selections)[\\/]geometry)\.ts)$/;

const COLORBAR_VIEW_MODULE =
  /[\\/]components[\\/](?:dist[\\/]colorbar-view-[\w-]+\.js|src[\\/]colorbar[\\/]view\.ts)$/;

const LEGEND_VIEW_MODULE =
  /[\\/]components[\\/](?:dist[\\/](?:legend-view|shape-actions|toggle)-[\w-]+\.js|src[\\/]legend[\\/](?:hit|shape-actions|toggle|view)\.ts)$/;

const MODEBAR_VIEW_MODULE =
  /[\\/]components[\\/](?:dist[\\/]modebar-view-[\w-]+\.js|src[\\/]modebar[\\/](?:view|actions|buttons|icons|plot-clipboard)\.ts)$/;

const ANNOTATIONS_VIEW_MODULE =
  /[\\/]components[\\/](?:dist[\\/]annotations-view-[\w-]+\.js|src[\\/]annotations[\\/](?:view|layout)\.ts)$/;

const EDIT_CONTROLS_MODULE =
  /[\\/]components[\\/](?:dist[\\/]edit-controls-[\w-]+\.js|src[\\/](?:shared[\\/]edit-controls|(?:annotations|axes|colorbar|legend|title)[\\/]edit)\.ts)$/;

/**
 * runtime's lazily loaded animation code (transitions, frames, `animate`, easings; `src/anim/`):
 * built (`dist/animation-*.js`), or from sources (`types.ts` is type-only).
 */
const ANIMATION_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/]animation-[\w-]+\.js|src[\\/]anim[\\/](?:animation|easing|frames|interpolate)\.ts)$/;

/** Runtime pipeline diagnostics, loaded only with config.debug (V2-B7). */
const PIPELINE_DEBUG_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/]debug-[\w-]+\.js|src[\\/]pipeline[\\/]debug\.ts)$/;
const HOST_TEMPLATE_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/]auto-template-[\w-]+\.js|src[\\/]pipeline[\\/](?:auto-template|template-css)\.ts)$/;

/**
 * traces-basic's lazily loaded line level of detail (the min/max pyramid of big lines, E16.2):
 * built (`dist/line-lod-*.js`), or from sources.
 */
const LOD_MODULE =
  /[\\/]traces-basic[\\/](?:dist[\\/]line-lod-[\w-]+\.js|src[\\/]scatter[\\/]line-lod\.ts)$/;

/**
 * render's lazily loaded custom-marker code (E8.11: the SDF generator, the symbol and image atlases
 * and their shader code): built (`dist/custom-markers-*.js`), or from sources.
 */
const MARKERS_MODULE =
  /[\\/]render[\\/](?:dist[\\/]custom-markers-[\w-]+\.js|src[\\/]markers[\\/]custom-(?:markers|sdf)\.ts)$/;

/**
 * runtime's lazily loaded style rules and style functions (E8.5, E8.6: compiling, validating and
 * applying rules, evaluating functions): built (`dist/styles-*.js`), or from sources.
 */
const STYLE_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/]styles-[\w-]+\.js|src[\\/]style[\\/]styles\.ts)$/;

/**
 * render's lazily loaded pattern-fill code (E8.10: the pattern shader code and the attribute
 * writer): built (`dist/pattern-code-*.js`), or from sources.
 */
const PATTERN_MODULE =
  /[\\/]render[\\/](?:dist[\\/]pattern-code-[\w-]+\.js|src[\\/]primitives[\\/]pattern-code\.ts)$/;

/**
 * traces-hier's lazily loaded sankey flow particles (E13.5c: the particle primitive, its shaders
 * and the center-line sampling): built (`dist/flow-*.js`), or from sources.
 */
const FLOW_MODULE =
  /[\\/]traces-hier[\\/](?:dist[\\/]flow-[\w-]+\.js|src[\\/]sankey[\\/]flow\.ts)$/;

/**
 * runtime's lazily loaded accessibility code (E17.2, E17.3: the generated summaries and the visible
 * data table): built (`dist/summary-*.js`, `dist/table-view-*.js`), or from sources.
 */
const A11Y_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/](?:summary|table-view)-[\w-]+\.js|src[\\/]a11y[\\/](?:summary|table-view)\.ts)$/;

/**
 * The lazily loaded keyboard access (E6.5, E17.4: the data navigation, loaded on the chart's first
 * focus, and the legend's key targets, loaded with the first legend): built
 * (`dist/keyboard-*.js`, `dist/legend-keys-*.js`), or from sources.
 */
const KEYBOARD_MODULE =
  /[\\/](?:runtime[\\/](?:dist[\\/]keyboard-[\w-]+\.js|src[\\/]fx[\\/]keyboard\.ts)|components[\\/](?:dist[\\/]legend-keys-[\w-]+\.js|src[\\/]legend[\\/]legend-keys\.ts))$/;

/** Hover, clicks, drags, wheel and labels (SPLIT-4: runtime's `dist/interactions-*.js`). */
const INTERACTIONS_MODULE = /[\\/]runtime[\\/]dist[\\/]interactions-[\w-]+\.js$/;

/**
 * The lazily loaded legend scrolling (E5.2: the scrolled legend's viewport, scrollbar and scroll
 * input, loaded the first time a legend is taller than its `maxheight`): built
 * (`dist/legend-scroll-*.js`), or from sources.
 */
const LEGEND_SCROLL_MODULE =
  /[\\/]components[\\/](?:dist[\\/]legend-scroll-[\w-]+\.js|src[\\/]legend[\\/]legend-scroll\.ts)$/;

/**
 * render's lazily loaded 3D mesh code (E2.11, E8.7, E2.14: the mesh primitive and its shaders,
 * normals, lighting and light rigs, material types, transparency sorting): built
 * (`dist/mesh-lazy-*.js`), or from sources (`mesh-loader.ts` is in the initial chunk). The
 * stateless disposer is charged here when bundled into the lazy mesh chunk; its initial use
 * by RenderRoot remains in the initial measurement.
 */
const MESH_MODULE =
  /[\\/]render[\\/](?:dist[\\/](?:mesh-lazy|dispose)-[\w-]+\.js|src[\\/](?:primitives[\\/](?:mesh(?:-lazy|-geometry|-material|-shadows|\.glsl)?|lighting|transparency)|core[\\/]dispose)\.ts)$/;

/**
 * render's lazily loaded 3D lines, sprites and spheres (E14.2: the 3D line primitive and shaders,
 * `Markers3D`, the sphere impostors, depth sorting and 3D blending): built
 * (`dist/lines-markers-3d-*.js`), or from sources (`lines-markers-3d-loader.ts` is in the initial
 * chunk).
 */
const LINES_MARKERS_3D_MODULE =
  /[\\/]render[\\/](?:dist[\\/]lines-markers-3d-[\w-]+\.js|src[\\/]primitives[\\/](?:lines-markers-3d|line3d(?:-math|\.glsl)?|markers3d|spheres(?:\.glsl)?|depth-sort|blend3d)\.ts)$/;

/**
 * render's lazily loaded 2.5D code (E8.9: the extrusion primitive and prism geometry, the 2.5D
 * view's camera math, projector and clipping): built (`dist/extrusion-lazy-*.js`), or from sources
 * (`extrusion-loader.ts` is in the initial chunk).
 */
const EXTRUSION_MODULE =
  /[\\/]render[\\/](?:dist[\\/]extrusion-lazy-[\w-]+\.js|src[\\/]primitives[\\/](?:extrusion(?:-lazy|-geometry|-cartesian|-domain)?|view3d(?:-camera)?)\.ts)$/;

/**
 * The full bundle's lazily loaded 2.5D view (E8.9: projectors on the subplots, their axes in 3D,
 * turning drags): built (`holochart/dist/view3d-*.js`), or from sources.
 */
const VIEW3D_MODULE =
  /[\\/]holochart[\\/](?:dist[\\/]view3d-[\w-]+\.js|src[\\/]view3d[\\/]view\.ts)$/;

/**
 * The trace packages' lazily loaded accessibility code (S2.14: keyboard stops, the 3D scenes' view
 * keys and the descriptions of 3D traces, loaded on a chart's first keyboard focus or after its
 * first description): built (`dist/a11y-*.js`), or from sources.
 */
const TRACE_A11Y_MODULE = /[\\/]traces-[\w-]+[\\/](?:dist[\\/]a11y-[\w-]+\.js|src[\\/]a11y\.ts)$/;

/**
 * traces-graph's lazily loaded layout code (G7: the client of the layout worker with the handler
 * it falls back to, and the bundling of links), loaded the first time a `graph` trace lays out
 * off the main thread or bundles links: built (`dist/layout-code-*.js`), or from sources.
 */
const GRAPH_LAYOUT_CODE_MODULE =
  /[\\/]traces-graph[\\/](?:dist[\\/]layout-code-[\w-]+\.js|src[\\/](?:graph[\\/](layout-code|prepare-spatial)|worker[\\/](?:client|protocol)|layout[\\/]bundle[\\/][\w-]+)\.ts)$/;
const GRAPH_LAYOUT_FALLBACK_MODULE =
  /[\\/]traces-graph[\\/](?:dist[\\/]graph-handler-[\w-]+\.js|src[\\/]worker[\\/](?:handler|graph-handler|layouts)\.ts)$/;
const GRAPH_LINK_BUNDLING_MODULE =
  /[\\/]traces-graph[\\/](?:dist[\\/](?:bundle|layout-bundling)-[\w-]+\.js|src[\\/](?:graph[\\/]layout-bundling|layout[\\/]bundle[\\/][\w-]+)\.ts)$/;

/**
 * traces-geo's lazily loaded extra projections (ADR-026: the 68 Plotly projection types `d3-geo`
 * lacks), and d3-geo-projection, which only that chunk imports.
 */
const GEO_PROJECTIONS_MODULE =
  /[\\/](?:traces-geo[\\/](?:dist[\\/]projections-extra-[\w-]+\.js|src[\\/]geo[\\/]projections-extra\.ts)|node_modules[\\/]d3-geo-projection[\\/].*)$/;
/**
 * traces-geo's lazily loaded globe geometry (GEO8, ADR-028: the sphere meshes, lines, arcs and
 * prisms of `projection.type: 'globe3d'`): built (`dist/globe-*.js`), or from sources.
 */
const GEO_GLOBE_MODULE =
  /[\\/]traces-geo[\\/](?:dist[\\/]globe-[\w-]+\.js|src[\\/]geo[\\/]globe[\\/][\w-]+\.ts)$/;
const GEO_GLOBE_FLOW_MODULE =
  /[\\/]traces-geo[\\/](?:dist[\\/]globe-flow-[\w-]+\.js|src[\\/]scattergeo[\\/]globe-flow\.ts)$/;
const GEO_GLOBE_ELEVATION_MODULE =
  /[\\/]traces-geo[\\/](?:dist[\\/]prisms-[\w-]+\.js|src[\\/]geo[\\/]globe[\\/]prisms\.ts)$/;
/** traces-geo's country-name table (`locationmode: 'country names'`), loaded on first use. */
const GEO_COUNTRY_NAMES_MODULE =
  /[\\/]traces-geo[\\/](?:dist[\\/]country-names\.js|src[\\/]geo[\\/]country-names\.ts)$/;
/** traces-geo's basemap data chunks (ADR-024): built (`dist/base-110m.js`, …), or from sources. */
const GEO_DATA_MODULE =
  /[\\/]traces-geo[\\/](?:dist|src[\\/]basemap[\\/]generated)[\\/](base|extras)-(110|50)m\.(?:js|ts)$/;

/** core's loader of datasets from a URL, with the Arrow and Parquet readers (AGENT-4). */
const DATASET_FILES_MODULE =
  /[\\/](?:core[\\/]dist[\\/](?:load|load-(?:arrow|parquet)-[\w-]+|lz4-[\w-]+)\.js|node_modules[\\/](?:@uwdata[\\/](?:flechette|wk-geojson)|fzstd|hyparquet)[\\/].+)$/;

/** The {@link LAZY_PARTS} entry a module belongs to, if any. */
export function lazyPartOf(moduleId: string): string | undefined {
  if (
    /[\\/]export[\\/](?:dist[\\/]describe-data-[\w-]+\.js|src[\\/]describe-data\.ts)$/.test(
      moduleId,
    )
  )
    return 'headless-map-description-data';
  if (/[\\/]traces-map[\\/](?:dist[\\/]keyboard-[\w-]+\.js|src[\\/]keyboard\.ts)$/.test(moduleId))
    return 'map-keyboard';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]descriptions-[\w-]+\.js|src[\\/]descriptions\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-descriptions';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]density-(?:view|layer)-[\w-]+\.js|src[\\/]density-(?:view|layer)\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-density-view';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]density-pages-[\w-]+\.js|src[\\/]density-pages\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-density-pages';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/](?:scattermap-density|map-frame)-[\w-]+\.js|src[\\/](?:scattermap-density|map-frame)\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-scatter-density';
  if (/[\\/]traces-map[\\/](?:dist[\\/]layers-[\w-]+\.js|src[\\/]layers\.ts)$/.test(moduleId))
    return 'map-layout-layers';
  if (/[\\/]traces-map[\\/](?:dist[\\/]clusters-[\w-]+\.js|src[\\/]clusters\.ts)$/.test(moduleId))
    return 'map-clusters';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]map-overlay-[\w-]+\.js|src[\\/]map-(?:overlay|style)\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-overlay';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]map-export-[\w-]+\.js|src[\\/]map-export\.ts)$/.test(moduleId)
  )
    return 'map-attribution-export';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]map-(?:scatter-details|labels)-[\w-]+\.js|src[\\/]map-(?:scatter-details|labels)\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-scatter-details';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]scattermap-view-[\w-]+\.js|src[\\/]scattermap-view\.ts)$/.test(
      moduleId,
    )
  )
    return 'map-scatter-view';
  if (
    /[\\/]traces-map[\\/](?:dist[\\/]maki-icons-[\w-]+\.js|src[\\/]maki-icons\.ts)$/.test(moduleId)
  )
    return 'map-maki-icons';
  if (TEXT_ENGINE_MODULE.test(moduleId)) return 'text-engine';
  if (DATASET_FILES_MODULE.test(moduleId)) return 'dataset-files';
  if (PDF_EXPORT_MODULE.test(moduleId)) return 'pdf-export';
  if (SVG_EXPORT_MODULE.test(moduleId)) return 'svg-export';
  if (
    /[\\/]runtime[\\/](?:dist[\\/]insights-[\w-]+\.js|src[\\/](?:pipeline|a11y)[\\/]insights\.ts)$/.test(
      moduleId,
    )
  )
    return 'chart-insights';
  if (
    /[\\/]components[\\/](?:dist[\\/]plot-export-status-[\w-]+\.js|src[\\/]modebar[\\/]plot-export-status\.ts)$/.test(
      moduleId,
    )
  )
    return 'modebar-export-status';
  if (
    /[\\/]traces-basic[\\/](?:dist[\\/]pie-view-[\w-]+\.js|src[\\/]pie[\\/]plot\.ts)$/.test(
      moduleId,
    )
  )
    return 'pie-view';
  if (
    /[\\/]runtime[\\/](?:dist[\\/]csv-[\w-]+\.js|src[\\/]export[\\/]csv(?:-loader|-save)?\.ts)$/.test(
      moduleId,
    )
  )
    return 'csv-export';
  if (
    /[\\/]traces-basic[\\/](?:dist[\\/]table-trace-view-[\w-]+\.js|src[\\/]table[\\/](?:table-trace-view|clip|interaction|rows)\.ts)$/.test(
      moduleId,
    )
  )
    return 'table-trace-view';
  if (
    /[\\/]traces-stats[\\/](?:dist[\\/]native-calc(?:-[\w-]+)?\.js|src[\\/]shared[\\/]binned-grid[\\/](?:native-calc|calc|binning)\.ts)$/.test(
      moduleId,
    )
  )
    return 'stats-native-calc';
  if (
    /[\\/]traces-stats[\\/](?:dist[\\/](?:contour-view|level-text)-[\w-]+\.js|src[\\/]shared[\\/](?:contour[\\/]plot|contour-(?:labels|clip)|contour[\\/]level-text)\.ts)$/.test(
      moduleId,
    )
  )
    return 'contour-view';
  if (
    /[\\/]traces-stats[\\/](?:dist[\\/](?:parcoords|parcats)-view-[\w-]+\.js|src[\\/](?:parcoords[\\/](?:plot|interaction|brush|lines|ranges)|parcats[\\/](?:plot|drag))\.ts)$/.test(
      moduleId,
    )
  )
    return 'parallel-view';
  if (
    /[\\/]traces-hier[\\/](?:dist[\\/](?:treemap|sunburst|sankey)-view-[\w-]+\.js|src[\\/](?:shared[\\/]hierarchy-rect[\\/](?:plot|tween)|sunburst[\\/](?:plot|tween)|sankey[\\/](?:plot|drag))\.ts)$/.test(
      moduleId,
    )
  )
    return 'hierarchy-view';
  if (
    /[\\/]traces-finance[\\/](?:dist[\\/]indicator-view-[\w-]+\.js|src[\\/]indicator[\\/](?:plot|layout)\.ts)$/.test(
      moduleId,
    )
  )
    return 'indicator-view';
  // Drawing of carpets and of the ternary axes.
  if (
    /[\\/]traces-sci[\\/](?:dist[\\/](?:carpet|ternary)-view-[\w-]+\.js|src[\\/](?:carpet|ternary)[\\/]plot\.ts)$/.test(
      moduleId,
    )
  )
    return 'sci-view';
  if (
    /[\\/]traces-sci[\\/](?:dist[\\/]smith-view-[\w-]+\.js|src[\\/]smith[\\/]plot\.ts)$/.test(
      moduleId,
    )
  )
    return 'smith-view';
  if (FILL_MODULE.test(moduleId)) return 'fill';
  if (
    /[\\/]traces-finance[\\/](?:dist[\\/]price-stream-[\w-]+\.js|src[\\/]shared[\\/](?:calc-stream|directions)\.ts)$/.test(
      moduleId,
    )
  )
    return 'price-stream';
  if (
    /[/\\]traces-3d[/\\](?:dist[/\\]view-[\w-]+\.js|src[/\\]scatter3d[/\\](?:view|plot-data|clip-view|line-mesh|surface)\.ts)$/.test(
      moduleId,
    )
  )
    return 'scatter3d-view';
  if (CONTROLS_MODULE.test(moduleId)) return 'controls';
  if (COLORBAR_VIEW_MODULE.test(moduleId)) return 'colorbar-view';
  if (LEGEND_VIEW_MODULE.test(moduleId)) return 'legend-view';
  if (MODEBAR_VIEW_MODULE.test(moduleId)) return 'modebar-view';
  if (ANNOTATIONS_VIEW_MODULE.test(moduleId)) return 'annotations-view';
  if (EDIT_CONTROLS_MODULE.test(moduleId)) return 'edit-controls';
  if (ANIMATION_MODULE.test(moduleId)) return 'animation';
  if (PIPELINE_DEBUG_MODULE.test(moduleId)) return 'pipeline-debug';
  if (HOST_TEMPLATE_MODULE.test(moduleId)) return 'host-template';
  if (LOD_MODULE.test(moduleId)) return 'lod';
  if (MARKERS_MODULE.test(moduleId)) return 'markers';
  if (STYLE_MODULE.test(moduleId)) return 'style';
  if (PATTERN_MODULE.test(moduleId)) return 'pattern';
  if (FLOW_MODULE.test(moduleId)) return 'flow';
  if (A11Y_MODULE.test(moduleId)) return 'a11y';
  if (KEYBOARD_MODULE.test(moduleId)) return 'keyboard';
  if (INTERACTIONS_MODULE.test(moduleId)) return 'interactions';
  if (LEGEND_SCROLL_MODULE.test(moduleId)) return 'legend-scroll';
  if (MESH_MODULE.test(moduleId)) return 'mesh';
  if (LINES_MARKERS_3D_MODULE.test(moduleId)) return 'lines-markers-3d';
  if (EXTRUSION_MODULE.test(moduleId)) return 'extrusion';
  if (VIEW3D_MODULE.test(moduleId)) return 'view3d';
  if (GEO_PROJECTIONS_MODULE.test(moduleId)) return 'geo-projections';
  if (GEO_GLOBE_FLOW_MODULE.test(moduleId)) return 'geo-globe-flow';
  if (GEO_GLOBE_ELEVATION_MODULE.test(moduleId)) return 'geo-globe-elevation';
  if (GEO_GLOBE_MODULE.test(moduleId)) return 'geo-globe';
  if (GEO_COUNTRY_NAMES_MODULE.test(moduleId)) return 'geo-country-names';
  const geoData = GEO_DATA_MODULE.exec(moduleId);
  if (geoData) return `geo-${geoData[1]}-${geoData[2]}m`;
  if (TRACE_A11Y_MODULE.test(moduleId)) return 'trace-a11y';
  if (
    /[\\/]render[\\/](?:dist[\\/]cpu-index-preparation\.js|src[\\/]picking[\\/]cpu-index-preparation\.ts)$/.test(
      moduleId,
    )
  )
    return 'cpu-index-preparation';
  if (
    /[\\/]traces-basic[\\/](?:dist[\\/]client-[\w-]+\.js|src[\\/]worker[\\/](?:client|task)\.ts)$/.test(
      moduleId,
    ) ||
    /[\\/]render[\\/](?:dist[\\/]picking\.js|src[\\/]picking[\\/](?:point-index-steps|hilbert)\.ts)$/.test(
      moduleId,
    ) ||
    /[\\/]traces-graph[\\/](?:dist[\\/]spatial-task-[\w-]+\.js|src[\\/]worker[\\/]spatial-task\.ts)$/.test(
      moduleId,
    )
  )
    return 'basic-calc';
  if (
    /[\\/]traces-stats[\\/](?:dist[\\/]client-[\w-]+\.js|src[\\/](?:worker[\\/](?:client|input|task|contour-task|grid-input|grid-task|envelope)|shared[\\/](?:contour[\\/]field-steps|binned-grid[\\/]binning-steps|grid[\\/](?:calc|coordinate|source)-steps|bins-steps|steps|contour-(?:lists|[\w-]+-steps)))\.ts)$/.test(
      moduleId,
    )
  )
    return 'stats-calc';
  if (
    /[\\/]traces-3d[\\/](?:dist[\\/]client-[\w-]+\.js|src[\\/](?:worker[\\/][\w-]+|isosurface[\\/](?:grid-steps|extract-steps)|streamtube[\\/](?:grid-steps|integrate-steps))\.ts)$/.test(
      moduleId,
    )
  )
    return '3d-calc';
  if (GRAPH_LAYOUT_CODE_MODULE.test(moduleId)) return 'graph-layout-code';
  if (GRAPH_LAYOUT_FALLBACK_MODULE.test(moduleId)) return 'graph-layout-fallback';
  if (
    /[\\/]traces-graph[\\/](?:dist[\\/]link-index-client-[\w-]+\.js|src[\\/]worker[\\/]link-index-(?:client|task)\.ts)$/.test(
      moduleId,
    )
  )
    return 'graph-link-index';
  if (GRAPH_LINK_BUNDLING_MODULE.test(moduleId)) return 'graph-link-bundling';
  const face = FONT_MODULE.exec(moduleId)?.[1];
  return face ? `font-${face}` : undefined;
}

/** One entry per published package: the cost of `import … from '<package>'`. */
const PACKAGES: readonly SizeEntry[] = [
  { id: 'core', name: '@mk7s/holochart-core', imports: [{ pkg: 'core' }] },
  {
    id: 'headless-export',
    name: '@mk7s/holochart-export (Node glue only)',
    nodeOnly: true,
    limit: '4 kB',
    imports: [{ pkg: 'export', names: ['createRenderer', 'render', 'describeFigure'] }],
  },
  {
    id: 'export-tools',
    name: '@mk7s/holochart-export (entire Node entry)',
    nodeOnly: true,
    limit: '12.5 kB',
    imports: [{ pkg: 'export' }],
  },
  { id: 'render', name: '@mk7s/holochart-render', imports: [{ pkg: 'render' }] },
  { id: 'runtime', name: '@mk7s/holochart-runtime', imports: [{ pkg: 'runtime' }] },
  { id: 'components', name: '@mk7s/holochart-components', imports: [{ pkg: 'components' }] },
  {
    id: 'traces-basic',
    name: '@mk7s/holochart-traces-basic',
    imports: [{ pkg: 'traces-basic' }],
  },
  {
    id: 'traces-stats',
    name: '@mk7s/holochart-traces-stats',
    imports: [{ pkg: 'traces-stats' }],
  },
  // Report-only (M4): the scientific traces, never in `basic`.
  { id: 'traces-sci', name: '@mk7s/holochart-traces-sci', imports: [{ pkg: 'traces-sci' }] },
  // Report-only (M4 wave 2): the financial traces, never in `basic`.
  {
    id: 'traces-finance',
    name: '@mk7s/holochart-traces-finance',
    imports: [{ pkg: 'traces-finance' }],
  },
  // Report-only (M5 wave 0): the hierarchical and flow traces, never in `basic`.
  {
    id: 'traces-hier',
    name: '@mk7s/holochart-traces-hier',
    imports: [{ pkg: 'traces-hier' }],
  },
  // Report-only (M6 wave 0): the 3D scene and (from wave 1) the 3D traces, never in `basic`.
  { id: 'traces-3d', name: '@mk7s/holochart-traces-3d', imports: [{ pkg: 'traces-3d' }] },
  // Report-only (GEO2): the geo subplot and its traces, with d3-geo and topojson-client; never in
  // `basic` or the full bundle (ADR-026). Its basemap data and the d3-geo-projection projections
  // are lazy chunks, reported with the entry's other lazy code until they get rows of their own.
  { id: 'traces-geo', name: '@mk7s/holochart-traces-geo', imports: [{ pkg: 'traces-geo' }] },
  // Report-only (G1): the graph trace and its layouts; never in `basic` or the full bundle
  // (ADR-029). It has no lazy chunks of its own.
  {
    id: 'traces-graph',
    name: '@mk7s/holochart-traces-graph',
    imports: [{ pkg: 'traces-graph' }],
  },
  // Tile maps: the map traces and the MapLibre subplot glue. MapLibre itself (about 298 kB) is a
  // lazy chunk, loaded when the first map draws. New after C9, so it has a budget.
  {
    id: 'traces-map',
    name: '@mk7s/holochart-traces-map',
    limit: '142 kB',
    imports: [{ pkg: 'traces-map' }],
  },
  { id: 'themes', name: '@mk7s/holochart-themes', imports: [{ pkg: 'themes' }] },
  { id: 'express', name: '@mk7s/holochart-express', imports: [{ pkg: 'express' }] },
  // Report-only (M5 wave 0): every locale module at once; never in `basic` or the full bundle.
  { id: 'locales', name: '@mk7s/holochart-locales', imports: [{ pkg: 'locales' }] },
];

export const SIZE_ENTRIES: readonly SizeEntry[] = [
  {
    id: 'runtime-describe-data',
    name: '@mk7s/holochart-runtime/describe-data (Node description pipeline)',
    nodeOnly: true,
    limit: '3 kB',
    imports: [{ pkg: 'runtime', entry: 'describe-data.js' }],
  },
  {
    id: 'headless-map-description-data-lazy',
    name: 'Browser-free figure description (lazy chunk of headless export)',
    limit: '0.75 kB',
    lazyOf: 'headless-export',
    lazyPart: 'headless-map-description-data',
  },
  {
    id: 'map-keyboard-lazy',
    name: 'Tile-map keyboard stops (lazy chunk of tile maps)',
    limit: '0.8 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-keyboard',
  },
  {
    id: 'map-descriptions-lazy',
    name: 'Tile-map summaries and data tables (lazy chunk of tile maps)',
    limit: '1.25 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-descriptions',
  },
  {
    id: 'map-density-view-lazy',
    name: 'Tile-map density rendering (lazy chunk of tile maps)',
    limit: '3 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-density-view',
  },
  {
    id: 'map-density-pages-lazy',
    name: 'Tile-map density paging (large density traces)',
    limit: '1.5 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-density-pages',
  },
  {
    id: 'map-scatter-density-lazy',
    name: 'Scatter-map marker aggregation by camera view (lazy chunk of tile maps)',
    limit: '1.5 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-scatter-density',
  },
  {
    id: 'map-scatter-details-lazy',
    name: 'Scatter-map label and icon drawing (lazy chunk of tile maps)',
    limit: '13.5 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-scatter-details',
  },
  {
    id: 'map-scatter-view-lazy',
    name: 'Scatter-map trace view (lazy chunk of tile maps)',
    limit: '2.35 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-scatter-view',
  },
  {
    id: 'map-maki-icons-lazy',
    name: 'Maki icon paths (lazy chunk of tile maps)',
    limit: '60 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-maki-icons',
  },
  {
    id: 'map-attribution-export-lazy',
    name: 'Attribution painter (lazy chunk of tile maps)',
    limit: '0.75 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-attribution-export',
  },
  {
    id: 'map-overlay-lazy',
    name: 'MapLibre overlay and basemap style (lazy chunk of tile maps)',
    limit: '2.8 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-overlay',
  },
  {
    id: 'map-layout-layers-lazy',
    name: 'GeoJSON and raster layout layers (lazy chunk of tile maps)',
    limit: '2.1 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-layout-layers',
  },
  {
    id: 'map-clusters-lazy',
    name: 'scattermap marker clusters (lazy chunk of tile maps)',
    limit: '1.7 kB',
    lazyOf: 'traces-map',
    lazyPart: 'map-clusters',
  },
  {
    id: 'scatter3d-view-lazy',
    name: 'scatter3d drawing and axis clipping (lazy chunk of full)',
    limit: '10.25 kB',
    lazyOf: 'full',
    lazyPart: 'scatter3d-view',
  },
  {
    id: 'core-worker',
    limit: '6.6 kB',
    name: 'registry-free core calc helpers (worker subpath)',
    imports: [{ pkg: 'core', entry: 'worker.js' }],
  },
  {
    id: 'pipeline-debug-lazy',
    name: 'pipeline plans and timings (debug-only lazy chunk of full)',
    limit: '0.6 kB',
    lazyOf: 'full',
    lazyPart: 'pipeline-debug',
  },
  {
    id: 'basic-calc-lazy',
    limit: '3.2 kB',
    name: 'scatter interaction worker client and fallback (lazy chunk of full)',
    lazyOf: 'full',
    lazyPart: 'basic-calc',
  },
  {
    id: 'cpu-index-preparation-lazy',
    name: 'generic 2D picker preparation (lazy chunk of full)',
    limit: '1.25 kB',
    lazyOf: 'full',
    lazyPart: 'cpu-index-preparation',
  },
  {
    id: 'basic-calc-worker',
    limit: '6 kB',
    name: 'standalone scatter interaction calc worker',
    file: 'packages/traces-basic/dist/calc-worker.js',
  },
  {
    id: 'basic-script-calc',
    limit: '8.5 kB',
    name: 'script scatter interaction client and fallback (optional ESM module)',
    file: 'packages/holochart/dist/holochart-basic-calc.js',
  },
  {
    id: 'render-picking',
    limit: '5.5 kB',
    name: 'pure cooperative spatial indexing (optional render subpath)',
    imports: [{ pkg: 'render', entry: 'picking.js' }],
  },
  {
    id: 'render-geometry',
    name: 'pure cooperative mesh assembly (optional render subpath)',
    limit: '1.8 kB',
    imports: [{ pkg: 'render', entry: 'geometry.js' }],
  },
  {
    id: 'render-line-append',
    name: 'appending polylines (optional render subpath)',
    limit: '1.5 kB',
    imports: [{ pkg: 'render', entry: 'line-append.js' }],
  },
  {
    id: 'render-line-geometry',
    name: 'CPU line geometry (optional render subpath)',
    limit: '0.9 kB',
    imports: [{ pkg: 'render', entry: 'line-geometry.js' }],
  },
  {
    id: 'render-line-splice',
    name: 'streaming line edits (optional render subpath)',
    limit: '1.5 kB',
    imports: [{ pkg: 'render', entry: 'line-splice.js' }],
  },
  {
    id: 'render-marker-gradient',
    name: 'marker gradients (optional render subpath)',
    limit: '3 kB',
    imports: [{ pkg: 'render', entry: 'marker-gradient.js' }],
  },
  {
    id: 'runtime-worker',
    name: 'runtime calc transport, sliced handler and private input copying (optional subpath)',
    limit: '4.25 kB',
    imports: [{ pkg: 'runtime', entry: 'worker.js' }],
  },
  ...PACKAGES,
  {
    id: '3d-calc-lazy',
    name: '3D worker client and sliced field/mesh fallback (lazy chunk of full)',
    limit: '11 kB',
    lazyOf: 'full',
    lazyPart: '3d-calc',
  },
  {
    id: 'calc-host-lazy',
    name: 'shared calc host and input copier (lazy chunk used by stats and 3D)',
    limit: '4.25 kB',
    lazyOf: 'full',
    lazyPart: 'calc-host',
  },
  {
    id: '3d-calc-worker',
    name: 'standalone 3D calc worker',
    limit: '14.75 kB',
    file: 'packages/traces-3d/dist/calc-worker.js',
  },
  {
    id: '3d-script-calc',
    name: 'script 3D calc client and sliced fallback (optional ESM module)',
    limit: '18 kB',
    file: 'packages/holochart/dist/holochart-3d-calc.js',
  },
  {
    id: 'stats-calc-lazy',
    name: 'histogram/contour worker client and sliced fallback (lazy chunk of full)',
    limit: '15 kB',
    lazyOf: 'full',
    lazyPart: 'stats-calc',
  },
  {
    id: 'stats-native-calc-lazy',
    name: 'native histogram binning (on-demand math)',
    limit: '2 kB',
    lazyOf: 'full',
    lazyPart: 'stats-native-calc',
  },
  {
    id: 'contour-view-lazy',
    name: 'contour drawing and label placement (lazy chunk of full)',
    limit: '5.9 kB',
    lazyOf: 'full',
    lazyPart: 'contour-view',
  },
  {
    id: 'parallel-view-lazy',
    name: 'parallel coordinates/categories drawing and gestures (lazy chunks of full)',
    limit: '6.6 kB',
    lazyOf: 'full',
    lazyPart: 'parallel-view',
  },
  {
    id: 'hierarchy-view-lazy',
    name: 'hierarchy and Sankey drawing/gestures (lazy chunks of full)',
    limit: '10.2 kB',
    lazyOf: 'full',
    lazyPart: 'hierarchy-view',
  },
  {
    id: 'sci-view-lazy',
    name: 'carpet and ternary axes drawing (lazy chunks of full)',
    limit: '3.9 kB',
    lazyOf: 'full',
    lazyPart: 'sci-view',
  },
  {
    id: 'smith-view-lazy',
    name: 'Smith axes drawing (lazy chunk of full)',
    limit: '1.95 kB',
    lazyOf: 'full',
    lazyPart: 'smith-view',
  },
  {
    id: 'indicator-view-lazy',
    name: 'indicator gauge and number layout/drawing (lazy chunk of full)',
    limit: '5 kB',
    lazyOf: 'full',
    lazyPart: 'indicator-view',
  },
  {
    id: 'price-stream-lazy',
    name: 'price append math (first-use chunk of full)',
    limit: '1.1 kB',
    lazyOf: 'full',
    lazyPart: 'price-stream',
  },
  {
    id: 'price-stream-script',
    name: 'script price append math (optional ESM companion)',
    limit: '3.9 kB',
    file: 'packages/holochart/dist/holochart-finance-stream.js',
  },
  {
    id: 'stats-calc-worker',
    name: 'standalone histogram/contour calc worker',
    limit: '22.5 kB',
    file: 'packages/traces-stats/dist/calc-worker.js',
  },

  {
    id: 'stats-script-calc',
    name: 'script stats client, private copying and sliced fallback (optional ESM module)',
    limit: '26.25 kB',
    file: 'packages/holochart/dist/holochart-stats-calc.js',
  },
  {
    // Plan E21.1: `import { createChart, register } from '@mk7s/holochart-runtime';
    // import { scatter } from '@mk7s/holochart-traces-basic'; register(scatter);`
    id: 'partial-core-scatter',
    name: 'partial: core + scatter',
    // Initial chunk only (the text engine is the lazy row below). 90 kB was set before the text
    // engine's weight was known; raised to 165 kB after M1 wave 2, then tightened to measured + ~10%
    // after the E21.5 diet (M2 wave 0: lazy text engine, stripped descriptions; 107.9 kB). Raised to
    // measured + ~10% after M2 wave 1 by decision (area fills, fonts, grid: 129.2 kB), and again after
    // M2 wave 2 (rich text, accessibility, export: 139.0 kB). E21.6 splits the fill code out so
    // scatter without fills doesn't load it. Raised to 157 kB for M5 by decision (M5 wave 1: locales
    // plumbing, style/a11y hooks: 152.1 kB on CI). Raised to 159 kB on 2026-10-11 (ledger in
    // policy.ts: the bug fixes of backlogv2 V2-A3, 155.18 → 157.31 kB locally). Raised to
    // 163.75 kB on 2026-10-19 (ledger: the runtime's DOM layer for traces, ADR-030), and to 164 kB
    // on 2026-12-15 (ledger: linear text parsers, LAND-2).
    limit: '166 kB',
    imports: [
      { pkg: 'runtime', names: ['createChart', 'register'] },
      { pkg: 'traces-basic', names: ['scatter'] },
    ],
  },
  {
    // Plan E21.5: troika-three-text + bidi-js + webgl-sdf-generator + troika-worker-utils, loaded
    // with a dynamic import() on first text use; the same chunk for every entry that has text.
    // Measured 44.2 kB when split out (2026-09-23); budget = measured + ~10%.
    id: 'text-engine-lazy',
    name: 'text engine and Latin starter (lazy chunk of core + scatter)',
    limit: '57 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'text-engine',
  },
  {
    id: 'pdf-export-lazy',
    name: 'PDF export (lazy chunks of core + scatter)',
    limit: '260 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'pdf-export',
  },
  {
    id: 'svg-export-lazy',
    name: 'SVG export (lazy chunks of core + scatter)',
    limit: '9.5 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'svg-export',
  },
  {
    id: 'dataset-files-lazy',
    name: 'Datasets from a URL, with the Arrow and Parquet readers (lazy chunks of core + scatter)',
    limit: '35 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'dataset-files',
  },
  {
    id: 'csv-export-lazy',
    name: 'CSV export (lazy chunk of core + scatter)',
    limit: '2 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'csv-export',
  },
  {
    id: 'chart-insights-lazy',
    name: 'Structured chart insights (lazy chunks of core + scatter)',
    limit: '4 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'chart-insights',
  },
  {
    // Plan E21.6: the fill primitive, earcut and the exact fill-rule code, loaded with a dynamic
    // import() the first time a chart draws a fill (scatter `fill`, stacked areas, shapes,
    // annotation boxes); the same chunk for every entry that draws fills. Measured 8.55 kB when
    // split out (2026-09-24); budget = measured + ~10%.
    id: 'fill-lazy',
    name: 'fill primitive (lazy chunk of core + scatter)',
    limit: '9.4 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'fill',
  },
  {
    // Plan E7.3 / E7.4 (M3 wave 3): transitions, frames and `animate` — the interpolation, easings,
    // frame queue and timing — loaded with a dynamic import() the first time a chart animates
    // (`animate`, `addFrames` / `deleteFrames`, or `react` with a `layout.transition`); the same
    // chunk for every entry with the runtime. Measured 5.81 kB when split out (2026-09-25);
    // budget = measured + ~10%.
    id: 'animation-lazy',
    name: 'animation (lazy chunk of core + scatter)',
    limit: '8 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'animation',
  },
  {
    // Plan E16.2 (M4 wave 0): the min/max pyramid of big scatter lines (100k points or more),
    // loaded with a dynamic import() the first time a chart draws one; the same chunk for every
    // entry with scatter. Measured 2.08 kB when split out (2026-09-27); budget = measured + ~10%.
    id: 'lod-lazy',
    name: 'line level of detail (lazy chunk of core + scatter)',
    limit: '2.3 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'lod',
  },
  {
    // Plan E8.11 (M4 wave 0): custom marker symbols and image sprites — the SVG-path SDF generator,
    // the symbol and image atlases, image and glyph loading and their shader code — loaded with a
    // dynamic import() the first time a custom symbol is registered or a marker image is drawn.
    // Measured 3.55 kB when split out (2026-09-27); budget = measured + ~10%.
    id: 'custom-markers-lazy',
    name: 'custom marker symbols and images (lazy chunk of core + scatter)',
    limit: '3.9 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'markers',
  },
  {
    // Plan E8.10 (M4 wave 2): pattern fills — Plotly's per-item pattern rules (fill modes, default
    // and contrast colors, legend sizes), the pattern shader code injected into the rect, arc and
    // fill shaders, and the pattern attribute writer — loaded with a dynamic import() the first
    // time a chart draws a pattern (`marker.pattern`, `fillpattern`). Measured 2.04 kB when split
    // out (2026-09-27); budget = measured + ~10%.
    id: 'pattern-lazy',
    name: 'pattern fills (lazy chunk of core + scatter)',
    limit: '2.25 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'pattern',
  },
  {
    // Plan E8.5 / E8.6 (M4 wave 0): style rules (compiling and validating `when` / `set`, applying
    // them per point) and style functions, loaded with a dynamic import() the first time a trace
    // has `styleRules` or a function-valued attribute. Budget = measured + ~10% when split out
    // (see the M4 wave 0 report).
    id: 'style-lazy',
    name: 'style rules and functions (lazy chunk of core + scatter)',
    limit: '4 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'style',
  },
  {
    // Plan E17.2 / E17.3 (M5 wave 1): the generated chart summaries (trend analysis, localized
    // sentence templates) and the visible, virtualized data table, loaded with a dynamic import()
    // after a chart's first description (summaries, on by default) or when `config.a11y.dataTable`
    // is `'visible'`; two chunks, summed here. Measured 5.25 kB when split out (2026-09-28);
    // budget = measured + ~10%.
    id: 'a11y-lazy',
    name: 'chart summaries and data table (lazy chunks of core + scatter)',
    limit: '5.8 kB',
    lazyOf: 'partial-core-scatter',
    lazyPart: 'a11y',
  },
  ...fontRows(),
  ...subpathRows(),
  {
    // The future `holochart-basic` CDN variant: runtime, components, and the basic traces.
    id: 'partial-basic',
    name: 'partial: basic (runtime + components + traces-basic + themes)',
    // Initial chunk only. Raised from 150 kB to 200 / 215 kB in M1 (waves 2 and 3), then tightened
    // to measured + ~10% after the E21.5 diet (M2 wave 0: 154.1 kB), then raised to measured + ~10%
    // after M2 wave 1 by decision (pie, shapes, images, themes and colors: 192.9 kB), and again after
    // M2 wave 2 (table, rich text, accessibility, export, timeline: 212.5 kB). M3 wave 2 keeps it:
    // the controls' views load on first use (the row below; 243.5 → 232.2 kB). Raised to 238 kB after
    // M4 wave 0 by decision (style rules, custom markers and line LOD hooks, legend group titles,
    // bar periods: 235.7 kB; their heavy code is in the lazy rows above), and to 242 kB after M4
    // wave 2 by decision (patterns' plumbing, funnel axis defaults, legend parts: 238.6 kB on CI,
    // which measures ~0.3% more than a local macOS run; CI is the reference). Raised to 248 kB for
    // M5 by decision (M5 wave 1: locales, a11y config and summary hooks: ~241.6 kB on CI; wave 2 adds
    // keyboard, touch and focus handling). Raised to 250 kB in ship wave R2 by decision (the shared
    // renderer and GPU capability checks, S2.1 and S2.2: 246.4 → 247.3 kB locally, ~248.0 kB on CI).
    // Raised to 252 kB on 2026-10-11 (ledger in policy.ts: the bug fixes of backlogv2 V2-A3,
    // 248.87 → 250.15 kB locally). Raised to 257.5 kB on 2026-12-18 by decision (CHART-1 minor tick
    // labels: about 257.26 kB on CI).
    limit: '257.5 kB',
    imports: [
      { pkg: 'runtime' },
      { pkg: 'components' },
      { pkg: 'traces-basic' },
      { pkg: 'themes' },
    ],
  },
  {
    id: 'host-template-lazy',
    name: 'automatic colour scheme and CSS variables (lazy chunk of basic)',
    limit: '2.2 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'host-template',
  },
  {
    // Plan E21.6: the views of the update menus, sliders, range selector, range slider and
    // selection outlines (DOM controls and outlines most figures never show), each loaded with a
    // dynamic import() the first time a figure uses that component; one chunk per component,
    // summed here (a figure using all five). Measured 14.49 kB when split out (2026-09-25);
    // budget = measured + ~10%.
    id: 'controls-lazy',
    name: 'controls views (lazy chunks of basic)',
    limit: '16 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'controls',
  },
  {
    id: 'colorbar-view-lazy',
    name: 'colorbar drawing (lazy chunk of basic)',
    limit: '0.75 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'colorbar-view',
  },
  {
    id: 'legend-view-lazy',
    name: 'legend drawing (lazy chunk of basic)',
    limit: '4 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'legend-view',
  },
  {
    id: 'modebar-view-lazy',
    name: 'modebar toolbar (lazy chunk of basic)',
    limit: '7.1 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'modebar-view',
  },
  {
    id: 'annotations-view-lazy',
    name: 'annotation drawing (lazy chunk of basic)',
    limit: '4.7 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'annotations-view',
  },
  {
    id: 'table-trace-view-lazy',
    name: 'table trace drawing, scrolling and column drag (lazy chunk of basic)',
    limit: '8 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'table-trace-view',
  },
  {
    id: 'edit-controls-lazy',
    name: 'figure edit controls (lazy chunk of basic)',
    limit: '3.55 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'edit-controls',
  },
  {
    id: 'pie-view-lazy',
    name: 'Pie drawing (lazy chunk of basic)',
    limit: '6 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'pie-view',
  },
  {
    id: 'modebar-export-status-lazy',
    name: 'Modebar export feedback (lazy chunk of basic)',
    limit: '1 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'modebar-export-status',
  },
  {
    // Plan E6.5 / E17.4 (M5 wave 2): keyboard navigation of the data (loaded on the chart's first
    // focus) and the legend's key targets (loaded with the first legend of an interactive chart);
    // two chunks, summed here. Measured 5.03 kB when split out (2026-09-28); budget = measured +
    // ~10%.
    id: 'keyboard-lazy',
    name: 'keyboard navigation and legend keys (lazy chunks of basic)',
    limit: '5.7 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'keyboard',
  },
  {
    id: 'interactions-lazy',
    name: 'hover, clicks, drags and hover labels (lazy chunk of basic)',
    limit: '15.2 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'interactions',
  },
  {
    // Plan E5.2 (M5 wave 3): scrolling legends — the scrolled content's viewport, the scrollbar,
    // wheel, drag, touch and keyboard scrolling — loaded with a dynamic import() the first time a
    // legend is taller than its `maxheight`. Measured 1.62 kB when split out
    // (2026-09-28); budget = measured + ~10%.
    id: 'legend-scroll-lazy',
    name: 'legend scrolling (lazy chunk of basic)',
    limit: '1.8 kB',
    lazyOf: 'partial-basic',
    lazyPart: 'legend-scroll',
  },
  {
    id: 'full',
    name: '@mk7s/holochart (full, ESM)',
    // Raised from 450 kB to 475 kB for M5 by decision (M5 wave 1: treemap/icicle, Express hierarchy,
    // accessibility, sankey flow: ~451.6 kB on CI), and to 540 kB for M6 by decision (the 3D scene
    // and, from wave 1, the 3D traces are in the full bundle; their heavy render code is in the lazy
    // rows below). CI calibration on 2026-10-09 adds 2 kB of headroom; see the budget ledger.
    limit: '548 kB',
    imports: [{ pkg: 'holochart' }],
  },
  {
    id: 'full-headroom',
    name: 'full ESM retains 3% working room (C9)',
    limit: '531.56 kB',
    file: 'tests/bundle/size/dist/full.js',
  },
  {
    // Plan E13.5c (M5 wave 1): the sankey flow particles (`link.flow`) — the particle primitive,
    // its shaders and the center-line sampling — loaded with a dynamic import() the first time a
    // sankey sets `link.flow`. Measured 3.21 kB when split out (2026-09-28); budget = measured +
    // ~10%.
    id: 'flow-lazy',
    name: 'sankey flow particles (lazy chunk of full)',
    limit: '3.6 kB',
    lazyOf: 'full',
    lazyPart: 'flow',
  },
  {
    // Plan E2.11 / E8.7 / E2.14 (M6 wave 0): the 3D mesh primitive — Plotly's lighting model and
    // shaders, normals with Plotly's epsilons, colorscale intensity, light rigs (`layout.lighting`:
    // shadows, environments), the three.js material types and transparency sorting — loaded with
    // a dynamic import() the first time a 3D scene draws a mesh. Measured 10.6 kB when split out
    // (2026-09-28); budget = measured + ~10%.
    id: 'mesh-lazy',
    name: '3D mesh primitive and lighting (lazy chunk of full)',
    limit: '11.7 kB',
    lazyOf: 'full',
    lazyPart: 'mesh',
  },
  {
    // Plan E14.2 (M6 wave 0, render part of scatter3d): 3D lines (near-plane clipping, joins,
    // dashes, picking), sprite markers with 3D blending and depth sorting, and the lit sphere
    // impostors, loaded with a dynamic import() the first time a 3D trace draws lines or markers.
    // Measured 9.72 kB when split out (2026-09-28); budget = measured + ~10%.
    id: 'lines-markers-3d-lazy',
    name: '3D lines, sprites and spheres (lazy chunk of full)',
    limit: '10.7 kB',
    lazyOf: 'full',
    lazyPart: 'lines-markers-3d',
  },
  {
    // Plan E8.9 / E9.10 (M6 wave 3): the 2.5D view and extrusion — the 2.5D camera (tilt,
    // rotation, perspective, fit), the projector with its stencil clipping and pointer mapping, the
    // prism geometry (rects, sectors, polygons with bevels) and the extrusion primitive with its
    // lights and ray casts — loaded with a dynamic import() the first time a chart enables
    // `layout.view3d` or extrudes a trace (`depth`; then with the mesh chunk). Measured 6.90 kB
    // when split out (2026-09-30); budget = measured + ~10%. Raised with the extruded domain
    // traces (E9.12: pie, treemap, icicle — their camera, sector and tile prisms, projected labels
    // and exact ray casts, +3.45 kB) and cartesian traces (heatmap columns, area slabs): measured
    // 12.51 kB (2026-09-30), budget = measured + ~8%.
    id: 'extrusion-lazy',
    name: '2.5D view and extrusion primitive (lazy chunk of full)',
    limit: '13.5 kB',
    lazyOf: 'full',
    lazyPart: 'extrusion',
  },
  {
    // Plan E8.9 (M6 wave 3): the full bundle's 2.5D view component — projectors on the subplots,
    // their axes, grids and labels drawn in 3D, turning drags — loaded with a dynamic import() the
    // first time a figure enables `layout.view3d`. Measured 2.43 kB when split out (2026-09-30);
    // budget = measured + ~10%.
    id: 'view3d-lazy',
    name: '2.5D view component (lazy chunk of full)',
    limit: '2.7 kB',
    lazyOf: 'full',
    lazyPart: 'view3d',
  },
  {
    // Backlog S2.14: the trace packages' accessibility code — the keyboard stops of the hierarchy,
    // flow, statistical, grid, polar, funnelarea and scatter3d traces, the 3D scenes' view keys
    // (keyboard orbit) and the descriptions of the 3D traces — one chunk per trace package,
    // loaded with a dynamic import() on a chart's first keyboard focus (the 3D chunk also after
    // the first description of a 3D trace); summed here (a figure using every package). The
    // chunks import nothing: their loaders hand them what they need, so they add no shared chunk
    // to an app's bundle. Measured 4.13 kB when split out (2026-10-03); budget = measured + ~10%.
    id: 'trace-a11y-lazy',
    name: 'trace keyboard stops and 3D descriptions (lazy chunks of full)',
    limit: '4.65 kB',
    lazyOf: 'full',
    lazyPart: 'trace-a11y',
  },
  {
    // GEO2–GEO4 (ADR-026): maps are not in the full bundle, so they are measured on their own:
    // `import { createChart, register } from '@mk7s/holochart-runtime'; import { tracesGeo } from
    // '@mk7s/holochart-traces-geo'; register(...tracesGeo);` — the geo subplot, scattergeo and
    // choropleth with d3-geo and topojson-client, on top of the runtime and scatter (which
    // scattergeo draws through). Initial chunk only; what a map loads on demand is in the rows
    // below. Measured 204.79 kB (2026-10-04, with the 3D globe's plumbing: its viewport, camera
    // and matrix, and the loaders of its lazy code), 49.8 kB more than core + scatter; budgets
    // here are the measured size + about 2 %.
    id: 'partial-geo',
    name: 'partial: core + geo',
    limit: '215 kB',
    imports: [
      { pkg: 'runtime', names: ['createChart', 'register'] },
      { pkg: 'traces-geo', names: ['tracesGeo'] },
    ],
  },
  {
    // ADR-026: the 68 projection types d3-geo lacks, with d3-geo-projection, loaded the first time
    // a figure names one.
    id: 'geo-projections-lazy',
    name: 'extra map projections (lazy chunk of core + geo)',
    limit: '13.3 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-projections',
  },
  {
    // GEO8 (ADR-028): what draws a 3D globe (`projection.type: 'globe3d'`): the sphere geometry
    // builders, the base layers as meshes and 3D lines, and the globe views of choropleth
    // (regions, prisms, picking) and scattergeo (arcs), loaded the first time a figure has a
    // globe. It draws with render's mesh, 3D-line and picker chunks, which are counted in their
    // own rows or in the entry's other lazy code.
    id: 'geo-globe-lazy',
    name: '3D globe (lazy chunks of core + geo)',
    limit: '11.9 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-globe',
  },
  {
    id: 'geo-globe-flow-lazy',
    name: '3D globe flow particles (only with line.flow)',
    limit: '2 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-globe-flow',
  },
  {
    id: 'geo-globe-elevation-lazy',
    name: '3D globe prisms (only for elevated choropleths)',
    limit: '1.2 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-globe-elevation',
  },
  {
    // The table behind `locationmode: 'country names'`, loaded the first time a trace uses it.
    id: 'geo-country-names-lazy',
    name: 'country names (lazy chunk of core + geo)',
    limit: '15.8 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-country-names',
  },
  {
    // ADR-024: the basemap, Natural Earth as TopoJSON. A map loads the base chunk of its
    // `resolution`, and the extras chunk when it shows lakes, rivers or subunits.
    id: 'geo-base-110m-lazy',
    name: 'basemap 1:110m, countries and land (lazy chunk of core + geo)',
    limit: '32.1 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-base-110m',
  },
  {
    id: 'geo-extras-110m-lazy',
    name: 'basemap 1:110m, lakes, rivers, subunits (lazy chunk of core + geo)',
    limit: '8.95 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-extras-110m',
  },
  {
    id: 'geo-base-50m-lazy',
    name: 'basemap 1:50m, countries and land (lazy chunk of core + geo)',
    limit: '182.5 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-base-50m',
  },
  {
    id: 'geo-extras-50m-lazy',
    name: 'basemap 1:50m, lakes, rivers, subunits (lazy chunk of core + geo)',
    limit: '107.5 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'geo-extras-50m',
  },
  {
    // Keyboard stops, view keys and descriptions of the geo traces, on first keyboard focus.
    id: 'geo-a11y-lazy',
    name: 'geo keyboard stops and view keys (lazy chunk of core + geo)',
    limit: '0.9 kB',
    lazyOf: 'partial-geo',
    lazyPart: 'trace-a11y',
  },
  {
    // G1 (ADR-029): network graphs are not in the full bundle, so they are measured on their own:
    // `import { createChart, register } from '@mk7s/holochart-runtime'; import { tracesGraph }
    // from '@mk7s/holochart-traces-graph'; register(...tracesGraph);` — the graph trace with its
    // layouts, on top of the runtime and what it takes from traces-basic (scatter's symbols and
    // attributes, the colorscale and per-item legend code). Initial chunk only: the package's
    // one lazy chunk, its keyboard stops, is the row below. Measured 185.59 kB (2026-10-06): the graph trace with the preset,
    // circular and grid layouts is 176.05 kB when registered alone, 21.0 kB more than core +
    // scatter, and the chord trace (G8), which `tracesGraph` has too, adds 9.5 kB. With every
    // arrangement running its layout (G2–G4, G8: force, layered, the three trees, arc, hive) and
    // the trace side of them: 218.54 kB (2026-10-06), 32.95 kB more. With what the pointer does
    // (G5: highlighting, node drags and pins, the path between two nodes) and the descriptions of
    // G10: 226.91 kB (2026-10-06), 8.37 kB more. Budget = measured + about 2 %. With large graphs
    // (G7: a calc that waits for its layout and the view that asks for it and draws it while it
    // settles, level of detail, bundled routes, the link index of hover, patched link geometry
    // while a node is dragged): 233.80 kB (2026-10-06), 6.89 kB more. The client of the layout
    // worker and the bundling themselves are the lazy chunk two rows down. Budget = measured +
    // about 1 %.
    id: 'partial-graph',
    name: 'partial: core + graph',
    limit: '242 kB',
    imports: [
      { pkg: 'runtime', names: ['createChart', 'register'] },
      { pkg: 'traces-graph', names: ['tracesGraph'] },
    ],
  },
  {
    // ADR-030: the decisiontree trace is not in the full bundle and has its own entry,
    // `@mk7s/holochart/decisiontree`, so it is measured on its own: `import { createChart, register }
    // from '@mk7s/holochart-runtime'; import { tracesDecisionTree } from
    // '@mk7s/holochart-traces-graph'; register(...tracesDecisionTree);` — the trace with its
    // DOM cards, the Canvas2D painting for exports and the tidy tree layout it shares with `graph`,
    // without the graph traces. Initial chunk only; the package's keyboard stops are not used by
    // it (its cards are focusable DOM). Measured 117.68 kB (2026-10-19), 46 kB less than core +
    // scatter: no traces-basic. Budget = measured + about 2 %.
    id: 'partial-decisiontree',
    name: 'partial: core + decisiontree',
    limit: '120 kB',
    imports: [
      { pkg: 'runtime', names: ['createChart', 'register'] },
      { pkg: 'traces-graph', names: ['tracesDecisionTree'] },
    ],
  },
  {
    id: 'decisiontree-lazy',
    name: 'decision-tree entry (remaining on-demand chunks)',
    limit: '28.5 kB',
    lazyOf: 'partial-decisiontree',
  },
  {
    // G10: keyboard stops of the graph package (`graph`, `graph3d` and `chord`: one chunk, which
    // imports nothing), loaded on a chart's first keyboard focus: the links at each node, the
    // order of a node's links around it, the tree and rank walks, and the sentences they
    // announce. The descriptions stay in the initial chunk, as in the other 2D trace packages.
    // Measured 3.24 kB (2026-10-06); budget = measured + about 10 %.
    id: 'graph-a11y-lazy',
    name: 'graph keyboard stops (lazy chunk of core + graph)',
    limit: '3.8 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'trace-a11y',
  },
  {
    // G7: client and protocol first loaded when layout or interaction preparation needs a worker.
    // Scheduling limits and the standalone worker retain their original budgets.
    id: 'graph-layout-code-lazy',
    name: 'graph layout worker client (lazy chunk of core + graph)',
    limit: '9 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'graph-layout-code',
  },
  {
    id: 'graph-layout-fallback-lazy',
    name: 'graph main-thread layout fallback (only when a worker is unavailable)',
    limit: '4.5 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'graph-layout-fallback',
  },
  {
    id: 'graph-link-index-lazy',
    name: 'graph link index client (lazy chunk of core + graph)',
    limit: '0.85 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'graph-link-index',
  },
  {
    id: 'graph-link-bundling-lazy',
    name: 'graph link bundling (only with bundled links or layout fallback)',
    limit: '6 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'graph-link-bundling',
  },
  {
    id: 'graph-spatial-helpers-lazy',
    name: 'graph shared spatial/calc helpers (lazy chunk of core + graph)',
    limit: '6 kB',
    lazyOf: 'partial-graph',
    lazyPart: 'basic-calc',
  },
  {
    // G6 (ADR-029): `graph3d` is in the graph package's index but not in `tracesGraph`, so that
    // the row above does not carry the 3D package. It is measured on its own: `import {
    // createChart, register } from '@mk7s/holochart-runtime'; import { tracesGraph3d } from
    // '@mk7s/holochart-traces-graph'; register(...tracesGraph3d);` — the trace with the 3D scene
    // it is drawn in (the scene component: camera, controls, axes, picking, camera motion), the
    // force and layered layouts, and what it shares with the 2D trace (model, styles, hover
    // text, legend). Initial chunk only; render's 3D line, marker and mesh code and the scene's
    // view keys stay lazy chunks, as for every 3D trace. Measured 230.57 kB (2026-10-06), 75.4 kB
    // more than core + scatter. Budget = measured + about 2 %. Raised to 231.75 kB on 2026-10-19
    // (ledger: the runtime's DOM layer for traces, ADR-030).
    id: 'partial-graph3d',
    name: 'partial: core + graph3d',
    limit: '231.75 kB',
    imports: [
      { pkg: 'runtime', names: ['createChart', 'register'] },
      { pkg: 'traces-graph', names: ['tracesGraph3d'] },
    ],
  },
  {
    // G7: the graph layout worker, `dist/layout-worker.js` of the graph package: the built-in
    // layouts and edge bundling behind the worker's message handler, one file with no imports,
    // which a page loads only when it lays a graph out off the main thread (`layoutInWorker`).
    // It is a build of its own, not a chunk of any entry above, so it is measured as the file it
    // is. Measured 29.52 kB (2026-10-06); budget = measured + about 3 %.
    id: 'graph-layout-worker',
    name: 'graph layout worker (dist/layout-worker.js)',
    limit: '35 kB',
    file: 'packages/traces-graph/dist/layout-worker.js',
  },
  {
    id: 'graph-link-index-worker',
    name: 'graph link index worker (dist/link-index-worker.js)',
    limit: '2.2 kB',
    file: 'packages/traces-graph/dist/link-index-worker.js',
  },
  {
    // PL-B1: the classic core with three.js, basic traces, components and themes.
    id: 'iife',
    name: '@mk7s/holochart IIFE core (includes three)',
    limit: '543.5 kB',
    file: 'packages/holochart/dist/holochart.iife.min.js',
  },
  {
    id: 'iife-all',
    name: '@mk7s/holochart all-in-one IIFE',
    limit: '2050 kB',
    file: 'packages/holochart/dist/holochart-all.iife.min.js',
  },
  {
    id: 'iife-stats',
    name: '@mk7s/holochart statistics add-on IIFE',
    limit: '68 kB',
    file: 'packages/holochart/dist/holochart-stats.iife.min.js',
  },
  {
    id: 'iife-sci',
    name: '@mk7s/holochart scientific add-on IIFE',
    limit: '37 kB',
    file: 'packages/holochart/dist/holochart-sci.iife.min.js',
  },
  {
    id: 'iife-carpet',
    name: '@mk7s/holochart carpet add-on IIFE (on demand)',
    limit: '11.5 kB',
    file: 'packages/holochart/dist/holochart-carpet.iife.min.js',
  },
  {
    id: 'iife-contourcarpet',
    name: '@mk7s/holochart carpet contour add-on IIFE (on demand)',
    limit: '5.1 kB',
    file: 'packages/holochart/dist/holochart-contourcarpet.iife.min.js',
  },
  {
    id: 'iife-smith',
    name: '@mk7s/holochart Smith chart add-on IIFE (on demand)',
    limit: '13.4 kB',
    file: 'packages/holochart/dist/holochart-smith.iife.min.js',
  },
  {
    id: 'iife-hier',
    name: '@mk7s/holochart hierarchy add-on IIFE',
    limit: '31.5 kB',
    file: 'packages/holochart/dist/holochart-hier.iife.min.js',
  },
  {
    id: 'iife-finance',
    name: '@mk7s/holochart financial add-on IIFE',
    limit: '27 kB',
    file: 'packages/holochart/dist/holochart-finance.iife.min.js',
  },
  {
    id: 'iife-express',
    name: '@mk7s/holochart Express add-on IIFE',
    limit: '33.5 kB',
    file: 'packages/holochart/dist/holochart-express.iife.min.js',
  },
  {
    id: 'iife-graph',
    name: '@mk7s/holochart network graph add-on IIFE (on demand)',
    limit: '109 kB',
    file: 'packages/holochart/dist/holochart-graph.iife.min.js',
  },
  {
    id: 'iife-graph3d',
    name: '@mk7s/holochart 3D graph add-on IIFE (on demand)',
    limit: '39.5 kB',
    file: 'packages/holochart/dist/holochart-graph3d.iife.min.js',
  },
  {
    id: 'iife-map',
    name: '@mk7s/holochart tile-map add-on IIFE, without MapLibre (on demand)',
    limit: '23 kB',
    file: 'packages/holochart/dist/holochart-map.iife.min.js',
  },
  {
    id: 'iife-map-icons',
    name: '@mk7s/holochart tile-map Maki icons (on demand)',
    limit: '58 kB',
    file: 'packages/holochart/dist/holochart-map-icons.js',
  },
  {
    id: 'iife-map-clusters',
    name: '@mk7s/holochart tile-map marker clusters (on demand)',
    limit: '1.7 kB',
    file: 'packages/holochart/dist/holochart-map-clusters.js',
  },
  {
    id: 'iife-map-layers',
    name: '@mk7s/holochart tile-map layout layers (on demand)',
    limit: '2.1 kB',
    file: 'packages/holochart/dist/holochart-map-layers.js',
  },
  {
    id: 'iife-maplibre',
    name: '@mk7s/holochart MapLibre for the tile-map add-on (on demand)',
    limit: '280 kB',
    file: 'packages/holochart/dist/maplibre/maplibre-gl.mjs',
  },
  {
    id: 'iife-maplibre-worker',
    name: '@mk7s/holochart MapLibre worker for the tile-map add-on (on demand)',
    limit: '150 kB',
    file: 'packages/holochart/dist/maplibre/maplibre-gl-worker.mjs',
  },
  {
    // M6: the 3D add-on of the script-tag build, loaded after the IIFE above: the 3D package and
    // render's 3D chunks (inlined), and native Three.js light and material constructors. Shared
    // Three.js classes, runtime and render come from the main script. Measured 30.9 kB when split
    // out (2026-09-29); 73.6 kB with M6 wave 1's
    // traces (scatter3d, surface, mesh3d, cone), 3D hover and camera motion (2026-09-30, local);
    // 96.7 kB with M6 wave 2's streamtube, isosurface, volume (incl. ray marching), bar3d and 3D
    // tubes/ribbons (2026-09-30, local); budget raised to 105 kB for wave 3 by owner decision.
    // 110.5 kB with M6 wave 3's 2.5D view and extrusion (depth on 7 traces), including the 2.5D
    // view component's view, which the 2D script no longer carries (2026-09-30, local); budget
    // raised to 115 kB by owner decision.
    id: 'iife-3d',
    name: '@mk7s/holochart 3D add-on IIFE (after the IIFE)',
    limit: '121 kB',
    file: 'packages/holochart/dist/holochart-3d.iife.min.js',
  },
  {
    // ADR-026: the geo add-on of the script-tag build, loaded after the IIFE above: the geo package
    // with its lazy code inlined (extra projections, country names, the globe) and the 1:110m
    // basemap, using the main script's three.js, runtime and render. The 1:50m data is two JSON
    // files next to it, fetched on demand (the same data as the ESM 1:50m rows above). Measured
    // 136.09 kB (2026-12-08, local).
    id: 'iife-geo',
    name: '@mk7s/holochart geo add-on IIFE (after the IIFE)',
    limit: '140 kB',
    file: 'packages/holochart/dist/holochart-geo.iife.min.js',
  },
  {
    id: 'iife-share',
    name: '@mk7s/holochart Share companion IIFE (on demand)',
    limit: '24.25 kB',
    file: 'packages/holochart/dist/holochart-share.iife.min.js',
  },
  {
    id: 'iife-raster-export',
    name: '@mk7s/holochart raster export companion IIFE (on demand)',
    limit: '3 kB',
    file: 'packages/holochart/dist/holochart-raster.iife.min.js',
  },
  {
    id: 'iife-selection',
    name: '@mk7s/holochart selection editing companion IIFE (on demand)',
    limit: '4 kB',
    file: 'packages/holochart/dist/holochart-selection.iife.min.js',
  },
  {
    id: 'iife-colorbar',
    name: '@mk7s/holochart colorbar companion IIFE (on demand)',
    limit: '2.05 kB',
    file: 'packages/holochart/dist/holochart-colorbar.iife.min.js',
  },
  {
    id: 'iife-legend',
    name: '@mk7s/holochart legend companion IIFE (on demand)',
    limit: '10.1 kB',
    file: 'packages/holochart/dist/holochart-legend.iife.min.js',
  },
  {
    id: 'element-esm',
    name: '@mk7s/holochart/element ESM entry code (plus `/auto`)',
    limit: '2 kB',
    file: 'packages/holochart/dist/element.js',
  },
  {
    id: 'link-esm',
    name: '@mk7s/holochart/link ESM entry',
    limit: '2.25 kB',
    file: 'packages/holochart/dist/link.js',
  },
  {
    id: 'iife-element',
    name: '@mk7s/holochart custom element add-on IIFE',
    limit: '1.5 kB',
    file: 'packages/holochart/dist/holochart-element.iife.min.js',
  },
  {
    id: 'element-startup-esm',
    name: '@mk7s/holochart/element startup (on demand)',
    limit: '1 kB',
    file: 'packages/holochart/dist/element-startup.js',
  },
  {
    id: 'element-startup-classic',
    name: '@mk7s/holochart classic custom element startup (on demand)',
    limit: '1 kB',
    file: 'packages/holochart/dist/holochart-element-startup.js',
  },
  {
    id: 'iife-objects',
    name: '@mk7s/holochart data-anchored objects companion IIFE (on demand)',
    limit: '5 kB',
    file: 'packages/holochart/dist/holochart-objects.iife.min.js',
  },
  {
    id: 'iife-controls',
    name: '@mk7s/holochart menu, slider and range control companion IIFE (on demand)',
    limit: '19.25 kB',
    file: 'packages/holochart/dist/holochart-controls.iife.min.js',
  },
  {
    id: 'iife-density',
    name: '@mk7s/holochart marker density companion IIFE (on demand)',
    limit: '11 kB',
    file: 'packages/holochart/dist/holochart-density.iife.min.js',
  },
  {
    id: 'iife-animation',
    name: '@mk7s/holochart animation companion IIFE (on demand)',
    limit: '8 kB',
    file: 'packages/holochart/dist/holochart-animation.iife.min.js',
  },
  {
    id: 'iife-datasets',
    name: '@mk7s/holochart companion IIFE that loads datasets from a URL (on demand)',
    limit: '35 kB',
    file: 'packages/holochart/dist/holochart-datasets.iife.min.js',
  },
  {
    id: 'iife-editing',
    name: '@mk7s/holochart text editing companion IIFE (on demand)',
    limit: '5.25 kB',
    file: 'packages/holochart/dist/holochart-editing.iife.min.js',
  },
  {
    id: 'iife-svg-export',
    name: '@mk7s/holochart SVG export companion (on demand)',
    limit: '9.3 kB',
    file: 'packages/holochart/dist/holochart-svg-export.js',
  },
  {
    id: 'iife-pptx-export',
    name: '@mk7s/holochart PowerPoint export (on demand)',
    limit: '10 kB',
    file: 'packages/holochart/dist/holochart-pptx-export.js',
  },
  {
    id: 'iife-slides',
    name: '@mk7s/holochart slide export companion IIFE (on demand)',
    limit: '3 kB',
    file: 'packages/holochart/dist/holochart-slides.iife.min.js',
  },
  {
    id: 'iife-a11y',
    name: '@mk7s/holochart description and table companion IIFE (on demand)',
    limit: '7 kB',
    file: 'packages/holochart/dist/holochart-a11y.iife.min.js',
  },
  {
    id: 'iife-keyboard',
    name: '@mk7s/holochart trace keyboard companion IIFE (on demand)',
    limit: '3.1 kB',
    file: 'packages/holochart/dist/holochart-keyboard.iife.min.js',
  },
  {
    id: 'iife-table',
    name: '@mk7s/holochart table trace renderer companion IIFE (on demand)',
    limit: '8.5 kB',
    file: 'packages/holochart/dist/holochart-table.iife.min.js',
  },
  {
    id: 'iife-sankey',
    name: '@mk7s/holochart Sankey trace renderer companion IIFE (on demand)',
    limit: '8.5 kB',
    file: 'packages/holochart/dist/holochart-sankey.iife.min.js',
  },
  {
    id: 'iife-presentation',
    name: '@mk7s/holochart presentation effects companion IIFE (on demand)',
    limit: '3.75 kB',
    file: 'packages/holochart/dist/holochart-presentation.iife.min.js',
  },
  {
    id: 'headless-optional-traces',
    name: 'Optional trace add-on for headless export (on demand)',
    limit: '135 kB',
    file: 'packages/export/dist/browser/holochart-headless-optional.iife.min.js',
  },
  {
    id: 'headless-graph-layout-worker',
    name: 'Headless export graph layout worker',
    limit: '35 kB',
    file: 'packages/export/dist/browser/holochart-headless-graph-layout-worker.js',
  },
  {
    id: 'headless-graph-link-index-worker',
    name: 'Headless export graph link index worker',
    limit: '2.2 kB',
    file: 'packages/export/dist/browser/holochart-headless-graph-link-index-worker.js',
  },
  {
    id: 'headless-tile-map',
    name: 'Tile-map add-on for headless export (on demand)',
    limit: '83 kB',
    file: 'packages/export/dist/browser/holochart-headless-map.iife.min.js',
  },
  {
    id: 'headless-map-maki',
    name: 'Maki icon paths (headless tile maps, on demand)',
    limit: '60 kB',
    file: 'packages/export/dist/browser/holochart-headless-map-maki.js',
  },
  {
    id: 'headless-maplibre-entry',
    name: 'Headless MapLibre browser module',
    limit: '278 kB',
    file: 'packages/export/dist/browser/maplibre-gl.mjs',
  },
  {
    id: 'headless-maplibre-worker',
    name: 'Headless MapLibre worker module',
    limit: '148 kB',
    file: 'packages/export/dist/browser/maplibre-gl-worker.mjs',
  },
  {
    id: 'headless-maplibre-css',
    name: 'Headless MapLibre stylesheet',
    limit: '11 kB',
    file: 'packages/export/dist/browser/maplibre-gl.css',
  },
  {
    id: 'headless-map-raster',
    name: 'Headless tile-map raster exporter',
    limit: '3.25 kB',
    file: 'packages/export/dist/browser/holochart-raster.iife.min.js',
  },
  {
    id: 'headless-map-svg',
    name: 'Headless tile-map SVG exporter',
    limit: '9.75 kB',
    file: 'packages/export/dist/browser/holochart-svg-export.js',
  },
  {
    id: 'mcp',
    name: '@mk7s/holochart-mcp (Node glue only)',
    limit: '7.5 kB',
    nodeOnly: true,
    imports: [{ pkg: 'mcp' }],
  },
];

/**
 * `@mk7s/holochart/core` (the chart API with axes, titles and the modebar, no trace; its other parts
 * load on demand)
 * and, for every trace type the full bundle registers, `/core` with that type's entry
 * (`import '@mk7s/holochart/<type>'`), from the entry manifest `tools/schema-gen` writes from
 * the full bundle's registry. `/core` alone and with `/scatter`, the
 * smallest chart, are gated; the others are measured and reported.
 */
function subpathRows(): SizeEntry[] {
  const core: EntryImport = { pkg: 'holochart', entry: 'core.js', names: ['createChart'] };
  return [
    {
      id: 'subpath-core',
      name: '@mk7s/holochart/core (no trace)',
      limit: '146 kB',
      imports: [core],
      initialOnly: true,
    },
    ...bundleEntries.types.map(({ type }) => ({
      id: `subpath-${type}`,
      name: `@mk7s/holochart/core + /${type}`,
      ...(type === 'scatter' && { limit: '175 kB' }),
      imports: [core, { pkg: 'holochart', entry: `traces/${type}.js`, sideEffect: true }],
      initialOnly: true,
    })),
    {
      // Every trace type is a lazy chunk; a chart adds its own type's to this.
      id: 'subpath-auto',
      name: '@mk7s/holochart/auto (before any figure)',
      limit: '172.5 kB',
      imports: [{ pkg: 'holochart', entry: 'auto.js', names: ['createChart'] }],
      initialOnly: true,
    },
    {
      id: 'subpath-validate',
      name: '@mk7s/holochart/core + /validate',
      imports: [core, { pkg: 'holochart', entry: 'validate.js', names: ['validate'] }],
      initialOnly: true,
    },
  ];
}

/**
 * Plan E2.18: the built-in default font (TeX Gyre Heros), one lazy chunk per face, loaded the first
 * time text needs that face (a chart with plain text loads only the regular face; charts without
 * text load none). The same chunks for every entry that has text. Each face is a base64 `data:`
 * URL of a ~135 kB OTF file: about 85 kB min+gz. Measured 2026-09-23; budget = measured + ~10%.
 */
function fontRows(): SizeEntry[] {
  const faces = [
    ['regular', 'regular', '95 kB'],
    ['bold', 'bold', '95 kB'],
    ['italic', 'italic', '98 kB'],
    ['bolditalic', 'bold italic', '95 kB'],
  ] as const;
  return faces.map(([face, label, limit]) => ({
    id: `font-${face}-lazy`,
    name: `default font, ${label} face (lazy chunk of core + scatter)`,
    limit,
    lazyOf: 'partial-core-scatter',
    lazyPart: `font-${face}`,
  }));
}

/**
 * Lazy chunks of an entry, concatenated (written by bundle.ts only when there are any): the rest
 * of its lazy code, or one of its {@link LAZY_PARTS}.
 */
export function lazyFile(id: string, part?: string): string {
  return path.join(OUT_DIR, part ? `${id}.lazy.${part}.js` : `${id}.lazy.js`);
}

/** Path of the file size-limit measures for an entry, relative to the repo root. */
export function measuredFile(entry: SizeEntry): string {
  if (entry.lazyOf) return path.relative(ROOT, lazyFile(entry.lazyOf, entry.lazyPart));
  return entry.file ?? path.relative(ROOT, path.join(OUT_DIR, `${entry.id}.js`));
}

/** Written by bundle.ts next to the bundles: how each entry was actually built. */
export const MANIFEST = path.join(OUT_DIR, 'manifest.json');

export interface ManifestEntry {
  id: string;
  /** Set when wanted named exports don't exist yet and the entry fell back to `export *`. */
  note?: string;
  /** Set when the entry has lazy chunks (in `lazyFile(id)`): how many, and which packages. */
  lazy?: { chunks: number; packages: string[] };
  /** Lazy chunks measured on their own (in `lazyFile(id, part)`): chunk count per part. */
  lazyParts?: Record<string, number>;
}
