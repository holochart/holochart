/**
 * Bundle-size budget policy (plan risk R9, backlog S2.16). Budgets used to be raised case by case,
 * each time "by decision"; the policy makes a raise cost a written cause and gives the full ESM
 * bundle a ceiling no raise may cross. See docs/release/bundle-size.md ("Budget policy").
 *
 * 1. **A budget only changes with a ledger line.** {@link BUDGETS_AT_ADOPTION} is every budget
 *    when the policy began; {@link BUDGET_CHANGES} is the append-only ledger since. An entry's
 *    `limit` in `entries.ts` must be its adopted budget, or the `to` of its latest ledger line.
 * 2. **A ledger line names its cause**: what grew (features, dependencies), by how much, and why
 *    it could not load lazily or be trimmed instead. "By decision" is not a cause.
 * 3. **The full ESM bundle has a hard ceiling**, {@link FULL_ESM_CEILING_KB}: its budget can be
 *    raised up to the ceiling, never past it. At the ceiling, new code goes into a lazy chunk or
 *    an add-on package, or something else gets smaller first.
 *
 * {@link checkBudgetPolicy} enforces 1–3; it runs in `pnpm test` (`policy.test.ts`) and before
 * size-limit in `pnpm size` (`.size-limit.ts`).
 */
import type { SizeEntry } from './entries.ts';

/** Id of the full ESM bundle's entry. */
export const FULL_ESM_ID = 'full';

/**
 * Hard ceiling of the full ESM bundle's initial chunk (min + gzip, without three), in kB. Set in
 * ship wave R3 at the M6 budget (540 kB) plus 20 kB. Changing it takes an ADR, not a ledger line.
 */
export const FULL_ESM_CEILING_KB = 560;

/** One change of a budget. */
export interface BudgetChange {
  /** `SizeEntry.id`. */
  readonly id: string;
  /** The budget before, e.g. `'540 kB'`; `'new'` for an entry added after the policy began. */
  readonly from: string;
  /** The budget after: what `entries.ts` must say; `'removed'` when the entry is gone. */
  readonly to: string;
  /** ISO date of the change. */
  readonly date: string;
  /** What grew, by how much (measured kB before and after), and why it is not lazy or trimmed. */
  readonly cause: string;
}

/** Every budget when the policy was adopted (ship wave R3, 2026-10-03). Never edited again. */
export const BUDGETS_AT_ADOPTION: Readonly<Record<string, string>> = {
  'partial-core-scatter': '157 kB',
  'text-engine-lazy': '49 kB',
  'fill-lazy': '9.4 kB',
  'animation-lazy': '6.4 kB',
  'lod-lazy': '2.3 kB',
  'custom-markers-lazy': '3.9 kB',
  'pattern-lazy': '2.25 kB',
  'style-lazy': '4 kB',
  'a11y-lazy': '5.8 kB',
  'font-regular-lazy': '95 kB',
  'font-bold-lazy': '95 kB',
  'font-italic-lazy': '98 kB',
  'font-bolditalic-lazy': '95 kB',
  'partial-basic': '250 kB',
  'controls-lazy': '16 kB',
  'keyboard-lazy': '5.5 kB',
  'legend-scroll-lazy': '1.8 kB',
  [FULL_ESM_ID]: '540 kB',
  'flow-lazy': '3.6 kB',
  'mesh-lazy': '11.7 kB',
  'lines-markers-3d-lazy': '10.7 kB',
  'extrusion-lazy': '13.5 kB',
  'view3d-lazy': '2.7 kB',
  iife: '690 kB',
  'iife-3d': '115 kB',
};

/**
 * The ledger: one line per budget change since adoption, oldest first. Append only. A line reads
 * like `{ id: 'full', from: '540 kB', to: '548 kB', date: '2026-11-02', cause: 'SVG export
 * (S3.4): the 2D scene walker cannot load lazily because … ; 536.1 → 545.3 kB on CI' }`.
 */
export const BUDGET_CHANGES: readonly BudgetChange[] = [
  {
    id: 'decisiontree-lazy',
    from: 'new',
    to: '28 kB',
    date: '2026-12-08',
    cause:
      'BW-24 loads decision-tree cards at first draw and keeps their Canvas2D painter on demand for export. The initial decision-tree entry fell from 120.10 to 112.90 kB. The remaining on-demand chunks, including those renderers and runtime helpers not already measured separately, total about 26.4 kB gzipped. Their new 28 kB gate leaves all existing budgets unchanged.',
  },
  {
    id: 'headless-export',
    from: 'new',
    to: '4 kB',
    date: '2026-12-06',
    cause:
      'D3 adds a Node-only wrapper around the existing browser exporters (about 2.2 kB minified plus gzip). The 4 kB gate measures the importable glue, not Playwright, its managed Chromium, or the existing browser assets. The browser bundle does not import the Node package.',
  },
  {
    id: 'price-stream-lazy',
    from: 'new',
    to: '1.1 kB',
    date: '2026-10-12',
    cause:
      'C5 candlestick/OHLC append math is loaded on first streaming use, leaving ordinary calc synchronous. Measured 1.004 kB minified plus level-9 gzip in the full ESM build; the 1.1 kB gate charges this optional math separately. Warm calls are synchronous and cancellation is checked before buffer mutation. Initial full and main-script budgets remain unchanged.',
  },
  {
    id: 'price-stream-script',
    from: 'new',
    to: '3.9 kB',
    date: '2026-10-12',
    cause:
      'C5 classic-script price appends fetch a standalone ESM math companion beside the main script. Measured 3.641 kB minified plus level-9 gzip, including private core conversion and slot helpers; linearExtremes uses the existing Holochart global. The 3.9 kB gate charges the shipped asset, not an unbundled source file. Script asset URL capture is shared with the existing font loader. The main 700 kB cap is unchanged.',
  },
  {
    id: 'trace-a11y-lazy',
    from: 'new',
    to: '4.6 kB',
    date: '2026-10-03',
    cause:
      'Keyboard stops and 3D descriptions of the trace packages (S2.14), as lazy chunks of the full bundle loaded on first keyboard focus or description: 4.19 kB measured. With ordinary imports the same code added 4.18 kB to the full initial chunk, which had 2.4 kB of room.',
  },
  {
    id: 'partial-geo',
    from: 'new',
    to: '209 kB',
    date: '2026-10-04',
    cause:
      "The geo package (GEO2–GEO8, ADR-026): the geo subplot, scattergeo and choropleth with d3-geo and topojson-client, registered on the runtime: 204.79 kB measured locally, 49.8 kB more than core + scatter. It is its own entry because the full bundle does not import the package; the full bundle stayed at 534.76 kB. Of it, 4.6 kB is what a 3D globe needs up front (its viewport, camera and matrix, and the loaders of its lazy code); the globe's drawing is the 'geo-globe-lazy' row.",
  },
  {
    id: 'geo-globe-lazy',
    from: 'new',
    to: '11.9 kB',
    date: '2026-10-04',
    cause:
      "The 3D globe (GEO8, ADR-028), 'globe3d': sphere meshes, 3D lines, lifted arcs, prisms and their picking, as lazy chunks loaded when a figure has a globe: 11.61 kB measured locally. With ordinary imports the same code added 10 kB to the initial chunk of every map.",
  },
  {
    id: 'geo-projections-lazy',
    from: 'new',
    to: '13.3 kB',
    date: '2026-10-04',
    cause:
      'The 68 Plotly projection types that need d3-geo-projection (ADR-026), as one lazy chunk loaded when a figure names one: 12.98 kB measured locally.',
  },
  {
    id: 'geo-country-names-lazy',
    from: 'new',
    to: '15.8 kB',
    date: '2026-10-04',
    cause:
      "The country-name table of locationmode 'country names' (GEO3, GEO4), ported from country-iso-search, as a lazy chunk loaded on first use: 15.44 kB measured locally.",
  },
  {
    id: 'geo-base-110m-lazy',
    from: 'new',
    to: '32.1 kB',
    date: '2026-10-04',
    cause:
      'Basemap data (ADR-024): Natural Earth 1:110m countries and land as TopoJSON on a 1e4 grid, a lazy chunk loaded by a map at resolution 110: 31.33 kB measured locally.',
  },
  {
    id: 'geo-extras-110m-lazy',
    from: 'new',
    to: '8.95 kB',
    date: '2026-10-04',
    cause:
      'Basemap data (ADR-024): Natural Earth 1:110m lakes, rivers and US states, a lazy chunk loaded when a map shows them: 8.71 kB measured locally.',
  },
  {
    id: 'geo-base-50m-lazy',
    from: 'new',
    to: '182.5 kB',
    date: '2026-10-04',
    cause:
      'Basemap data (ADR-024): Natural Earth 1:50m countries and land as TopoJSON on a 2e4 grid, a lazy chunk loaded by a map at resolution 50: 178.32 kB measured locally. The 1e4 grid of the ADR target would be 148.9 kB but drops three small countries.',
  },
  {
    id: 'geo-extras-50m-lazy',
    from: 'new',
    to: '107.5 kB',
    date: '2026-10-04',
    cause:
      'Basemap data (ADR-024): Natural Earth 1:50m lakes, rivers and the subunits of four countries, a lazy chunk loaded when a map at resolution 50 shows them: 105.03 kB measured locally.',
  },
  {
    id: 'geo-a11y-lazy',
    from: 'new',
    to: '0.9 kB',
    date: '2026-10-04',
    cause:
      'Keyboard stops, view keys and descriptions of scattergeo and choropleth (GEO6), as a lazy chunk loaded on first keyboard focus: 0.82 kB measured locally.',
  },
  {
    id: 'partial-graph',
    from: 'new',
    to: '190 kB',
    date: '2026-10-06',
    cause:
      'The graph package (G1, ADR-029), registered on the runtime (`tracesGraph`): 185.59 kB measured locally. The graph trace with its preset, circular and grid layouts is 176.05 kB when registered alone, 20.99 kB more than core + scatter (155.06 kB); the chord trace (G8) in the same package adds 9.54 kB. It is its own entry because the full bundle does not import the package; the full bundle measured 534.86 kB with it in the workspace. The package has no lazy chunks of its own.',
  },
  {
    id: 'graph-layout-worker',
    from: 'new',
    to: '30.5 kB',
    date: '2026-10-06',
    cause:
      'The graph layout worker (G7), `dist/layout-worker.js` of the graph package: every built-in layout (force, layered, the trees, arc, hive, circular, grid, preset), edge bundling and the message handler, as one minified file without imports that an app can also host itself: 29.52 kB measured locally. A page loads it only when it lays a graph out off the main thread, so it is no part of any entry: the layouts are in the graph entries already, for calc on the main thread, and the worker has to carry its own copy because it shares no chunk with the page.',
  },
  {
    id: 'partial-graph3d',
    from: 'new',
    to: '236 kB',
    date: '2026-10-06',
    cause:
      'The graph3d trace (G6, ADR-029) registered on the runtime with the 3D scene it is drawn in (`tracesGraph3d`): 230.57 kB measured locally, 75.43 kB more than core + scatter (155.14 kB). It is its own entry because `tracesGraph` leaves graph3d out, so that an app with 2D graphs bundles no module of the 3D package (tests/bundle/esm-graph-no-3d.spec.ts); the full bundle does not import the graph package at all. Most of the difference is the scene (its component, camera and controls, axes, picking and camera motion) and the graph model, styles and layouts shared with the 2D trace. The 3D line, marker and mesh primitives and the scene view keys are lazy chunks, as for every 3D trace (9.84 kB, 10.74 kB and 1.56 kB here).',
  },
  {
    id: 'partial-graph',
    from: '190 kB',
    to: '223 kB',
    date: '2026-10-06',
    cause:
      'Every arrangement of the graph trace now runs its layout (G2, G3, G4, G8): 218.54 kB measured locally, 32.95 kB more than with the preset, circular and grid layouts alone (185.59 kB). The layouts are 25.6 kB of it when bundled by themselves: layered 11.8 kB, force 7.3 kB (springs and ForceAtlas2 on one Barnes–Hut tree), the tidy, radial and dendrogram trees 5.0 kB together, arc 1.35 kB and hive 1.3 kB. The rest, about 7 kB, is the trace side: the option containers and their mapping, routed and secondary links, cluster and guide titles, turned labels, the simulate animation and the fold tween. They are not lazy chunks because calc is synchronous (ADR-029): a layout that loaded on demand would need a pending state and a second pass for every figure, and an app that draws no graph does not load the package at all.',
  },
  {
    id: 'graph-a11y-lazy',
    from: 'new',
    to: '3.6 kB',
    date: '2026-10-06',
    cause:
      "Keyboard stops of graph, graph3d and chord (G10), as one lazy chunk of the graph package loaded on first keyboard focus: 3.24 kB measured locally. It replaces the chord trace's own chunk (0.47 kB, not a row) and the node stops that graph and graph3d had in their initial chunks, and adds navigation along links: the links at each node in order around it, tree and rank walks, and their announcements. The descriptions (summary and edge list) are not in it: they stay in the initial chunk as in the other 2D trace packages, where they add 1.39 kB to core + graph and 1.58 kB to core + graph3d.",
  },
  {
    id: 'partial-graph',
    from: '223 kB',
    to: '231 kB',
    date: '2026-10-06',
    cause:
      'What the pointer does to a graph (G5): 226.91 kB measured locally, 8.37 kB more than before (218.54 kB). About 7 kB of it is G5, by module when minified alone: the pointer state of a view, with the glide to the calc a drag leaves and the simulation a drag runs under `force.simulate`, 2.8 kB; what a hover and a path emphasize, with the reading of the `highlight` attributes and `graphPath`, 1.5 kB; adjacency, neighbourhoods and shortest paths (breadth first and Dijkstra), 1.3 kB; the drag gesture and the restyles it writes, 1.3 kB; the force layout that goes on from a picture (`force.start`), 0.7 kB; the rest is in the view, the styles and hover. The other 1.4 kB is the descriptions of G10 (see graph-a11y-lazy). It is not a lazy chunk: the highlight answers the first move of the pointer and calc reads `force.start`, both synchronously; the drag alone (about 4 kB) could be loaded on the first press on a node if this entry has to shrink.',
  },
  {
    id: 'partial-graph',
    from: '231 kB',
    to: '236 kB',
    date: '2026-10-06',
    cause:
      'Large graphs (G7): 233.80 kB measured locally, 6.89 kB more than before (226.91 kB). What grew is what has to answer at once, by module when minified alone: the view side that asks for a layout, draws the positions the worker reports and holds `chart.ready`, 1.55 kB; what a calc waits for, the rule for `worker` and the answers that are kept, 1.36 kB; the level of detail, measured and applied on every zoom, 1.35 kB; the spatial index of the links for hover, 1.05 kB; the rest, about 1.5 kB, is in calc (the stand-in placement, the plan of the bundling), the view, the link geometry patched while a node is dragged and the three attributes. The code a figure only needs when a layout really runs off the main thread or links are bundled is not in it: the client of the layout worker, its fallback handler, the protocol and both bundling methods are a lazy chunk (graph-layout-code-lazy, 8.24 kB). The entry also exports them for apps that call `layoutInWorker` or `bundleLinks` themselves, so the package build makes the lazy chunk from copies of those modules (packages/traces-graph/tsdown.config.ts): with one copy, static in the entry, this row measured 241.43 kB. Still not lazy, and next if the entry has to shrink: the view side of the stream (1.55 kB, by loading it with the first calc that waits) and the drag (about 4 kB).',
  },
  {
    id: 'graph-layout-code-lazy',
    from: 'new',
    to: '8.7 kB',
    date: '2026-10-06',
    cause:
      'The layout code a `graph` trace loads on demand (G7), as one lazy chunk of the graph package: 8.24 kB measured locally. The client of the layout worker (requests, owners, cancelling, the start of the worker and what happens without one), the handler it runs on the main thread in slices when no worker can be started, the protocol that carries graphs and results between threads, and hierarchical and force-directed link bundling. It imports the layouts from the initial chunk, which calc needs anyway. Loaded the first time a layout runs off the main thread (`worker`) or links are bundled (`link.bundle`); a figure with neither, which is the default, never loads it.',
  },
  {
    id: 'keyboard-lazy',
    from: '5.5 kB',
    to: '5.7 kB',
    date: '2026-10-06',
    cause:
      'Two parts of the keyboard contract that the graph trace needed (G4, G10): 5.57 kB measured locally, 0.09 kB more than before (5.48 kB, already within 0.02 kB of the budget). `KeyboardPoint.click` lets Enter on a stop reach the click handling of a cartesian trace that handles clicks itself (a tree node folds from the keyboard), and `KeyboardStops.locate` re-finds the cursor in stops that are built on demand after the stops change (a fold, a legend toggle). Both are in the navigation code itself, which is this chunk, so there is nothing to load later; the budget is set 0.13 kB above the measurement because CI measures about 0.3 % above a local build.',
  },
  {
    id: 'graph-a11y-lazy',
    from: '3.6 kB',
    to: '3.8 kB',
    date: '2026-10-06',
    cause:
      'The graph stops answer the two additions to the keyboard contract (see keyboard-lazy): 3.60 kB measured locally, 0.36 kB more than when the row was added (3.24 kB), exactly at the budget. `locate` for network, tree and rank stops (a folded-away node goes to the node it folded into, a link to its node, a node of a hidden group to the nearest drawn one) and the fold flag with its "Folded." sentence. It is already the lazy chunk; the budget is set above the measurement because CI measures about 0.3 % above a local build.',
  },
  {
    id: 'partial-graph3d',
    from: '236 kB',
    to: '224 kB',
    date: '2026-10-06',
    cause:
      'Lowered after the entry shrank: 220.47 kB measured locally, 14.11 kB less than before (234.58 kB). The registry of custom layouts moved out of `layout/index.ts` into `layout/registry.ts` (G7), and `graph3d` now imports it from there, so a bundle with `graph3d` alone no longer carries the layered, tree, arc and hive layouts of the 2D trace. The budget follows the measurement down so that the room this freed is not spent unnoticed.',
  },
  {
    id: 'iife',
    from: '690 kB',
    to: '693 kB',
    date: '2026-10-06',
    cause:
      'Express gained `graph`, `chord` and `adjacencyMatrix` (G9): 688.37 kB measured locally, about 3.4 kB more than before the graphs epic (684.95 kB), of which the three functions are about 3.0 kB and the rest is the runtime (the second calc pass of a pending layout, the keyboard contract). CI measures about 0.3 % above a local build, which would put this file at 690.4 kB against 690. The script-tag build exposes Express as one namespace and has no lazy chunks, so the functions cannot load later; `adjacencyMatrix` draws there (a heatmap), while `graph` and `chord` figures need a graph script that does not exist yet, so leaving those two out of this build (a second Express entry) is the trim to make if the budget has to come back down.',
  },
  {
    id: 'full',
    from: '540 kB',
    to: '542 kB',
    date: '2026-10-09',
    cause:
      'Calibrate the first alpha against Linux CI: the same full ESM entry measures 538.05 kB locally and 540.009 kB on CI (run 37996311768), exceeding the old budget by 9 bytes. The graph-era Express helpers and shared runtime changes left less room than the estimated 0.3% CI difference; the observed difference is 0.36%. Geo and graph trace implementations remain separate optional entries and heavy rendering remains lazy. This 2 kB adjustment provides 0.37% headroom above the measured CI artifact without changing shipped code or the 560 kB hard ceiling; moving public synchronous Express helpers to async imports would change their API.',
  },
  {
    id: 'partial-core-scatter',
    from: '157 kB',
    to: '159 kB',
    date: '2026-10-11',
    cause:
      "The bug fixes of backlogv2 V2-A3: 157.31 kB measured locally, 2.13 kB more than the commit before them (155.18 kB, 1e5e4cd). Measured by applying the fixes one package at a time: core 1.00 kB, render 0.36 kB, runtime 0.50 kB, traces-basic 0.27 kB. Core: a data array may now be given in Plotly's `{ dtype, bdata, shape }` form, so coercion reaches the typed-array decoder (base64, byte order, shape), which only `fromJSON` used until now and this entry did not carry; also the conversion of 64-bit integer arrays and the match-group fix. Render: text promises settle after a bounded wait when a font or the text worker cannot load. Runtime: strict mode validates every edit and a rejected update is rolled back; a font change re-reads the traces that measured text. Traces-basic: color lists as `colorscale` and the warning for an unknown name. CI measures about 0.3 % above a local build, which puts this entry near 157.8 kB against 157. None of it can load lazily: coercion, validation and the bookkeeping of fonts run synchronously on every figure, and a lazy decoder would make defaults asynchronous. The raise leaves about 0.7 % above the expected CI size.",
  },
  {
    id: 'partial-basic',
    from: '250 kB',
    to: '252 kB',
    date: '2026-10-11',
    cause:
      'The same fixes as the `partial-core-scatter` line of this date: 250.15 kB measured locally, 1.28 kB more than the commit before them (248.87 kB, 1e5e4cd). By package: render 0.36 kB, runtime 0.50 kB, traces-basic 0.27 kB and core 0.14 kB, since this entry already carried the typed-array decoder through `fromJSON`. CI measures about 0.3 % above a local build: about 250.9 kB against 250. Not lazy for the same reason: all of it runs synchronously in coercion, validation and the update pipeline. The raise leaves about 0.4 % above the expected CI size.',
  },
  {
    id: 'partial-graph',
    from: '236 kB',
    to: '238 kB',
    date: '2026-10-11',
    cause:
      'V2-B1 extracts the synchronous chart pipeline and pointer controller into modules sharing private state: core + graph measures 237.12 kB locally, up 1.15 kB from the v1.0 snapshot (235.97 kB). The chart extraction alone measured 236.89 kB; splitting the pointer controller adds another 0.23 kB. The old budget had only 0.03 kB of local room and was already expected to fail on Linux CI after V2-A3. Function parameters and the shared state replace minifiable class-private fields; mounting, batched edits, calc, layout and selection must remain available for the first draw. Animation hook construction was moved into the existing animation chunk to trim the initial cost without changing the public API. At the previously observed 0.36% CI difference this entry is about 238.0 kB; CI calibration must be verified before any further growth. The full ESM budget and its 560 kB hard ceiling are unchanged.',
  },
  {
    id: 'partial-graph3d',
    from: '224 kB',
    to: '226 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 async calc boundary: core + graph3d measures 224.39 kB locally, up 0.50 kB from the completed V2-B1 split (223.89 kB). Promise detection, suspended pipeline passes, abort signals, discarded stale results and update-promise handoff run on every first draw and cannot be deferred to the graph worker chunk. Synchronous traces retain their existing frame timing. The budget includes room for the previously observed 0.36% local/CI difference (about 225.2 kB estimated); this is not a new CI measurement. No other budget or the full ESM ceiling changes. Worker code and heavy algorithms will load through their own entries in the remaining V2-B2 work.',
  },
  {
    id: 'runtime-worker',
    from: 'new',
    to: '3 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 shared transferable-calc transport, cooperative handler and typed-array ownership helpers, shipped as the optional @mk7s/holochart-runtime/worker subpath. Synchronous charts do not import it. Graph layout consumes only the transport and pause helper in its existing lazy chunk. This independent row gates the entire shared entry, measured at 2.79 kB locally. The warning sink is local to this entry so importing it does not evaluate the core registry/color tables (8.57 kB before trimming that dependency).',
  },
  {
    id: 'graph-layout-code-lazy',
    from: '8.7 kB',
    to: '9 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 ports graph layout to the shared transferable-calc host: its lazy client/handler/bundling chunk grows from 8.24 to 8.76 kB locally. The host adds transport-envelope validation, rejection of disposed prewarms, cancellation acknowledgements, consumed fallback failures and protection against a dead worker throwing during cancellation. Graph protocol adapters retain the existing API and bit-identical results; result decoding precedes completion callbacks and is included in the reported total. This code already loads lazily on first worker layout or link bundling, and is charged to that algorithm chunk; the generic optional entry has its own 3 kB gate. Initial graph and full ESM entries do not grow.',
  },
  {
    id: 'partial-core-scatter',
    from: '159 kB',
    to: '159.1 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 carries config.worker into CalcContext so histogram and future calc algorithms can choose execution. The isolated scatter bundle shows about 0.015 kB for this metadata; the gated level-9 gzip measurement is 159.002 kB, versus 158.99 kB at the prior recovery checkpoint, just over the 159 kB limit. The 0.1 kB raise covers that synchronous context field; worker transport and cooperative histogram calculation stay in their own lazy gate. Full ESM and IIFE budgets remain unchanged. This is a local result; V2-A3 hosted CI calibration stays open.',
  },
  {
    id: 'stats-calc-lazy',
    from: 'new',
    to: '10 kB',
    date: '2026-10-11',
    cause:
      "V2-B2 adds the histogram worker adapter, serializable bin-group/axis inputs and cooperative automatic bins/aggregation in the full entry's lazy client: 8.74 kB locally, including shared runtime transport. It loads only on config.worker true or large auto figures; native synchronous arithmetic remains initial to preserve its throughput.",
  },
  {
    id: 'stats-calc-worker',
    from: 'new',
    to: '19 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 standalone histogram worker: 17.64 kB locally, including pure bin rules, automatic size/sort steps, aggregation and transferable handler. The build rejects imports so the worker can be hosted under a strict same-origin CSP; browser and real worker-thread results match native calc.',
  },
  {
    id: 'stats-script-calc',
    from: 'new',
    to: '21.5 kB',
    date: '2026-10-11',
    cause:
      'V2-B2 optional script-tag histogram client and sliced fallback: 20.04 kB locally. The standalone ESM sibling carries its own pure scales/bin rules and shared transport because a classic script has no ESM package imports. The build rejects imports. Loading it on demand reduces the initial IIFE by about 8.1 kB compared with inlining the worker fallback.',
  },
  {
    id: 'full',
    from: '542 kB',
    to: '543 kB',
    date: '2026-10-12',
    cause:
      "V2-B2 iso/volume worker routing and deferred color extents: full ESM is 542.47 kB locally, up 0.67 kB from the histogram checkpoint (541.80 kB), measured with the gate's level-9 gzip. The native calc facade, execution preference, coloraxis extent refresh and packed-volume cache must be available before views draw; grid validation, extraction, input copying and texture packing load lazily. The 3D client and shared host have separate gates. This stays below the 560 kB ceiling; hosted Linux calibration remains open in V2-A3.",
  },
  {
    id: '3d-calc-lazy',
    from: 'new',
    to: '6.5 kB',
    date: '2026-10-12',
    cause:
      "V2-B2 3D client, cooperative grid validation, paged mesh extraction, sliced private input copies and raymarch texture packing: 6.12 kB locally in the full entry's lazy algorithm chunk. Core scales and native common rules are shared with initial code; the generic host is a separate 2.71 kB lazy chunk when stats and 3D both consume it. This code loads only when worker calc is requested.",
  },
  {
    id: 'calc-host-lazy',
    from: 'new',
    to: '3 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 stats and 3D now share a separately emitted generic calc host/handler chunk: 2.71 kB locally. The size splitter accounts for it explicitly instead of leaving it in report-only lazy code. A single-algorithm bundle still charges an inlined host to that algorithm, and the optional runtime/worker entry retains its separate 3 kB gate.',
  },
  {
    id: '3d-calc-worker',
    from: 'new',
    to: '15 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 standalone iso/volume worker: 14.21 kB locally, including pure scales, cooperative grid/extraction and transfer handler. The build rejects imports so it can be served under a strict same-origin CSP. It transfers mesh/grid buffers and prepared raymarch bytes; original inputs remain on the page.',
  },
  {
    id: '3d-script-calc',
    from: 'new',
    to: '18 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 optional ESM calc module of the 3D script add-on: 16.85 kB locally, with its own pure input/scales helpers, host and sliced fallback. The add-on loads it beside its script only on worker requests, preserving the initial IIFE budget (112.24/115 kB). Its standalone build rejects imports; Chromium serves all shipped script/module/worker files verbatim and checks pixels.',
  },
  {
    id: 'render-geometry',
    from: 'new',
    to: '1.8 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 optional pure mesh assembly entry: 1.67 kB locally with level-9 gzip. Cooperative normal calculation, expanded attributes, bounds, draw indices and intensity buffers have no renderer imports and can run in a worker. The main render entry does not import this helper; the 3D calc path loads it lazily. Native mesh math remains available for synchronous traces.',
  },
  {
    id: '3d-calc-lazy',
    from: '6.5 kB',
    to: '8 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 prepared mesh buffers grow the lazy 3D algorithm from 6.12 to 7.68 kB locally with level-9 gzip. Normal calculation, expanded positions, indices, bounds and centered intensity now run beside extraction and yield in fallback. The size splitter charges the pure render/geometry helper to its consuming algorithm. This removes main-thread mesh assembly without adding the math to initial chart code.',
  },
  {
    id: '3d-calc-worker',
    from: '15 kB',
    to: '16.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 pure mesh assembly adds 1.63 kB to the standalone 3D worker (14.21 to 15.84 kB locally, level-9 gzip). It returns ready-to-upload normal, index, position, intensity and bounds buffers. The helper is bundled because the CSP-hosted worker deliberately has no imports; the same arithmetic matches native geometry tests and browser pixels.',
  },
  {
    id: '3d-script-calc',
    from: '18 kB',
    to: '19 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 prepared geometry grows the optional script client/fallback from 16.85 to 18.42 kB locally with level-9 gzip. A sliced main-thread fallback needs the same pure mesh assembly as the worker; the standalone client bundles it and still rejects imports. The 3D initial IIFE is 112.59 kB against its unchanged 115 kB budget; full ESM remains 542.50/543 kB.',
  },
  {
    id: '3d-calc-lazy',
    from: '8 kB',
    to: '11 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 streamtube grid detection, sliced numeric sorting, RK4 integration and paged output assembly grow the shared 3D lazy client/fallback from 7.68 to 10.63 kB locally (level-9 gzip). It uses the existing host and private-copy cancellation boundary. Native synchronous integration stays in the initial trace API; cooperative math loads only on a worker request. Full ESM is 542.69/543 kB without changing its budget.',
  },
  {
    id: '3d-calc-worker',
    from: '16.5 kB',
    to: '20 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 streamtube task and cooperative field helpers add 3.30 kB to the standalone 3D worker (15.84 to 19.14 kB locally, level-9 gzip). Grid reordering, vector scaling, starts, integration, radii and output bounds execute on the same hosted worker as iso/volume. Bundling the helpers preserves the no-import strict-CSP artifact; real worker-thread and browser byte parity pass.',
  },
  {
    id: '3d-script-calc',
    from: '19 kB',
    to: '22.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 streamtube transport/fallback raises the optional script calc client from 18.42 to 21.79 kB locally (level-9 gzip). The client carries cooperative field math for unavailable-worker fallback and still rejects imports. Both iso and streamtube script boundaries pass the shared host and cancellation signal. The initial 3D IIFE remains 112.83/115 kB; it fetches the optional client only when requested.',
  },
  {
    id: 'iife',
    from: '693 kB',
    to: '694 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour gap-stage dispatch and density-contour async binning increase the 2D IIFE from 692.98 to 693.23 kB locally (level-9 gzip). Front-end worker selection, completion/cancellation checks and the optional script-client boundary must run before contour views draw; cooperative gap math remains outside the initial script. Removing duplicate native-provider paths keeps full ESM at 543.00 kB within its unchanged 543 kB gate. Stats lazy math, standalone worker and optional client remain within their existing 10/19/21.5 kB budgets.',
  },
  {
    id: 'stats-calc-lazy',
    from: '10 kB',
    to: '11.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 complete contour-field math grows the lazy stats client/fallback from 7.04 to 11.18 kB locally (level-9 gzip). Cooperative marching squares, Bezier smoothing, mask clipping, boundary joining, constraint composition and paged coordinates now run alongside gap filling. Native math remains available for synchronous traces; the new code loads only on worker requests. Full ESM falls from 543.00 to 542.90 kB as the field-result facade replaces duplicated page assembly.',
  },
  {
    id: 'stats-calc-worker',
    from: '19 kB',
    to: '24 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 standalone stats worker adds full contour-field math and paged path storage: 18.25 to 23.39 kB locally (level-9 gzip). Tracing, smoothing, mask intersections, regions, constraints and coordinate conversion execute on the hosted worker and yield in fallback. Bundling native level/constraint rules preserves a single no-import strict-CSP artifact. Real-thread fields and browser pixels match the native path.',
  },
  {
    id: 'stats-script-calc',
    from: '21.5 kB',
    to: '26.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 full contour-field fallback grows the optional script client from 20.73 to 25.98 kB locally (level-9 gzip). It carries bounded tracing, smoothing, masks and constraint math for unavailable-worker execution and still rejects imports. The classic script injects its shared host into contour requests and fetches this client only on demand; its initial 693.40 kB stays within the unchanged 694 kB gate.',
  },
  {
    id: 'runtime-worker',
    from: '3 kB',
    to: '3.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 shared cancellable input copying grows the optional runtime/worker entry from 2.79 to 3.32 kB locally (level-9 gzip). The alias-preserving 64 KiB buffer and bounded container copier replaces the 3D-owned implementation and serves stats too; maps, sets, dates, regexes and explicit shared storage are covered. Keeping this utility in the optional subpath avoids loading it for synchronous charts.',
  },
  {
    id: 'calc-host-lazy',
    from: '3 kB',
    to: '3.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 common private-input copier grows the multi-consumer transport chunk from 2.71 to 3.22 kB locally (level-9 gzip). Stats and 3D both import the same helper; its bytes are charged here instead of duplicated in algorithm chunks. Per-chart and hosted-URL cancellation stop copies before transfer, and original inputs remain available for worker-loss fallback.',
  },
  {
    id: 'stats-calc-lazy',
    from: '11.5 kB',
    to: '12 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 stats copy/transfer envelope, cancellation lifecycle and contour description statistics grow the lazy algorithm from 11.18 to 11.56 kB locally (level-9 gzip). The shared copier itself belongs to the separate calc-host chunk. Worker fields now return raw/filled max locations and finite counts, avoiding page-side description scans; fallback reads originals rather than detached prepared buffers.',
  },
  {
    id: 'stats-script-calc',
    from: '26.5 kB',
    to: '27.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 cancellable private copying and contour statistics grow the standalone script stats client from 25.98 to 26.93 kB locally (level-9 gzip). It bundles the shared copier for its no-import fallback and receives the main script cancellation factory so URL changes also stop pre-dispatch work. Shipped-script pixels, connected gaps and ownership match native results.',
  },
  {
    id: 'full',
    from: '543 kB',
    to: '544 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour grid-value deferral and returned-statistics caching grow full ESM from 542.90 to 543.27 kB locally (level-9 gzip). Grid prep must skip native gap filling before dispatch, and descriptions need cached raw/filled counts and maximum locations after results return. These small dispatch/cache hooks must precede views; copying and field math remain lazy. Shared copying also adds a main-script cancellation registry for hosted-URL changes. The hard ceiling remains 560 kB; CI calibration is still open in V2-A3.',
  },

  {
    id: 'stats-calc-lazy',
    from: '12 kB',
    to: '15 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour grid preparation measures 14.37 kB locally (level-9 gzip). Raw contour grids now prepare coordinates, periods, range-break cells, categories and values in bounded steps before field calculation. Native cell-grid math remains shared by heatmaps and synchronous contours; transport preserves custom mapping fallback and returns grid/field together.',
  },
  {
    id: 'stats-calc-worker',
    from: '24 kB',
    to: '27 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour grid preparation measures 26.73 kB locally (level-9 gzip). The standalone contour worker adds pure coordinate/grid preparation to its existing field pipeline. Its no-import build retains scale reconstruction and bounded sort/copy/period work; raw typed rows and coordinates transfer through private copies.',
  },
  {
    id: 'stats-script-calc',
    from: '27.5 kB',
    to: '31 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour grid preparation measures 30.36 kB locally (level-9 gzip). The optional no-import script client contains the complete grid fallback alongside histogram and contour field calculation. Cross-bundle built-in scale identity preserves actual worker dispatch, and original custom axes use sliced main-thread math.',
  },
  {
    id: 'iife',
    from: '694 kB',
    to: '695 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 contour grid preparation measures 694.20 kB locally (level-9 gzip). Initial code now chooses raw-grid worker preparation and preserves original built-in/custom axis mapping identity before transport. Cooperative grid algorithms stay in optional sibling files; the measured initial growth is 0.41 kB, and the full ESM limit remains 544 kB.',
  },
  {
    id: 'render-picking',
    from: 'new',
    to: '5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 worker-ready hover indexing measures 4.45 kB locally (level-9 gzip). The optional pure picking subpath includes bounded Flatbush-compatible construction, immutable transferable buffers, snapshot adoption and CPU queries. Hilbert partitioning yields within long scans and tree packing yields within large parent nodes; neither GPU modules nor three are required.',
  },
  {
    id: 'partial-core-scatter',
    from: '159.1 kB',
    to: '159.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 worker-ready hover indexing measures 159.20 kB locally (level-9 gzip). The shared PointIndex constructor adds constant-time prepared-tree adoption and an ownership flag so a rebuild cannot mutate ids shared by another reader. The roughly 0.14 kB synchronous metadata path is needed before queries; the cooperative builder remains in the optional picking entry.',
  },
  {
    id: 'partial-basic',
    from: '252 kB',
    to: '252.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 worker-ready hover indexing measures 252.04 kB locally (level-9 gzip). The shared PointIndex adoption and id-ownership guard grow this entry by about 0.14 kB. Default lazy construction remains unchanged; cooperative Hilbert sorting and packing stay outside the initial bundle.',
  },
  {
    id: 'partial-geo',
    from: '209 kB',
    to: '209.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 worker-ready hover indexing measures 209.16 kB locally (level-9 gzip). Geo uses the same PointIndex class. Constant-time snapshot adoption and protection for shared ids add about 0.14 kB here too; the optional builder is not in this initial entry. Full ESM and IIFE limits remain unchanged.',
  },
  {
    id: 'render-picking',
    from: '5 kB',
    to: '5.5 kB',
    date: '2026-10-12',
    cause:
      'Preserving the ISC copyright and permission notices on both Flatbush-derived source modules grows the optional picking bundle from 4.45 to 5.10 kB locally (level-9 gzip). Legal comments stay in minified distribution artifacts as well as source; the algorithm and initial chart entries are unchanged.',
  },
  {
    id: 'basic-calc-lazy',
    from: 'new',
    to: '3.2 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 2.76 kB locally (level-9 gzip). This optional entry contains cooperative point-tree/sort/bounds/radius preparation and private-buffer transport, with worker-loss fallback and chart/URL cancellation. Native geometry calc stays synchronous; the builder loads only for requested worker preparation.',
  },
  {
    id: 'cpu-index-preparation-lazy',
    from: 'new',
    to: '1.25 kB',
    date: '2026-12-13',
    cause:
      'V2-B2 loads 420 gzipped bytes on the first promise-returning generic pick for a large 2D source. The code shares the existing pure point-index builder and the Basic calc worker.',
  },
  {
    id: 'basic-calc-worker',
    from: 'new',
    to: '6 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 5.32 kB locally (level-9 gzip). This optional entry contains cooperative point-tree/sort/bounds/radius preparation and private-buffer transport, with worker-loss fallback and chart/URL cancellation. Native geometry calc stays synchronous; the builder loads only for requested worker preparation.',
  },
  {
    id: 'basic-script-calc',
    from: 'new',
    to: '8.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 7.98 kB locally (level-9 gzip). This optional entry contains cooperative point-tree/sort/bounds/radius preparation and private-buffer transport, with worker-loss fallback and chart/URL cancellation. Native geometry calc stays synchronous; the builder loads only for requested worker preparation.',
  },
  {
    id: 'partial-core-scatter',
    from: '159.5 kB',
    to: '160 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 159.77 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'partial-basic',
    from: '252.5 kB',
    to: '253.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 252.77 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'partial-geo',
    from: '209.5 kB',
    to: '210 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 209.74 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'partial-graph',
    from: '238 kB',
    to: '239 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 238.31 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'full',
    from: '544 kB',
    to: '545 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 544.53 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'iife',
    from: '695 kB',
    to: '696 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 final-coordinate scatter interaction preparation measures 695.21 kB locally (level-9 gzip). The new awaited post-cross-trace hook, guarded cache adoption, and pre-import URL cancellation add about 0.6 kB of initial metadata/dispatch code. Tree construction and transport stay lazy; default and small-auto traces keep native timing. The full ESM hard ceiling remains 560 kB; these are local measurements, not hosted CI.',
  },
  {
    id: 'partial-core-scatter',
    from: '160 kB',
    to: '160.25 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 geometric-mean category ordering: schema values, multi-word order parsing and compensated log-space aggregation add 0.11 kB locally (159.93 → 160.04 kB). Reusing the existing finite-count/min/max pass trims 30 B from the first implementation. Sorting is part of native synchronous category calc and its pure core API, so loading this small operation asynchronously would change that contract. Other budgets and the full ESM ceiling are unchanged; hosted CI calibration remains V2-A3.',
  },
  {
    id: '3d-calc-worker',
    from: '20 kB',
    to: '20.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 19.24 → 20.13 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: '3d-script-calc',
    from: '22.5 kB',
    to: '23.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 22.02 → 22.87 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'stats-calc-worker',
    from: '27 kB',
    to: '28 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 26.75 → 27.62 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'stats-script-calc',
    from: '31 kB',
    to: '32 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 30.37 → 31.27 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-core-scatter',
    from: '160.25 kB',
    to: '161.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 160.04 → 161.09 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-basic',
    from: '253.5 kB',
    to: '255 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 253.02 → 254.32 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'full',
    from: '545 kB',
    to: '547 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 544.79 → 546.23 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-geo',
    from: '210 kB',
    to: '212 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 209.99 → 211.03 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-graph',
    from: '239 kB',
    to: '240 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 238.59 → 239.63 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-graph3d',
    from: '226 kB',
    to: '228 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 225.63 → 226.98 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'iife',
    from: '696 kB',
    to: '698 kB',
    date: '2026-10-12',
    cause:
      'V2-B4 scale registry, nonlinear numeric defaults, tick/hover formatting and mapped range breaks: 695.5 → 696.89 kB locally (level-9 gzip). The shared factory resolves mappings synchronously for first draw and raw-grid preparation; metadata and native numeric functions must be available before calc. Worker/client closures retain that shared factory for fallback parity; a native-only factory extraction belongs to C9. No large dependency was added. These are local measurements; V2-A3 hosted CI calibration remains open and the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-core-scatter',
    from: '161.5 kB',
    to: '162 kB',
    date: '2026-10-12',
    cause:
      'V2-B6 coordinate-frame hook, named hover mapping and retained screen selection geometry, with polar/geo adapters: 161.38 → 161.70 kB locally (level-9 gzip). Frame dispatch must be available synchronously for the first pointer event and the public hover API, so it cannot wait for a lazy import. A shared lasso pass and reuse of projected scatter indexes avoid duplicate selection work; no dependency was added. V2-A3 hosted CI calibration and C9 bundle strategy remain open; the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-basic',
    from: '255 kB',
    to: '255.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B6 coordinate-frame hook, named hover mapping and retained screen selection geometry, with polar/geo adapters: 254.62 → 255.02 kB locally (level-9 gzip). Frame dispatch must be available synchronously for the first pointer event and the public hover API, so it cannot wait for a lazy import. A shared lasso pass and reuse of projected scatter indexes avoid duplicate selection work; no dependency was added. V2-A3 hosted CI calibration and C9 bundle strategy remain open; the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'full',
    from: '547 kB',
    to: '548 kB',
    date: '2026-10-12',
    cause:
      'V2-B6 coordinate-frame hook, named hover mapping and retained screen selection geometry, with polar/geo adapters: 546.61 → 547.33 kB locally (level-9 gzip). Frame dispatch must be available synchronously for the first pointer event and the public hover API, so it cannot wait for a lazy import. A shared lasso pass and reuse of projected scatter indexes avoid duplicate selection work; no dependency was added. V2-A3 hosted CI calibration and C9 bundle strategy remain open; the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-geo',
    from: '212 kB',
    to: '212.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B6 coordinate-frame hook, named hover mapping and retained screen selection geometry, with polar/geo adapters: 211.34 → 212.15 kB locally (level-9 gzip). Frame dispatch must be available synchronously for the first pointer event and the public hover API, so it cannot wait for a lazy import. A shared lasso pass and reuse of projected scatter indexes avoid duplicate selection work; no dependency was added. V2-A3 hosted CI calibration and C9 bundle strategy remain open; the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'partial-graph',
    from: '240 kB',
    to: '240.5 kB',
    date: '2026-10-12',
    cause:
      'V2-B6 coordinate-frame hook, named hover mapping and retained screen selection geometry, with polar/geo adapters: 239.93 → 240.27 kB locally (level-9 gzip). Frame dispatch must be available synchronously for the first pointer event and the public hover API, so it cannot wait for a lazy import. A shared lasso pass and reuse of projected scatter indexes avoid duplicate selection work; no dependency was added. V2-A3 hosted CI calibration and C9 bundle strategy remain open; the full ESM hard ceiling stays 560 kB.',
  },
  {
    id: 'pipeline-debug-lazy',
    from: 'new',
    to: '0.6 kB',
    date: '2026-10-12',
    cause:
      'V2-B7 debug plans and wall-clock phase timings: 0.403 kB locally (level-9 gzip). The logger loads on demand only when config.debug is true in ESM bundles. Ordinary passes retain only phase hooks and the lazy dispatch; no new dependency was added. First-debug-pass module loading participates in cancellation so superseded passes cannot commit.',
  },
  {
    id: 'iife',
    from: '698 kB',
    to: '699 kB',
    date: '2026-10-12',
    cause:
      'V2-B7 pipeline diagnostics and plan debug dispatch, offset by removing the unused textRenderer schema option: 697.97 → 698.45 kB locally (level-9 gzip). ESM logging is a 0.403 kB optional chunk; the self-contained script build inlines that small module because it emits one IIFE. Clock reads and logging remain disabled unless config.debug is true. The full ESM entry stays 547.51/548 kB and its hard ceiling stays 560 kB; V2-A3 hosted calibration and C9 script strategy remain open.',
  },
  {
    id: 'core-worker',
    from: 'new',
    to: '6.6 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 6.379 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: '3d-calc-worker',
    from: '20.5 kB',
    to: '14.5 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 20.39 → 13.86 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: '3d-script-calc',
    from: '23.5 kB',
    to: '17.5 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 23.11 → 17.08 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'stats-calc-worker',
    from: '28 kB',
    to: '22 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 27.88 → 21.53 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'stats-script-calc',
    from: '32 kB',
    to: '26 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 31.50 → 25.27 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'partial-core-scatter',
    from: '162 kB',
    to: '162.25 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 161.90 → 162.03 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'partial-basic',
    from: '255.5 kB',
    to: '256 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 255.23 → 255.76 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'partial-geo',
    from: '212.5 kB',
    to: '213 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 212.33 → 212.52 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'partial-graph',
    from: '240.5 kB',
    to: '241 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 240.45 → 240.59 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'partial-graph3d',
    from: '228 kB',
    to: '228.5 kB',
    date: '2026-10-12',
    cause:
      'C9 registry-free calc helpers and shared scale/break engines: 227.82 → 228.26 kB locally (level-9 gzip). Standalone workers omit schema/plugin registration while page fallbacks retain custom mappings; all eight built-in mappings remain supported. The worker subpath is fully bundled for measurement. Initial entries retain small synchronous registry/captured-definition adapters; the full ESM entry remains 547.84/548 kB and its 560 kB ceiling is unchanged. The required 15–20 kB default-bundle diet and 3% headroom remain open, as does V2-A3 hosted calibration.',
  },
  {
    id: 'contour-view-lazy',
    from: 'new',
    to: '5.9 kB',
    date: '2026-10-12',
    cause:
      'C9 contour drawing and label placement load only when contour or histogram2dcontour creates a view. Measured 5.638 kB locally (level-9 gzip), charged separately from the initial entry. Shared calc, style and heatmap helpers remain initial. Readiness uses a hidden primitive; single-file scripts inline the view. The full initial entry drops 547.835 → 544.510 kB; separate compression and the loader add about 2.313 kB when the view is fetched. The 560 kB ceiling and pending default-diet/3% acceptance remain unchanged.',
  },
  {
    id: 'full',
    from: '548 kB',
    to: '545 kB',
    date: '2026-10-12',
    cause:
      'C9 contour drawing and label placement move behind a lazy boundary: full initial ESM measures 547.835 → 544.510 kB locally (level-9 gzip). Tighten the initial budget by 3 kB and gate the 5.638 kB deferred view separately. Schemas, native calc, level formatting and styles remain available synchronously. This recovers 3.325 kB of initial loading; the 15–20 kB diet and 3% budget headroom remain open. V2-A3 hosted calibration remains open; the hard ceiling stays 560 kB.',
  },
  {
    id: 'parallel-view-lazy',
    from: 'new',
    to: '6.6 kB',
    date: '2026-10-12',
    cause:
      'C9 parallel coordinates/categories drawing and gesture code loads on first use, with a shared readiness adapter. The deferred views measure 6.372 kB locally (level-9 gzip), including all view-only helpers. Initial full ESM falls 544.510 → 539.386 kB (5.124 kB recovered); separate compression and the loader add 1.248 kB when both views are used. The 545 kB initial budget and 560 kB ceiling stay unchanged, preserving working room. The IIFE uses synchronous factories and remains 698.542/699 kB. Default-diet and 3% budget headroom acceptance remain open.',
  },
  {
    id: 'hierarchy-view-lazy',
    from: 'new',
    to: '10.2 kB',
    date: '2026-10-12',
    cause:
      'C9 hierarchy and Sankey drawing, drill-down and gestures load on first use. The deferred views measure 9.817 kB locally (level-9 gzip). Initial full ESM falls 539.386 → 531.788 kB (7.598 kB recovered); separate compression and the adapter add 2.219 kB when all hierarchy views load. Treemap/icicle share one view. Calc/layout/hover/accessibility hooks remain initial. The IIFE uses synchronous factories and stays 698.542/699 kB; the 545 kB initial budget and 560 kB ceiling remain unchanged.',
  },
  {
    id: 'indicator-view-lazy',
    from: 'new',
    to: '5 kB',
    date: '2026-10-12',
    cause:
      'C9 indicator gauge/number layout and drawing load on first use. The deferred view measures 4.816 kB locally (level-9 gzip). Initial full ESM falls 531.788 → 527.144 kB (4.644 kB recovered); separate compression and the adapter add 0.172 kB when the indicator view loads. Calc/defaults/descriptions stay initial. The IIFE uses the synchronous factory and stays 698.542/699 kB. Overall recovery is 20.691 kB with 3.28% headroom against the unchanged 545 kB budget; the 560 kB ceiling remains unchanged.',
  },
  {
    id: 'table-trace-view-lazy',
    from: 'new',
    to: '8 kB',
    date: '2026-12-08',
    cause:
      'The table trace loads its drawing, scrolling and column drag code only when a visible table is used. Its schema, calc and accessible description stay synchronous. Charge the first-use download separately without changing the initial basic cap.',
  },
  {
    id: 'full-headroom',
    from: 'new',
    to: '528.65 kB',
    date: '2026-10-12',
    cause:
      'C9 working-room acceptance: measure the same full initial ESM file against 97% of its unchanged 545 kB budget. The new 528.65 kB gate preserves at least 3% room for v2 growth, rather than merely reporting it. Current local level-9 gzip is 527.144 kB after the 20.691 kB family-view diet. The ordinary full budget and 560 kB hard ceiling stay unchanged. V2-A3 hosted calibration remains open; future initial growth must retain this working room.',
  },
  {
    id: 'graph-layout-worker',
    from: '30.5 kB',
    to: '35 kB',
    date: '2026-10-12',
    cause:
      'V2-B2 graph node-index preparation shares the existing standalone graph worker and hosted URL. The packed-point-tree steps (including Hilbert ordering), hidden-node filtering, node-padding summary and cooperative task handler add about 4.8 kB locally: 29.81 → 34.611 kB. These algorithms already load only with a worker layout or explicit config.worker preparation; a standalone hosted worker must contain the task and cannot import another chunk under the existing strict-CSP contract. Main-thread fallback uses the same bounded iterator with private retained inputs. Initial core + graph remains 240.998/241 kB and full ESM remains 527.345/545 kB, with the 528.65 kB working-room gate and 560 kB ceiling unchanged. The graph lazy client remains within its existing 9 kB gate.',
  },
  {
    id: 'graph-spatial-helpers-lazy',
    from: 'new',
    to: '6 kB',
    date: '2026-10-12',
    cause:
      "V2-B2 graph node preparation charges the graph entry's shared spatial/CPU-worker helper bucket independently: 5.812 kB locally, separately from the graph-layout client/bundling bucket (7.585/9 kB). This code is already lazy and only used when a worker path is requested; the new row accounts for its pure packed-point-tree and fallback helpers instead of treating the graph-layout bucket as the entire client cost. No code or package export is added by this measurement row. Initial core + graph remains 240.998/241 kB and full ESM 527.345/545 kB; their budgets, the 528.65 kB working-room gate and 560 kB ceiling are unchanged.",
  },
  {
    id: 'iife',
    from: '699 kB',
    to: '699.25 kB',
    date: '2026-10-12',
    cause:
      'V2-C2 exact grid-summary calc statistics: the script grows 698.810 → 699.005 kB locally (level-9 gzip). Reusing finite count and first extrema reduces profiled summary self time 83.3 → 35.0 ms without sampling accessible content. Removing duplicate scan returns, dummy deferred statistics and oversized-row argument spreading trims the first 699.043 kB build. The single-file IIFE inlines its accessibility summary; calc metadata must be available before the scan. The 0.25 kB budget adjustment covers the remaining 0.195 kB implementation cost. Initial full ESM, its 545 kB budget, C9 528.65 kB working-room gate and 560 kB ceiling remain unchanged; hosted calibration remains V2-A3 work.',
  },
  {
    id: 'iife',
    from: '699.25 kB',
    to: '699.5 kB',
    date: '2026-10-12',
    cause:
      'V2-C8 GPU buffer ownership: the 2D script grows 699.005 → 699.304 kB locally (level-9 gzip). Troika batch attributes are released before replacement or deletion through a lazily loaded adapter; SPLOM cleanup includes columns absent from the final cell and retains one registered geometry until redraw or teardown. This removes text-buffer and two-column-per-cycle GPU leaks while preserving matrix buffer sharing. The text helper already loads only with the text engine, and matrix ownership must run before drawing and disposal. The single-file IIFE inlines both. Coalescing matrix cleanup preserves sharing; narrowing the adapter to its four used exports reduces the measured lazy text engine 46.63 → 46.073 kB, while the script still measures 699.304 kB; the 0.25 kB limit adjustment covers the remaining growth beyond the prior script headroom. Initial full ESM is 527.615/545 kB and still passes the unchanged 528.65 kB C9 working-room gate and 560 kB ceiling. Hosted calibration remains V2-A3 work.',
  },
  {
    id: 'partial-core-scatter',
    from: '162.25 kB',
    to: '162.75 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 162.584 kB locally (level-9 gzip), against the prior 162.25 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'partial-basic',
    from: '256 kB',
    to: '256.5 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 256.333 kB locally (level-9 gzip), against the prior 256 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'partial-geo',
    from: '213 kB',
    to: '213.5 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 213.158 kB locally (level-9 gzip), against the prior 213 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'partial-graph',
    from: '241 kB',
    to: '241.5 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 241.393 kB locally (level-9 gzip), against the prior 241 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'partial-graph3d',
    from: '228.5 kB',
    to: '229 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 228.851 kB locally (level-9 gzip), against the prior 228.5 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'iife',
    from: '699.5 kB',
    to: '700 kB',
    date: '2026-10-12',
    cause:
      "C8 native texture/program ownership measures 699.795 kB locally (level-9 gzip), against the prior 699.5 kB limit. Capturing a renderer-specific texture callback must precede its first upload; teardown releases only that renderer's allocation, preserves other charts and clears leftover shader programs. Shared teardown error handling removes duplicate cleanup code. The synchronous renderer factory cannot defer this capture until a lazy chunk arrives; single-file scripts inline it. Initial full ESM grows 527.615 → 528.086 kB (0.471 kB) and retains its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling. Dedicated/shared browser cleanup and minimum-peer texture/frame checks pass; hosted calibration remains V2-A3 work.",
  },
  {
    id: 'partial-core-scatter',
    from: '162.75 kB',
    to: '163 kB',
    date: '2026-10-12',
    cause:
      'C8 unified chart/shared/map context reservations measure 162.872 kB locally after consolidating the old dedicated counter and new reservation ledger. An initial attempt was 4\u201356 bytes larger across these partial entries. Allocation must reserve synchronously before a renderer or map constructor can create a context; postponing the guard to a lazy chunk would permit overflow. Failed initialization releases its reservation, and the typed budget error avoids the GPU-unavailable fallback. Full initial ESM measures 528.448 kB; its 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling remain unchanged. Four partial caps grow by 0.25 kB each; the IIFE remains below its unchanged 700 kB gate.',
  },
  {
    id: 'partial-basic',
    from: '256.5 kB',
    to: '256.75 kB',
    date: '2026-10-12',
    cause:
      'C8 unified chart/shared/map context reservations measure 256.610 kB locally after consolidating the old dedicated counter and new reservation ledger. An initial attempt was 4\u201356 bytes larger across these partial entries. Allocation must reserve synchronously before a renderer or map constructor can create a context; postponing the guard to a lazy chunk would permit overflow. Failed initialization releases its reservation, and the typed budget error avoids the GPU-unavailable fallback. Full initial ESM measures 528.448 kB; its 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling remain unchanged. Four partial caps grow by 0.25 kB each; the IIFE remains below its unchanged 700 kB gate.',
  },
  {
    id: 'partial-graph',
    from: '241.5 kB',
    to: '241.75 kB',
    date: '2026-10-12',
    cause:
      'C8 unified chart/shared/map context reservations measure 241.708 kB locally after consolidating the old dedicated counter and new reservation ledger. An initial attempt was 4\u201356 bytes larger across these partial entries. Allocation must reserve synchronously before a renderer or map constructor can create a context; postponing the guard to a lazy chunk would permit overflow. Failed initialization releases its reservation, and the typed budget error avoids the GPU-unavailable fallback. Full initial ESM measures 528.448 kB; its 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling remain unchanged. Four partial caps grow by 0.25 kB each; the IIFE remains below its unchanged 700 kB gate.',
  },
  {
    id: 'partial-graph3d',
    from: '229 kB',
    to: '229.25 kB',
    date: '2026-10-12',
    cause:
      'C8 unified chart/shared/map context reservations measure 229.111 kB locally after consolidating the old dedicated counter and new reservation ledger. An initial attempt was 4\u201356 bytes larger across these partial entries. Allocation must reserve synchronously before a renderer or map constructor can create a context; postponing the guard to a lazy chunk would permit overflow. Failed initialization releases its reservation, and the typed budget error avoids the GPU-unavailable fallback. Full initial ESM measures 528.448 kB; its 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling remain unchanged. Four partial caps grow by 0.25 kB each; the IIFE remains below its unchanged 700 kB gate.',
  },
  {
    id: 'runtime-worker',
    from: '3.5 kB',
    to: '4.25 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 3.32 \u2192 3.997 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: 'calc-host-lazy',
    from: '3.5 kB',
    to: '4.25 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 3.40 \u2192 4.071 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: '3d-calc-worker',
    from: '14.5 kB',
    to: '14.75 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 13.86 \u2192 14.517 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: '3d-script-calc',
    from: '17.5 kB',
    to: '18 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 17.08 \u2192 17.767 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: 'stats-calc-worker',
    from: '22 kB',
    to: '22.5 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 21.53 \u2192 22.332 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: 'stats-script-calc',
    from: '26 kB',
    to: '26.25 kB',
    date: '2026-10-12',
    cause:
      'C8 bounded calc scratch pooling measures 25.27 \u2192 26.064 kB locally (before rounded by size-limit). A per-handler cache reuses exact type/length buffers, excludes returned or detached buffers, bounds retained bytes/array count, and clears on fallback disposal; histogram/contour and iso/streamtube scratch pages use it. Splitting createPooledCalcHandler from the base transport removes pool code from nonparticipating scatter/graph tasks. This code is already optional/lazy; standalone CSP worker files must contain the implementation without another chunk fetch. Independent result arrays remain allocated to preserve live calcdata. Initial full ESM and IIFE retain their existing gates; no initial-entry budget changes.',
  },
  {
    id: 'stats-native-calc-lazy',
    from: 'new',
    to: '2 kB',
    date: '2026-10-12',
    cause:
      'C8 native calc scratch adoption moves histogram binning math into an on-demand entry while preserving the synchronous pure helper. Shared empty/aggregation helpers are separate so statically used metadata does not pull the whole binner into the initial bundle. This new row accounts for native math independently of worker clients; it was previously included in the initial ESM file. Local level-9 gzip measures 1.551 kB within the 2 kB cap. Full ESM remains subject to its unchanged 545 kB budget, 528.65 kB working-room gate and 560 kB ceiling.',
  },
  {
    id: 'partial-core-scatter',
    from: '163 kB',
    to: '163.25 kB',
    date: '2026-10-12',
    cause:
      'C8 default native scratch integration measures 163.036 kB locally. CalcContext exposes a chart-owned on-demand scope, and teardown retires a late-loaded pool; minimal hooks must live beside context construction and unmount even when a trace never requests scratch. The pool and result-ownership scanner remain lazy. Initial full ESM initially exceeded the working-room gate, so histogram binning math was split from shared metadata and loaded on demand, measuring 1.551 kB independently. Final full ESM is 528.113 kB within unchanged 545 kB, 528.65 kB working-room and 560 kB ceiling gates; the IIFE is 699.049/700 kB. Five small partial caps grow by 0.25 kB; no full or lazy cap is raised.',
  },
  {
    id: 'partial-basic',
    from: '256.75 kB',
    to: '257 kB',
    date: '2026-10-12',
    cause:
      'C8 default native scratch integration measures 256.752 kB locally. CalcContext exposes a chart-owned on-demand scope, and teardown retires a late-loaded pool; minimal hooks must live beside context construction and unmount even when a trace never requests scratch. The pool and result-ownership scanner remain lazy. Initial full ESM initially exceeded the working-room gate, so histogram binning math was split from shared metadata and loaded on demand, measuring 1.551 kB independently. Final full ESM is 528.113 kB within unchanged 545 kB, 528.65 kB working-room and 560 kB ceiling gates; the IIFE is 699.049/700 kB. Five small partial caps grow by 0.25 kB; no full or lazy cap is raised.',
  },
  {
    id: 'partial-geo',
    from: '213.5 kB',
    to: '213.75 kB',
    date: '2026-10-12',
    cause:
      'C8 default native scratch integration measures 213.591 kB locally. CalcContext exposes a chart-owned on-demand scope, and teardown retires a late-loaded pool; minimal hooks must live beside context construction and unmount even when a trace never requests scratch. The pool and result-ownership scanner remain lazy. Initial full ESM initially exceeded the working-room gate, so histogram binning math was split from shared metadata and loaded on demand, measuring 1.551 kB independently. Final full ESM is 528.113 kB within unchanged 545 kB, 528.65 kB working-room and 560 kB ceiling gates; the IIFE is 699.049/700 kB. Five small partial caps grow by 0.25 kB; no full or lazy cap is raised.',
  },
  {
    id: 'partial-graph',
    from: '241.75 kB',
    to: '242 kB',
    date: '2026-10-12',
    cause:
      'C8 default native scratch integration measures 241.847 kB locally. CalcContext exposes a chart-owned on-demand scope, and teardown retires a late-loaded pool; minimal hooks must live beside context construction and unmount even when a trace never requests scratch. The pool and result-ownership scanner remain lazy. Initial full ESM initially exceeded the working-room gate, so histogram binning math was split from shared metadata and loaded on demand, measuring 1.551 kB independently. Final full ESM is 528.113 kB within unchanged 545 kB, 528.65 kB working-room and 560 kB ceiling gates; the IIFE is 699.049/700 kB. Five small partial caps grow by 0.25 kB; no full or lazy cap is raised.',
  },
  {
    id: 'partial-graph3d',
    from: '229.25 kB',
    to: '229.5 kB',
    date: '2026-10-12',
    cause:
      'C8 default native scratch integration measures 229.276 kB locally. CalcContext exposes a chart-owned on-demand scope, and teardown retires a late-loaded pool; minimal hooks must live beside context construction and unmount even when a trace never requests scratch. The pool and result-ownership scanner remain lazy. Initial full ESM initially exceeded the working-room gate, so histogram binning math was split from shared metadata and loaded on demand, measuring 1.551 kB independently. Final full ESM is 528.113 kB within unchanged 545 kB, 528.65 kB working-room and 560 kB ceiling gates; the IIFE is 699.049/700 kB. Five small partial caps grow by 0.25 kB; no full or lazy cap is raised.',
  },
  {
    id: 'scatter3d-view-lazy',
    from: 'new',
    to: '10.25 kB',
    date: '2026-10-12',
    cause:
      'C6 scatter3d drawing and world-space axis clipping load on demand, preserving synchronous calc/defaults. The first measurement is 9.65 kB; a new 10.25 kB gate owns the private view chunk, without raising any existing budget.',
  },
  {
    id: 'partial-graph3d',
    from: '229.5 kB',
    to: '230.25 kB',
    date: '2026-10-12',
    cause:
      'C6 scatter3d view separation creates exported scene/mode bridges in the 3D package shared chunk. Removing defaults and spike dependencies trims the first 231.51 kB result to 230.07 kB; the remaining 0.57 kB is charged to this partial, without omitting shared exports from measurement.',
  },
  {
    id: 'iife-3d',
    from: '115 kB',
    to: '116 kB',
    date: '2026-10-12',
    cause:
      'C6 fragment clipping for all scatter3d paths: inverse-window reconstruction, cropped pick cameras, sphere hit depth and accessor-backed text compilers. Shared readiness adapters and removal of redundant primitive loading/cache-key code reduce the first 115.93 kB result to 115.56 kB. The classic 3D add-on inlines these draw-time paths; full initial ESM and main-IIFE budgets are unchanged.',
  },
  {
    id: 'partial-graph3d',
    from: '230.25 kB',
    to: '230.75 kB',
    date: '2026-10-12',
    cause:
      'C6 native Points/Line GPU picking preserves native topology, point attenuation, DPR sizing and occluder depth/color behavior. Clone-based proxies avoid retaining duplicate Three constructors; sharing mesh material setup and using a PICK_POINTS shader define trims the first 230.60 kB measurement to 230.524 kB. The remaining 274-byte overage is charged to graph3d. Geo stays within 213.75 kB, full initial ESM stays below the unchanged working-room gate, and the main IIFE measures 699.89/700 kB without a cap change.',
  },
  {
    id: 'partial-graph3d',
    from: '230.75 kB',
    to: '231.25 kB',
    date: '2026-10-12',
    cause:
      'C6 adaptive scene resolution adds a per-scene motion listener with camera/zoom filtering, idle restoration and cleanup, plus renderer-owned overlapping pixel-ratio leases that preserve updates during motion. Graph3d measures 230.967 kB, a 217-byte overage. Camera snapshots are updated in place and root cap reduction avoids array allocation. Full initial ESM remains within its unchanged working-room gate; main IIFE measures 699.99/700 kB and the 3D add-on 115.89/116 kB. Only this partial cap changes.',
  },
  {
    id: 'iife-3d',
    from: '116 kB',
    to: '116.5 kB',
    date: '2026-10-12',
    cause:
      'C6 cone/bar frustum culling adds conservative RTC-local instance bounds rather than the unit-template bounds. Cone bounds include anchor displacement and a radial envelope under nonuniform/reversed axes; bars include full instance extents and skip missing heights. Unchanged cone transforms skip rescans, and degenerate axes disable culling. The 3D add-on measures 116.289 kB, a 289-byte overage. Full initial ESM, graph3d and the main IIFE stay within unchanged caps; only the add-on cap changes.',
  },
  {
    id: 'partial-decisiontree',
    from: 'new',
    to: '120 kB',
    date: '2026-10-19',
    cause:
      'The decisiontree trace (ADR-030), registered on the runtime (`tracesDecisionTree`) without the graph traces: 117.68 kB measured locally. Its HTML cards, their stylesheet, the Canvas2D painting for image exports, and the tidy tree layout and tree input it shares with `graph`. It is its own entry because neither the full bundle nor `@mk7s/holochart/graph` registers it. Nothing in it is lazy: the cards are built in the first plot.',
  },
  {
    id: 'partial-core-scatter',
    from: '163.25 kB',
    to: '163.75 kB',
    date: '2026-10-19',
    cause:
      'The runtime DOM layer for traces (ADR-030): `TracePlotContext.domLayer` (create, place, shield presses, remove with the view) and the lookup of views that paint into image exports, 0.35 kB in every runtime entry (163.24 → 163.60 kB measured locally). Not lazy: plotContext hands the layer out synchronously and a view asks for it in `create`. The composite step of the export stays in the lazily loaded export chunk.',
  },
  {
    id: 'partial-graph3d',
    from: '231.25 kB',
    to: '231.75 kB',
    date: '2026-10-19',
    cause:
      'The runtime DOM layer for traces (ADR-030), as for partial-core-scatter: 0.33 kB in every runtime entry (231.06 → 231.40 kB measured locally). Not lazy for the same reason; the export composite is in the lazy export chunk.',
  },
  {
    id: 'animation-lazy',
    from: '6.4 kB',
    to: '8 kB',
    date: '2026-12-06',
    cause:
      'V3-D1 morphs between 2D and 3D: the runtime pairs traces and tweens z (`anim/flat.ts`) and runs layout tweens that views register (`LayoutTweenContext`, `FlatMorph`). 6.35 → 7.37 kB measured locally. It already lives in the lazy animation chunk, which loads only when a chart animates; the scene camera planning stays in the 3D package. Budget = measured + ~8%.',
  },
  {
    id: 'full',
    from: '545 kB',
    to: '548 kB',
    date: '2026-12-06',
    cause:
      'Raised with full-headroom so the C9 gate stays 97% of this budget. Track D adds 1.97 kB to the initial full ESM (528.56 → 530.53 kB locally): the V3-D1 layout-tween hooks views register at create, the V3-D2 objects contract (`addObject`, `Viewport.dataTransform`; placement and picking are already a lazy chunk), and the V3-D3 `layout.effects` attributes, defaults and component (the shaders and passes are lazy). The 560 kB hard ceiling is unchanged.',
  },
  {
    id: 'full-headroom',
    from: '528.65 kB',
    to: '531.56 kB',
    date: '2026-12-06',
    cause:
      '97% of the raised 548 kB full budget, so the gate still keeps 3% working room. Track D: 528.56 → 530.53 kB measured locally, as in the `full` line of this date. What could load lazily already does: animation, object placement and picking, and the presentation effects.',
  },
  {
    id: 'iife',
    from: '700 kB',
    to: '712.5 kB',
    date: '2026-12-06',
    cause:
      'The single-file 2D script inlines every lazy chunk, so lazy code counts here in full. Track S took it from ~700 to 709.11 kB locally (V3-S1 GPU aggregation and level of detail, V3-S2 streaming, V3-S4 shared renderer contexts), not broken down per item. Track D adds 3.09 kB (→ 712.2 kB): the D1 flat morph and layout tweens, the D2 objects contract and its placement chunk, and the `layout.effects` component. The presentation effects (render and view chunks) are routed to the 3D add-on instead (`scripts/build/iife-split.ts`), which saved 2.96 kB here.',
  },
  {
    id: 'iife-3d',
    from: '116.5 kB',
    to: '121 kB',
    date: '2026-12-06',
    cause:
      'Track D 3D code: 116.73 → 120.43 kB locally. The V3-D1 scene morph planning (`scene/morph.ts`), V3-D2 scene objects, and the V3-D3 presentation effects (contact shadows and SSAO shaders and passes, and the 2.5D effects view), which moved here from the 2D script so pages without 3D do not load them. This is the add-on that only 3D pages load.',
  },
  {
    id: 'geo-globe-elevation-lazy',
    from: 'new',
    to: '1.2 kB',
    date: '2026-12-08',
    cause:
      'V4-L bundle verification: prism geometry now loads only for a choropleth with positive elevation. The base globe limit remains unchanged and now excludes the optional feature.',
  },
  {
    id: 'graph-link-bundling-lazy',
    from: 'new',
    to: '6 kB',
    date: '2026-12-08',
    cause:
      'V4-L bundle verification: ordinary off-thread graph layouts no longer download the local hierarchical and force-directed bundlers. Preserve the layout-client limit and measure the deferred graph bundlers separately.',
  },
  {
    id: 'graph-layout-fallback-lazy',
    from: 'new',
    to: '4.5 kB',
    date: '2026-12-08',
    cause:
      'V4-L bundle verification: a graph with a working browser layout worker does not fetch the main-thread handler. Keep the fallback gated separately and keep the standalone worker limit unchanged.',
  },
  {
    id: 'geo-globe-flow-lazy',
    from: 'new',
    to: '2 kB',
    date: '2026-12-08',
    cause:
      'V4-L bundle verification: particle animation for scattergeo on a 3D globe now loads only when line.flow is enabled. Measure this separately while keeping the existing globe and initial-entry limits.',
  },
  {
    id: 'iife-geo',
    from: 'new',
    to: '140 kB',
    date: '2026-12-08',
    cause:
      'ADR-026 / V2-G4: the geo add-on script, so script-tag pages and the headless exporter (which loads only the script-tag build) can draw scattergeo and choropleth. Measured 136.09 kB minified plus level-9 gzip: the geo package, d3-geo, d3-geo-projection, topojson-client, the country-names table and the 1:110m basemap (about 41 kB of it), inlined because a classic script cannot load lazy chunks. The 1:50m data stays in two JSON files next to the script, fetched on demand. three.js, core, the runtime and render come from the main script; the main script and the 3D add-on budgets are unchanged.',
  },
  {
    id: 'traces-map',
    from: 'new',
    to: '142 kB',
    date: '2026-12-08',
    cause:
      'Tile maps (@mk7s/holochart-traces-map): scattermap, choroplethmap and densitymap, with their mapbox aliases and the MapLibre subplot. Measured 135.5 kB minified plus level-9 gzip for the whole package entry, including core, runtime and render; MapLibre (about 298 kB) is a lazy chunk loaded when the first map draws. Budget = measured plus about 5%. No other budget changes.',
  },
  {
    id: 'iife-share',
    from: 'new',
    to: '23 kB',
    date: '2026-12-08',
    cause:
      'V4-L keeps the Share dialog and payload codec out of the initial classic script. This separately measured companion is fetched on the first Share click and weighed 21.48 kB minified plus level-9 gzip.',
  },
  {
    id: 'iife-raster-export',
    from: 'new',
    to: '3 kB',
    date: '2026-12-08',
    cause:
      'BW-34 keeps the canvas export and PNG, JPEG and WebP metadata writers out of the initial classic script. The companion is loaded on the first raster export and inlined for offline notebook widgets.',
  },
  {
    id: 'iife-selection',
    from: 'new',
    to: '4 kB',
    date: '2026-12-08',
    cause:
      'BW-27 defers the classic selection view until a chart has a box or lasso selection. It uses the runtime and rendering primitives already present in the main script.',
  },
  {
    id: 'iife-pptx-export',
    from: 'new',
    to: '10 kB',
    date: '2026-12-08',
    cause:
      'V4-S2 keeps the OOXML picture deck writer and ZIP compressor in a companion loaded only for PPTX.',
  },
  {
    id: 'iife-slides',
    from: 'new',
    to: '3 kB',
    date: '2026-12-08',
    cause:
      'V4-S5 keeps the slide selector and clipboard UI in a companion loaded by Share, so the initial classic script and the Share codec keep their existing limits.',
  },
  {
    id: 'iife-a11y',
    from: 'new',
    to: '7 kB',
    date: '2026-12-08',
    cause:
      'V4-L keeps chart descriptions, insights and the visible data table in a companion first used when their output is requested. It weighed 6.58 kB minified plus level-9 gzip. The initial classic script keeps its existing budget.',
  },
  {
    id: 'iife-keyboard',
    from: 'new',
    to: '3.1 kB',
    date: '2026-12-12',
    cause:
      'V2-F5 ships the classic trace keyboard builders as an on-demand companion. The built companion measures 2.73 kB minified plus level-9 gzip. The initial classic script keeps its existing budget.',
  },
  {
    id: 'iife-table',
    from: 'new',
    to: '8.5 kB',
    date: '2026-12-12',
    cause:
      'V2-F5 loads the classic table renderer when a visible table first draws. The companion includes formatted descriptions and keyboard scrolling and measures 8.11 kB minified plus level-9 gzip. The initial classic script keeps its existing budget.',
  },
  {
    id: 'iife-sankey',
    from: 'new',
    to: '13.5 kB',
    date: '2026-12-13',
    cause:
      'V2-F3 defers classic Sankey drawing to a first-use companion. It includes node and link primitives, drag handling and flow particles, and measures 13.13 kB with level-9 gzip on Node 22. The initial classic script keeps its existing budget.',
  },
  {
    id: 'iife-presentation',
    from: 'new',
    to: '3.75 kB',
    date: '2026-12-13',
    cause:
      'PL-B4 defers classic contact shadows, ambient occlusion and their component view until a chart enables them. The companion measures 3.49 kB with level-9 gzip on Node 22. This makes room for the native light and material constructors in the existing 3D script budget.',
  },
  {
    id: 'edit-controls-lazy',
    from: 'new',
    to: '3.55 kB',
    date: '2026-12-13',
    cause:
      'V2-F1 loads the DOM editor, position handles, and editable-field builders on the first editable chart. The chunk measures 3.19 kB minified plus level-9 gzip on Node 22. The existing Basic bundle budget stays in place.',
  },
  {
    id: 'headless-optional-traces',
    from: 'new',
    to: '135 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 registers the optional graph, decision tree and distribution traces in a private headless export script. Measured 128.85 kB minified plus level-9 gzip. Only headless figures with these traces load it.',
  },
  {
    id: 'headless-graph-layout-worker',
    from: 'new',
    to: '35 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 serves the installed standalone graph layout worker from the headless page origin. The copy without its source-map reference measures 34.93 kB and uses the graph package worker limit.',
  },
  {
    id: 'headless-graph-link-index-worker',
    from: 'new',
    to: '2.2 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 serves the installed standalone graph link index worker from the headless page origin. The copy without its source-map reference measures 1.99 kB and uses the graph package worker limit.',
  },
  {
    id: 'headless-tile-map',
    from: 'new',
    to: '83 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 registers the optional tile-map traces in a private headless script. The add-on shares the main script’s renderer and trace helpers and measures 80.07 kB minified plus level-9 gzip.',
  },
  {
    id: 'headless-map-maki',
    from: 'new',
    to: '60 kB',
    date: '2026-12-13',
    cause:
      'V3-S1 loads the 56.87 kB gzipped Maki icon table on demand from the headless tile-map page. The separate file uses the existing ESM icon budget and keeps the tile-map entry within 83 kB.',
  },
  {
    id: 'headless-maplibre-entry',
    from: 'new',
    to: '155 kB',
    date: '2026-12-13',
    cause:
      'The installed MapLibre browser entry is served only for tile-map figures. The copy without its source-map reference measures 150.09 kB gzipped.',
  },
  {
    id: 'headless-maplibre-worker',
    from: 'new',
    to: '6.4 kB',
    date: '2026-12-13',
    cause:
      'The installed MapLibre worker loads from the isolated page origin for tile-map figures. It measures 6.11 kB gzipped.',
  },
  {
    id: 'headless-maplibre-css',
    from: 'new',
    to: '11 kB',
    date: '2026-12-13',
    cause:
      'The built-in MapLibre stylesheet is inlined into the headless page for tile-map figures and measures 10.55 kB gzipped.',
  },
  {
    id: 'headless-map-raster',
    from: 'new',
    to: '3.25 kB',
    date: '2026-12-13',
    cause:
      'Headless tile maps use a raster exporter with DOM underlay compositing. It measures 3.12 kB minified plus level-9 gzip.',
  },
  {
    id: 'headless-map-svg',
    from: 'new',
    to: '9.75 kB',
    date: '2026-12-13',
    cause:
      'Headless tile maps use the SVG exporter with DOM underlay compositing. It measures 9.37 kB minified plus level-9 gzip.',
  },
  {
    id: 'mcp',
    from: 'new',
    to: '7.5 kB',
    date: '2026-12-08',
    cause:
      'V4-L7 uses the separately published Node MCP server. Its public export bundles 6.61 kB of handlers and adapters, excluding installed runtime dependencies and generated catalog files. Browser entry points never load it.',
  },
  {
    id: 'export-tools',
    from: 'new',
    to: '12.5 kB',
    date: '2026-12-08',
    cause:
      'The full server export entry now includes local validation, schema, conversion and share helpers as well as Chromium integration, for V3-AG3 and V4-L7. Measured 11.16 kB excluding installed dependencies. The named Chromium rendering API still has its own unchanged 4 kB gate.',
  },
  {
    id: 'pdf-export-lazy',
    from: 'new',
    to: '260 kB',
    date: '2026-12-08',
    cause:
      'The on-demand PDF renderer and its dependencies weighed 253.05 kB. Gate their actual cost separately from the unchanged 49 kB text-engine gate. These bytes are requested only on PDF export, not on first text or chart draw.',
  },
  {
    id: 'csv-export-lazy',
    from: 'new',
    to: '2 kB',
    date: '2026-12-08',
    cause:
      'BW-30 loads the CSV row reader and encoder only on demand. The classic build fetches the encoder from its existing raster companion and retains the same 3 kB companion cap.',
  },
  {
    id: 'chart-insights-lazy',
    from: 'new',
    to: '4 kB',
    date: '2026-12-08',
    cause:
      'BW-08 defers building the structured current view until Chart.insights is called. Measure the view and facts modules separately from the unchanged summary and visible data table budgets.',
  },
  {
    id: 'pie-view-lazy',
    from: 'new',
    to: '6 kB',
    date: '2026-12-08',
    cause:
      'BW-08 keeps pie schemas, calculation and hover synchronous while fetching only the drawing code for a chart that uses pie. The classic script still includes the renderer.',
  },
  {
    id: 'modebar-export-status-lazy',
    from: 'new',
    to: '1 kB',
    date: '2026-12-08',
    cause:
      'BW-30 fetches accessible feedback only for users of the opt-in copy and CSV buttons. Clipboard activation stays synchronous, and the classic build reuses its existing raster companion.',
  },
  {
    id: 'graph-link-index-worker',
    from: 'new',
    to: '2.2 kB',
    date: '2026-12-11',
    cause:
      'V2-B2 link hover adds an optional 2.026 kB worker for the drawn link grid. Keeping it standalone as a companion preserves the existing graph layout worker cap and lets strict-CSP deployments host either file from the same directory.',
  },
  {
    id: 'graph-link-index-lazy',
    from: 'new',
    to: '0.85 kB',
    date: '2026-12-11',
    cause:
      'V2-B2 graph link indexing adds a 0.642 kB lazy client and task adapter, charged separately from the shared worker host. Native and small automatic graphs never fetch this chunk.',
  },
  {
    id: 'render-line-geometry',
    from: 'new',
    to: '0.9 kB',
    date: '2026-12-11',
    cause:
      'V2-D1 builds the CPU line join and dash helpers as an optional render subpath so the SVG serializer can use them without adding them to first paint. The standalone helper measures 805 bytes gzipped.',
  },
  {
    id: 'svg-export-lazy',
    from: 'new',
    to: '9.4 kB',
    date: '2026-12-11',
    cause:
      'V2-D1 uses the on-demand SVG serializer to retain variable line widths, vertex gradients and dash phase alongside the other vector primitives. The serializer and its optional line geometry measure 8.53 kB gzipped in core + scatter. The decision-tree aggregate had reached about 28.66 kB before the independently fetched SVG code had a dedicated cap.',
  },
  {
    id: 'iife-svg-export',
    from: 'new',
    to: '9.25 kB',
    date: '2026-12-11',
    cause:
      'V2-D1 adds editable styled lines to the separately fetched SVG companion. The companion grew from 6.84 to 8.45 kB gzipped, and the main classic script remains 710.26 kB in the same measurement.',
  },
  {
    id: 'map-layout-layers-lazy',
    from: 'new',
    to: '2.1 kB',
    date: '2026-12-11',
    cause:
      'The 1.84 kB map layout adapter translates raster and GeoJSON styles and supplies the default symbol marker. It loads only when a map declares layout layers.',
  },
  {
    id: 'map-overlay-lazy',
    from: 'new',
    to: '2.8 kB',
    date: '2026-12-11',
    cause:
      'The 2.49 kB tile-map overlay and basemap style load when a map opens. Deferring the renderer offsets selection styling and hit testing in the initial map entry.',
  },
  {
    id: 'map-scatter-details-lazy',
    from: 'new',
    to: '13.5 kB',
    date: '2026-12-12',
    cause:
      'V2-E3 loads text placement and named symbols only when requested. The bundle includes the shared text primitive when scatter-map labels are the only consumer of its drawing code.',
  },
  {
    id: 'map-maki-icons-lazy',
    from: 'new',
    to: '60 kB',
    date: '2026-12-12',
    cause:
      'The 215 CC0 Maki 8.2.0 paths shipped for V2-E3 measure 56.86 kB in the production package chunk. The paths load only when a scatter-map trace requests a named icon.',
  },
  {
    id: 'map-attribution-export-lazy',
    from: 'new',
    to: '0.75 kB',
    date: '2026-12-12',
    cause:
      'The map attribution painter wraps and draws provider credits from MapLibre only when a tile map is exported.',
  },
  {
    id: 'map-keyboard-lazy',
    from: 'new',
    to: '0.8 kB',
    date: '2026-12-13',
    cause:
      'V2-F5 shares the 679-byte tile-map keyboard chunk between each trace and its legacy name. It reuses the existing hover anchors and label builders.',
  },
  {
    id: 'map-descriptions-lazy',
    from: 'new',
    to: '1.25 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 adds a 1,061-byte gzipped accessibility chunk with tile-map summaries and bounded data previews. The keyboard chunk keeps its existing budget and the initial map entry remains below its 142 kB limit.',
  },
  {
    id: 'map-density-view-lazy',
    from: 'new',
    to: '3 kB',
    date: '2026-12-13',
    cause:
      'V2-F5 defers the 2,585-byte density-map draw code until a density trace creates a view. Map defaults and calculation remain synchronous and the existing readiness gate waits for the view. The initial map package measures 141,228 bytes against its unchanged 142 kB limit.',
  },
  {
    id: 'map-scatter-density-lazy',
    from: 'new',
    to: '1.5 kB',
    date: '2026-12-13',
    cause:
      'V3-S1 loads the 1.16 kB gzipped marker and density switching code only when a scatter map opts into marker aggregation. It shares the existing density renderer and paging code.',
  },
  {
    id: 'runtime-describe-data',
    from: 'new',
    to: '3 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 exposes the runtime description pipeline without a renderer through an internal Node subpath. Its initial code measures 2,614 bytes gzipped with external packages excluded.',
  },
  {
    id: 'headless-map-description-data-lazy',
    from: 'new',
    to: '0.75 kB',
    date: '2026-12-13',
    cause:
      'V3-AG3 lazily loads the 372-byte Node adapter for tile-map descriptions. The adapter checks the input before running defaults, calculation, and description in Node.',
  },
  {
    id: 'iife-objects',
    from: 'new',
    to: '5 kB',
    date: '2026-12-13',
    cause:
      'V3-D2 projected line clipping took the main classic script from 711,568 to 712,848 gzipped bytes. The classic build now fetches placement and picking on first use, as ESM already did. The companion measures 3.60 kB with lines and 4.53 kB in the mesh clipping build. The initial 5 kB gate covers both.',
  },
  {
    id: 'element-esm',
    from: 'new',
    to: '2 kB',
    date: '2026-12-13',
    cause:
      'V2-G1 measures the custom element entry separately from the full chart bundle it imports. Its property, event and lifecycle adapter measured 1.29 kB gzipped in the first build.',
  },
  {
    id: 'iife-element',
    from: 'new',
    to: '1.5 kB',
    date: '2026-12-13',
    cause:
      'V2-G1 measures the optional classic custom element script at 901 bytes gzipped. It registers the element using the main script and adds no bytes to that script.',
  },
  {
    id: 'element-startup-esm',
    from: 'new',
    to: '1 kB',
    date: '2026-12-13',
    cause:
      'PL-P2 loads the element viewport and interaction triggers, markup figure reader, and poster animation outside the initial ESM entry. It measures about 0.90 kB gzipped.',
  },
  {
    id: 'element-startup-classic',
    from: 'new',
    to: '1 kB',
    date: '2026-12-13',
    cause:
      'PL-P2 loads the same element startup code from beside the classic script. It measures about 0.87 kB gzipped, and the classic element retains its 1.5 kB cap.',
  },
  {
    id: 'map-density-pages-lazy',
    from: 'new',
    to: '1.5 kB',
    date: '2026-12-13',
    cause:
      'V3-S1 loads the 1.12 kB of page bounds, reusable WebGL buffer slots and weighted radius packing only for density maps above 16,777,216 samples. The ordinary density view keeps its 3 kB budget.',
  },
  {
    id: 'link-esm',
    from: 'new',
    to: '2.25 kB',
    date: '2026-12-13',
    cause:
      'V2-F2 adds a separate entry for linked hover, range and selection. The built helper measures 1.933 kB gzipped and has no runtime imports. Allow 2.25 kB for the entry.',
  },
  {
    id: 'map-scatter-view-lazy',
    from: 'new',
    to: '2.35 kB',
    date: '2026-12-13',
    cause:
      'V2-F3 loads scatter-map drawing only when a scatter map is plotted. The view measures about 2.1 kB gzipped and the map package initial bundle stays within its 142 kB budget with the new camera controls.',
  },
  {
    id: 'host-template-lazy',
    from: 'new',
    to: '2.2 kB',
    date: '2026-12-13',
    cause:
      'V2-F6 loads CSS variable resolution and colour-scheme observers when a figure uses a responsive template. The published runtime chunk measures 2.44 kB gzipped before application minification.',
  },
  {
    id: 'colorbar-view-lazy',
    from: 'new',
    to: '0.75 kB',
    date: '2026-12-13',
    cause:
      'PL-R4 loads the colorbar view when a visible trace needs a scale. Layout still measures colorbars before drawing. The Basic ESM app bundles a 0.655 kB gzip view.',
  },
  {
    id: 'iife-colorbar',
    from: 'new',
    to: '2.05 kB',
    date: '2026-12-13',
    cause:
      'PL-R4 moves classic colorbar drawing to a 1.820 kB gzip companion. It uses the scene layout, editor and rendering primitives from the main script.',
  },
  {
    id: 'legend-view-lazy',
    from: 'new',
    to: '4 kB',
    date: '2026-12-13',
    cause:
      'PL-R4 loads legend drawing and toggling when a figure displays a legend. The Basic app bundles 3.645 kB gzipped for this view. Legend margins are still measured before drawing.',
  },
  {
    id: 'iife-legend',
    from: 'new',
    to: '10.1 kB',
    date: '2026-12-13',
    cause:
      'PL-R4 moves drawing, scrolling and keyboard actions to a 9.180 kB gzip companion. The main classic script falls from 712.427 to 707.285 kB gzipped.',
  },
  {
    id: 'partial-core-scatter',
    from: '163.75 kB',
    to: '164 kB',
    date: '2026-12-15',
    cause:
      'LAND-2 removes polynomial-time regular expressions that code scanning flagged on figure text (hover templates and <extra>, rich-text tags, number cleaning, subplot keys, dash and shadow lengths): crafted strings of 20,000 characters took 0.3 to 2.4 s each. The linear versions, already reduced from 87 B, add 37 B gzipped (164.04 to 164.07 kB measured locally); CI measured 163.74 of 163.75 kB before. Not lazy: they parse every figure.',
  },
  {
    id: 'iife-share',
    from: '23 kB',
    to: '23.25 kB',
    date: '2026-12-15',
    cause:
      'The same linear parsers (LAND-2), in the core validation and untrusted-figure guard the Share companion carries: 27 B gzipped (23.02 kB measured locally); CI measured 22.99 of 23 kB before.',
  },
  {
    id: 'trace-a11y-lazy',
    from: '4.6 kB',
    to: '4.65 kB',
    date: '2026-12-16',
    cause:
      'rolldown 1.4 (through Vite 8.4, dev-tooling update #70) emits these chunks 20 B larger gzipped with no source change: CI measured 4.59 kB on main, 4.61 kB with rolldown 1.4. Already lazy.',
  },
  {
    id: 'iife-svg-export',
    from: '9.25 kB',
    to: '9.3 kB',
    date: '2026-12-16',
    cause:
      'rolldown 1.4 (through Vite 8.4, dev-tooling update #70) emits the companion 40 B larger gzipped with no source change: CI measured 9.23 kB on main, 9.27 kB with rolldown 1.4. Already loaded on demand.',
  },
  {
    id: 'partial-core-scatter',
    from: '164 kB',
    to: '166 kB',
    date: '2026-12-17',
    cause:
      'd3-array 3.2.5, d3-color 3.1.1, d3-format 3.1.3, d3-time 3.1.1, d3-time-format 4.1.1 and d3-geo 3.1.2 (Dependabot #71) export one pre-bundled dist/*.mjs instead of their src/ modules, and less of it is tree-shaken: CI measured 163.58 kB on main and 165.69 kB with them (+2.11 kB). Core formats numbers, dates and colours with them up front; not lazy.',
  },
  {
    id: 'partial-geo',
    from: '213.75 kB',
    to: '214.5 kB',
    date: '2026-12-17',
    cause:
      'The same d3 packaging change (Dependabot #71), with d3-geo: CI measured 212.47 kB on main and 214.19 kB with it (+1.72 kB). Not lazy.',
  },
  {
    id: 'iife-share',
    from: '23.25 kB',
    to: '24.25 kB',
    date: '2026-12-17',
    cause:
      'The same d3 packaging change (Dependabot #71), through the core colour and number formatting the Share companion carries: CI measured 22.92 kB on main and 23.99 kB with it (+1.07 kB). Already on demand.',
  },
  {
    id: 'partial-basic',
    from: '257 kB',
    to: '257.5 kB',
    date: '2026-12-18',
    cause:
      'CHART-1 minor tick labels (`ticklabelindex`): 257.50 \u2192 257.91 kB locally against main built the same way (+0.41 kB, all core: selecting labels among the minor ticks in `ticksOf`, and the date-format period check), about 257.26 kB on CI. Not lazy: it runs synchronously in tick computation. A table-driven rewrite of the new date-format check saved no measurable bytes. The other partials grow by about 0.02 kB and stay within their budgets. The raise leaves about 0.24 kB above the expected CI size.',
  },
  {
    id: 'decisiontree-lazy',
    from: '28 kB',
    to: '28.5 kB',
    date: '2026-12-20',
    cause:
      'REVIEW-2 untrusted-figure fixes, in the on-demand untrusted guard this entry measures: template `imagedefaults`, style rules\u2019 `marker.image` and `regex` conditions, decision-tree card links, and link removal that cannot join text into a new tag. 27.91 \u2192 28.27 kB locally against main built the same way (+0.36 kB); CI measured 27.91 kB on main, the same as locally. Already on demand: it loads only for `config.untrusted`. Replacing a `parsePath` call with a regex saved 32 B. The other partials grow by 0.05 to 0.09 kB and stay within their budgets.',
  },
  {
    id: 'headless-maplibre-entry',
    from: '155 kB',
    to: '278 kB',
    date: '2026-12-23',
    cause:
      'LAND-7 updates MapLibre from 6.11.2 to 6.23.1. Since 6.13 its browser module and its worker are self-contained on purpose (maplibre-gl-js #8621: a stale cached worker crashed the map after an upgrade), so `maplibre-gl-shared.mjs` (153 kB limit) is no longer shipped and its code is in this file. Measured 270.27 kB gzipped. Only tile-map figures load it.',
  },
  {
    id: 'headless-maplibre-worker',
    from: '6.4 kB',
    to: '148 kB',
    date: '2026-12-23',
    cause:
      'LAND-7: the MapLibre 6.23.1 worker carries its own copy of the code it used to import from `maplibre-gl-shared.mjs`. Measured 143.95 kB gzipped. The three script limits together go from 314.4 to 426 kB.',
  },
  {
    id: 'iife',
    from: '712.5 kB',
    to: '550 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 moved the statistics, scientific, hierarchy, financial and Express code out of the default script, which loads them when a figure needs them. The core including three.js measured 538.54 kB minified plus level-9 gzip, against 708.58 kB for the 2D script before. Gate the smaller core separately from the companions and the offline build.',
  },
  {
    id: 'iife-all',
    from: 'new',
    to: '2050 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 1985.64 kB minified plus level-9 gzip for the single-file script for offline pages, with fonts, full geo data, workers, the table and Sankey views and exports embedded. The limit leaves 3% for the fonts and data it carries.',
  },
  {
    id: 'iife-stats',
    from: 'new',
    to: '68 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 64.97 kB minified plus level-9 gzip for statistical traces and the grid and contour code shared with the scientific companion.',
  },
  {
    id: 'iife-sci',
    from: 'new',
    to: '32.5 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 31.06 kB minified plus level-9 gzip for scientific traces, with the shared grid and contour code external to this script.',
  },
  {
    id: 'iife-hier',
    from: 'new',
    to: '31.5 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 29.58 kB minified plus level-9 gzip for hierarchy traces, with three.js, the chart runtime and the Sankey view (its own companion) shared with core.',
  },
  {
    id: 'iife-finance',
    from: 'new',
    to: '27 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 25.61 kB minified plus level-9 gzip for financial traces, with the price view and streaming math still on demand.',
  },
  {
    id: 'iife-express',
    from: 'new',
    to: '33.5 kB',
    date: '2026-12-18',
    cause:
      'SPLIT-2 measured 32.16 kB minified plus level-9 gzip for tabular figure constructors and transforms, loaded explicitly rather than before first paint.',
  },
  {
    id: 'render-line-splice',
    from: 'new',
    to: '1.5 kB',
    date: '2026-12-24',
    cause:
      'PERF-5 moves the streaming edit of a drawn line out of the line primitive into an optional render subpath that scatter loads on the first append. It takes about 0.8 kB off core + scatter, basic and core + geo, which pays for exact positions at extreme zoom.',
  },
  {
    id: 'render-marker-gradient',
    from: 'new',
    to: '3 kB',
    date: '2026-12-25',
    cause:
      'CHART-4 adds marker.gradient: the shader change and its attributes sit in an optional render subpath that scatter and the legend load for figures that use it. About 1.4 kB of it is the marker shape table, which this entry counts and charts with markers have loaded already.',
  },
  {
    id: 'modebar-view-lazy',
    from: 'new',
    to: '7.1 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-6 loads the modebar toolbar when a chart shows one. The Basic app bundles 6.77 kB gzipped for it, which it no longer downloads with the first chart.',
  },
  {
    id: 'annotations-view-lazy',
    from: 'new',
    to: '3.8 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-6 loads annotation drawing and dragging when a figure has an annotation. The Basic app bundles 3.63 kB gzipped for it, which it no longer downloads with the first chart.',
  },
  {
    id: 'iife',
    from: '550 kB',
    to: '556 kB',
    date: '2026-12-23',
    cause:
      'SPLIT-3 puts the regular Latin subset of the default font (11.4 kB as a file) in the script, so a plain chart no longer fetches the 134 kB regular face. Measured 542.34 to 555.44 kB minified plus level-9 gzip. The first frame of nearly every chart needs this font, so loading it on demand would bring the request back.',
  },
  {
    id: 'text-engine-lazy',
    from: '49 kB',
    to: '57 kB',
    date: '2026-12-23',
    cause:
      'SPLIT-3 ships the same regular Latin subset in the text engine chunk, instead of a separate 86 kB font chunk before the first label, with the table of the other faces and their loader. Measured 44.35 to 56.16 kB. The other subsets and the full faces are still separate chunks.',
  },
  {
    id: 'partial-geo',
    from: '214.5 kB',
    to: '215 kB',
    date: '2026-12-23',
    cause:
      'SPLIT-3 decides synchronously, while labels are measured, whether the small face covers a text or a full face has to load. Measured 214.43 to 214.53 kB after the loader and font table moved to the text engine chunk.',
  },
  {
    id: 'svg-export-lazy',
    from: '9.4 kB',
    to: '9.5 kB',
    date: '2026-12-23',
    cause:
      'SPLIT-3 reads the bytes of the built-in faces from the page, now that they have no URL to fetch. Measured 9.36 to 9.43 kB.',
  },
  {
    id: 'subpath-core',
    from: 'new',
    to: '208.5 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 measured 206.58 kB for @mk7s/holochart/core without three.js: the runtime, every component, the themes and the named colorscales, and no trace.',
  },
  {
    id: 'subpath-scatter',
    from: 'new',
    to: '238 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 measured 235.84 kB for @mk7s/holochart/core with /scatter, without three.js. The story aims at 175 kB by loading components, themes and validation on demand.',
  },
  {
    id: 'iife-graph',
    from: 'new',
    to: '109 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-2 measured 106.06 kB minified plus level-9 gzip for the graph, chord and decisiontree traces with their layouts and the point-index and worker transport code they copy; three.js, the runtime and render come from the core script.',
  },
  {
    id: 'iife-graph3d',
    from: 'new',
    to: '39.5 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-2 measured 38.27 kB minified plus level-9 gzip for the graph3d trace and its 3D layouts; the scene comes from the 3D add-on, so 2D graphs never fetch this.',
  },
  {
    id: 'iife-map',
    from: 'new',
    to: '23 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-2 measured 22.32 kB minified plus level-9 gzip for the tile-map traces and the map overlay; MapLibre and the icons are files of their own.',
  },
  {
    id: 'iife-map-icons',
    from: 'new',
    to: '58 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-2 measured 56.33 kB minified plus level-9 gzip for the Maki icon paths, fetched only for a map marker with a named symbol.',
  },
  {
    id: 'map-clusters-lazy',
    from: 'new',
    to: '1.7 kB',
    date: '2026-12-27',
    cause:
      'CHART-9 measured 1.29 kB for the grouping behind `scattermap` clusters, loaded only for a trace with `cluster`.',
  },
  {
    id: 'iife-map-clusters',
    from: 'new',
    to: '1.7 kB',
    date: '2026-12-27',
    cause:
      'CHART-9 measured 1.29 kB minified plus level-9 gzip for the same grouping as a file of its own, so that the tile-map script keeps its unchanged 23 kB budget.',
  },
  {
    id: 'iife-carpet',
    from: 'new',
    to: '7.6 kB',
    date: '2026-12-28',
    cause:
      'CHART-11 adds carpet plots as a script of their own, fetched for figures with a carpet (7.26 kB measured minified plus level-9 gzip), so that the full scientific script keeps its unchanged 37 kB budget.',
  },
  {
    id: 'iife-map-layers',
    from: 'new',
    to: '2.1 kB',
    date: '2026-12-27',
    cause:
      'CHART-9 moved `layout.map.layers` out of the tile-map script, to make room for the missing map attributes in its unchanged 23 kB budget. Measured 1.86 kB minified plus level-9 gzip, fetched only for a map with layout layers.',
  },
  {
    id: 'iife-maplibre',
    from: 'new',
    to: '280 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-2 measured 270.31 kB minified plus level-9 gzip for MapLibre 6 exactly as published, fetched when the first tile map is drawn.',
  },
  {
    id: 'iife-maplibre-worker',
    from: 'new',
    to: '150 kB',
    date: '2026-12-24',
    cause:
      "SPLIT-2 measured 144.16 kB minified plus level-9 gzip for MapLibre's own worker exactly as published, which it starts from next to its module.",
  },
  {
    id: 'subpath-core',
    from: '208.5 kB',
    to: '199 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-6 loads the modebar and annotation views on demand, which takes them out of /core too. Measured 206.58 to 196.78 kB.',
  },
  {
    id: 'subpath-scatter',
    from: '238 kB',
    to: '228.5 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-6 loads the modebar and annotation views on demand, which takes them out of /core too. Measured 235.84 to 226.31 kB.',
  },
  {
    id: 'subpath-core',
    from: '199 kB',
    to: '163 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 loads every component but the axes, titles and modebar, the themes and the named color scales when a figure uses them. Measured 196.78 to 160.82 kB.',
  },
  {
    id: 'subpath-scatter',
    from: '228.5 kB',
    to: '192.5 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 loads every component but the axes, titles and modebar, the themes and the named color scales when a figure uses them. Measured 226.30 to 190.34 kB.',
  },
  {
    id: 'render-line-append',
    from: 'new',
    to: '1.5 kB',
    date: '2026-12-24',
    cause:
      'PERF-2 appends price bars to a drawn line. Its own render subpath keeps the code in the finance chunks and out of the classic core script, which carries everything the render entry exports.',
  },
  {
    id: 'interactions-lazy',
    from: 'new',
    to: '15.2 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 loads hover, clicks, drags and hover labels once the chart is drawn. The code left the first download of every entry. Measured 14.21 kB; budget is measured + about 7 %.',
  },
  {
    id: 'subpath-core',
    from: '163 kB',
    to: '146 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 loads hover, clicks, drags and hover labels once the chart is drawn. Measured 160.83 to 144.77 kB.',
  },
  {
    id: 'subpath-scatter',
    from: '192.5 kB',
    to: '175 kB',
    date: '2026-12-24',
    cause:
      'SPLIT-4 loads hover, clicks, drags and hover labels once the chart is drawn. Measured 190.33 to 174.66 kB; 175 kB is the goal of the story.',
  },
  {
    id: 'annotations-view-lazy',
    from: '3.8 kB',
    to: '4.7 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-7 moves the arrow geometry, which only annotations use, out of the first download and into this chunk. Measured 3.68 to 4.49 kB here, while /core drops 144.78 to 144.07 kB.',
  },
  {
    id: 'iife',
    from: '556 kB',
    to: '543.5 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-2 moved the menu, slider and range control views, marker density and animation out of the default script. Measured 554.42 to 527.30 kB minified plus level-9 gzip. The limit keeps 3% of working room.',
  },
  {
    id: 'iife-controls',
    from: 'new',
    to: '19.25 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-2 moved the update menu, slider, range slider and range selector views out of the default script. They measure 18.52 kB gzipped in one file, fetched with the first such control.',
  },
  {
    id: 'iife-density',
    from: 'new',
    to: '11 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-2 moved the marker density code out of the default script. It measures 10.47 kB gzipped and is fetched with the first trace that aggregates its markers.',
  },
  {
    id: 'iife-animation',
    from: 'new',
    to: '8 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-2 moved the animation code out of the default script. It measures 7.59 kB gzipped and is fetched with the first transition or animation frame.',
  },
  {
    id: 'iife-datasets',
    from: 'new',
    to: '35 kB',
    date: '2026-12-29',
    cause:
      'AGENT-4 loads datasets from a URL. The companion holds the CSV, JSON, Arrow and Parquet readers with their decompression, measures 33.2 kB gzipped, and is fetched with the first chart whose dataset has a `url`.',
  },
  {
    id: 'dataset-files-lazy',
    from: 'new',
    to: '35 kB',
    date: '2026-12-29',
    cause:
      'AGENT-4 loads datasets from a URL. The Arrow and the Parquet reader are a chunk each, fetched only for a file of that format; with the loader they measure 33.1 kB gzipped.',
  },
  {
    id: 'iife-editing',
    from: 'new',
    to: '5.25 kB',
    date: '2026-12-28',
    cause:
      'CHART-12 moved the text editing controls out of the default script, to make room there for pie margins and shapes across axes. They measure 5.01 kB gzipped and are fetched with the first editable chart.',
  },
  {
    id: 'subpath-auto',
    from: 'new',
    to: '172.5 kB',
    date: '2026-12-25',
    cause:
      'SPLIT-5 adds `@mk7s/holochart/auto`, which loads each trace type when a figure uses it. It measures 167.6 kB gzipped before any figure, against 145 kB for `/core`: an app bundler keeps in the first chunk the helpers of the shared packages that the lazy types use.',
  },
  {
    id: 'iife-sci',
    from: '32.5 kB',
    to: '37 kB',
    date: '2026-12-25',
    cause:
      'CHART-3 adds the ternary subplot and scatterternary, which reuse the drawing, hover and selection of scatterpolar. The rest is their own schema, defaults, axes, zoom and pan, needed for the first frame of a ternary chart. Measured 30.95 to 36.06 kB.',
  },
  {
    id: 'iife-sankey',
    from: '13.5 kB',
    to: '8.5 kB',
    date: '2026-12-26',
    cause:
      'The companion takes the layout, screen model and hover labels from the hierarchy add-on instead of carrying its own copy (`scripts/build/iife-sankey-shared.ts`): 8.08 kB minified plus level-9 gzip, against 13.13 kB.',
  },
  {
    id: 'iife-carpet',
    from: '7.6 kB',
    to: '11.5 kB',
    date: '2026-12-28',
    cause:
      'CHART-11 adds scattercarpet to the script. It draws with scatter from the main script; the 3.9 kB are its own attributes, clipping to the carpet, line paths, hover and arrows. Only pages with a carpet chart load it. Measured 7.25 to 11.17 kB.',
  },
  {
    id: 'iife-contourcarpet',
    from: 'new',
    to: '5.1 kB',
    date: '2026-12-28',
    cause:
      'CHART-11 adds contours on a carpet as a script of their own (4.87 kB measured minified plus level-9 gzip). They need the contours of the statistical script, which pages with only a carpet should not load, and the scientific script has no room under its unchanged 37 kB budget.',
  },
  {
    id: 'sci-view-lazy',
    from: 'new',
    to: '3.9 kB',
    date: '2026-12-29',
    cause:
      'CHART-11: the drawing of carpets and of ternary axes (3.63 kB measured) loads with the first chart that has one, which makes room for Smith charts under the unchanged budget of the full bundle.',
  },
  {
    id: 'iife-smith',
    from: 'new',
    to: '13.4 kB',
    date: '2026-12-29',
    cause:
      'CHART-11 adds Smith charts as a script of their own (12.76 kB measured minified plus level-9 gzip), because the scientific script has no room under its unchanged 37 kB budget.',
  },
  {
    id: 'smith-view-lazy',
    from: 'new',
    to: '1.95 kB',
    date: '2026-12-29',
    cause:
      'CHART-11: the drawing of Smith axes (1.79 kB measured) loads with the first Smith chart, as that of ternary axes does.',
  },
];

/** Fewest characters a cause can have and still say what grew. */
export const MIN_CAUSE_LENGTH = 40;

const BUDGET = /^(\d+(?:\.\d+)?) kB$/;
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const NO_CAUSE = /^\W*(?:raised\s+)?by\s+(?:owner\s+)?decision\W*$/i;

/** A budget such as `'9.4 kB'` in kB, or NaN. */
export function budgetKB(budget: string | undefined): number {
  const m = budget === undefined ? null : BUDGET.exec(budget);
  return m ? Number(m[1]) : NaN;
}

/**
 * The violations of the policy (see the module comment) by `entries`, given the ledger and the
 * adopted budgets; empty when the budgets are in order. Each is one sentence saying what to do.
 */
export function checkBudgetPolicy(
  entries: readonly Pick<SizeEntry, 'id' | 'limit'>[],
  changes: readonly BudgetChange[] = BUDGET_CHANGES,
  adopted: Readonly<Record<string, string>> = BUDGETS_AT_ADOPTION,
  ceilingKB: number = FULL_ESM_CEILING_KB,
): string[] {
  const out: string[] = [];
  const current = new Map<string, string>(Object.entries(adopted));
  for (const [i, change] of changes.entries()) {
    const where = `Ledger line ${i + 1} (${change.id})`;
    const before = current.get(change.id) ?? 'new';
    if (change.from !== before) {
      out.push(`${where}: "from" is ${change.from}, but the budget before it was ${before}.`);
    }
    const removed = change.to === 'removed';
    if (!removed && Number.isNaN(budgetKB(change.to))) {
      out.push(`${where}: "to" must be a budget like '540 kB', not '${change.to}'.`);
    }
    if (!ISO_DATE.test(change.date)) out.push(`${where}: "date" must be an ISO date.`);
    const cause = change.cause.trim();
    if (cause.length < MIN_CAUSE_LENGTH || NO_CAUSE.test(cause)) {
      out.push(
        `${where}: name the cause (what grew, by how much, why it is not lazy or trimmed), ` +
          `in at least ${MIN_CAUSE_LENGTH} characters.`,
      );
    }
    if (removed) current.delete(change.id);
    else current.set(change.id, change.to);
  }
  const ids = new Set<string>();
  for (const entry of entries) {
    if (entry.limit === undefined) continue;
    ids.add(entry.id);
    const expected = current.get(entry.id);
    if (expected === undefined) {
      out.push(
        `${entry.id}: a new budget (${entry.limit}) needs a ledger line in ` +
          `tests/bundle/size/policy.ts (from: 'new') that names what it measures and why.`,
      );
    } else if (expected !== entry.limit) {
      out.push(
        `${entry.id}: the budget is ${entry.limit}, but the ledger says ${expected}. A budget ` +
          `changes with a line in BUDGET_CHANGES (tests/bundle/size/policy.ts) naming its cause.`,
      );
    }
    if (entry.id === FULL_ESM_ID && !(budgetKB(entry.limit) <= ceilingKB)) {
      out.push(
        `${entry.id}: the budget (${entry.limit}) is over the full ESM bundle's hard ceiling of ` +
          `${ceilingKB} kB. Move code into a lazy chunk or an add-on, or trim; do not raise it.`,
      );
    }
  }
  for (const id of current.keys()) {
    if (!ids.has(id)) {
      out.push(`${id}: the ledger has a budget for it, but entries.ts has no such budgeted entry.`);
    }
  }
  return out;
}

/** Throw when the budgets break the policy (`.size-limit.ts` calls this before measuring). */
export function assertBudgetPolicy(entries: readonly Pick<SizeEntry, 'id' | 'limit'>[]): void {
  const violations = checkBudgetPolicy(entries);
  if (violations.length > 0) {
    throw new Error(
      `Bundle-size budget policy (docs/release/bundle-size.md):\n- ${violations.join('\n- ')}`,
    );
  }
}
