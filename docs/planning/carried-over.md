> **Archived with the documents it lists (2026-12-07).** Generated once by reading their open
> checkboxes; not updated. Current work is in [backlogv2.md](../../backlogv2.md) and
> [backlogv3.md](../../backlogv3.md); see [the planning index](README.md).

# Open items carried over from the archived plans

Every checkbox still open in `plan.md`, `backlog.md` and `backlog-site.md` when they moved to
[`archive/`](archive/), with its section. **Tracked in** names the v2/v3 items whose text cites
the story ID of the checkbox or of its section (a mechanical match on IDs such as `E16.7`,
`S3.1`, `GEO6` or `SITE-26`: a starting point, not a review). Rows with no match are
**untriaged**: they are not in the current backlogs, and may be done, obsolete or still open.
`research.md` has no checkboxes; backlogv2's V2-K1 and V2-K2 cover it.
In all: `plan.md` 168 open (63 matched), `backlog.md` 108 open (25 matched), `backlog-site.md` 11 open (9 matched).

## [`plan.md`](archive/plan.md)

168 open, 63 with a match in v2/v3.

### E0.3 — Dev sandbox `P0` `S` deps: E0.2 · 🟡 Partial (M0)

| Line | Item                                                                                                                                                 | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 417  | Toggles for DPR, theme, and a wireframe debug mode — _deferred: DPR and background done; theme and wireframe toggles need scene access (M1 runtime)_ | untriaged  |

### E0.4 — CI pipeline `P0` `M` deps: E0.1 · 🟡 Partial (M0)

| Line | Item                                                                                                                                                         | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 423  | Artifacts: visual diff report, bundle-size report, benchmark report — _deferred: visual diff done; bundle-size (E21.1) and benchmark (E16.1) jobs are stubs_ | V2-C1      |

### E0.7 — Technical spikes `P0` `L` · 🟡 Partial (M0)

| Line | Item                                                                                                                       | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 441  | Spike C: troika text: 2,000 tick labels, update cost, and memory — _deferred: moved to the M7 benchmarking pass_           | untriaged  |
| 442  | Spike D: scissored multi-viewport rendering with 9 subplots in one context — _deferred: moved to the M7 benchmarking pass_ | untriaged  |
| 444  | Findings written up. ADRs updated to Accepted or Rejected. — _deferred: ADR-004/005 stay Proposed until spikes C/D_        | untriaged  |

### E1.4 — Supply defaults & fullData/fullLayout `P0` `L` deps: E1.3 · ✅ Done (M0)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 485  | Colorway cycling for trace colors. `_index`/`_fullInput` back-references kept. — *deferred: `_index`/`_input` kept; `_fullInput` deferred (would break JSON s… | untriaged  |

### E1.10 — Apache Arrow & DataFrame adapters `P2` `M` deps: E1.6

| Line | Item                                                           | Tracked in |
| ---- | -------------------------------------------------------------- | ---------- |
| 525  | Column vectors mapped zero-copy to typed arrays where possible | V2-G6      |
| 526  | Dictionary-encoded columns mapped to categories                | V2-G6      |

### E2.6 — Fill & polygon primitive `P0` `M` deps: E2.3 · 🟡 Partial (M0)

| Line | Item                                                                                                                                                      | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 575  | Solid color, gradient (`fillgradient`), and pattern fills (via E8.10) — _deferred: solid done; gradient/pattern deferred (`paint` field reserved; E8.10)_ | untriaged  |

### E2.7 — Instanced rectangle / box primitive `P0` `M` deps: E2.3 · 🟡 Partial (M0)

| Line | Item                                                                                                                             | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 581  | `depth > 0` switches to an extruded box geometry with lit materials (see E8.9) — _deferred: `depth` reserved; extrusion is E8.9_ | untriaged  |

### E2.9 — Text primitive (SDF) `P0` `L` deps: E2.3, E0.7 · ✅ Done (M0)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 592  | Font family, size, color, weight, style, variant, and shadow/outline (`textfont.shadow`, `textfont.lineposition`) supported — *deferred: variant and lineposi… | untriaged  |

### E2.10 — Rich text (Plotly pseudo-HTML) `P1` `M` deps: E2.9 · 🟡 Partial (M2 wave 2)

| Line | Item                                                                                | Tracked in |
| ---- | ----------------------------------------------------------------------------------- | ---------- |
| 601  | Optional MathJax/KaTeX-rendered LaTeX via texture (`$...$`), `P3` — _deferred (P3)_ | untriaged  |

### E2.15 — Resource manager `P0` `S` deps: E2.1 · ✅ Done (M0)

| Line | Item                                                                                                                     | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 629  | Debug panel lists live resources per chart — _deferred: sandbox shows `renderer.info`; per-chart resource list deferred_ | untriaged  |

### E3.3 — Tick generation `P0` `L` deps: E3.1 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                             | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 670  | `tickmode: 'auto' \| 'linear' \| 'array' \| 'sync'`, `nticks`, `tick0`, `dtick` (including log `D1`/`D2`/`L<f>` and date `M<n>` forms), `tickvals`/`ticktext` —… | untriaged  |
| 674  | `ticklabelmode: 'instant' \| 'period'` for dates. `ticklabelposition` inside/outside + left/right/top/bottom. `ticklabeloverflow`. `ticklabelstep`. `ticklabel…  | untriaged  |

### E3.4 — Axis rendering `P0` `M` deps: E3.3, E2.5, E2.9 · ✅ Done (M1 wave 2)

| Line | Item                                                                                                                                        | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 683  | `layer: 'above traces' \| 'below traces'` — _deferred: layer works for lines/grid; tick labels still draw above traces with `below traces`_ | untriaged  |

### E3.5 — Date axes `P0` `M` deps: E3.3 · ✅ Done (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 688  | Internal representation: ms since epoch (UTC). Display timezone configurable (`layout.timezone`, `P2`). — *deferred: UTC internally; configurable display tim… | untriaged  |

### E3.10 — Spikelines `P1` `S` deps: E3.4, E6.1 · 🟡 Partial (M3 wave 1)

| Line | Item                                         | Tracked in |
| ---- | -------------------------------------------- | ---------- |
| 716  | Spike labels on the axis (`P2`) — _deferred_ | untriaged  |

### E4.4 — Grid layout helper `P0` `M` deps: E4.3 · 🟡 Partial (M2 wave 1)

| Line | Item                                                                                                                                                        | Tracked in |
| ---- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 744  | Mixed subplot types in specs (`xy`, `scene`, `polar`, `domain`, `ternary`) — `xy` and `domain` work; `scene`, `polar`, `ternary` throw with their milestone | untriaged  |

### E4.6 — Uniform text sizing `P1` `S` deps: E2.9 · 🟡 Partial (M2 wave 2)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 753  | Cross-trace text size negotiation for bar, pie, funnel, treemap, sunburst, and icicle — bar and pie done (`layout.uniformtext`, shared per chart); funnel, tr… | untriaged  |

### E5.4 — Annotations `P0` `M` deps: E2.9, E2.5 · 🟡 Partial (M1 wave 3)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 785  | Plotly gaps: dragging the arrow head doesn't move a tail given in axis units (`axref`/`ayref`), and `clicktoshow` doesn't check the clicked point's axes agai… | untriaged  |
| 786  | 3D scene annotations (anchored to 3D points, projected to screen). See E14.1. — _M6_                                                                           | untriaged  |

### E6.3 — Box & lasso selection `P0` `M` deps: E6.2, E2.13 · 🟡 Partial (M1 wave 2)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 859  | Point-in-rect and point-in-polygon tests on the spatial index (supports 1M points in < 50 ms) — _deferred: not measured yet (M7 benchmarking)_                 | untriaged  |
| 863  | Cross-trace selection (all traces in the subplot) and linked brushing hooks (for SPLOM) — *deferred: cross-trace selection done; SPLOM brushing hooks come wi… | untriaged  |

### E6.4 — Click & double-click events `P0` `S` deps: E2.13 · 🟡 Partial (M1 wave 2)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 868  | Click on legend, annotation, and shape emit their own events (`legendclick`, `clickannotation`, ...) — *deferred: `legendclick`/`legenddoubleclick` done; ann… | untriaged  |

### E6.7 — Editable mode `P2` `M` deps: E5.2, E5.4, E5.5

| Line | Item                                                                                                                                                           | Tracked in   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 883  | `config.edits.{annotationPosition, annotationTail, annotationText, axisTitleText, colorbarPosition, colorbarTitleText, legendPosition, legendText, shapePosit… | V2-A3, V2-F1 |
| 884  | Emits `relayout` with the changed paths                                                                                                                        | V2-A3, V2-F1 |

### E7.2 — Streaming data (`extendTraces` / `prependTraces`) `P0` `M` deps: E7.1, E2.4, E2.5 · 🟡 Partial (M1 wave 3)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 904  | Benchmark: 10 traces × 10k points appending 100 points/frame at 60 fps — *page ready (`_dev/streaming`); measured CPU-only (jsdom) at ~1.4 ms/frame vs ~5.5 m… | untriaged  |

### E8.2 — Color system: colorways, palettes & colorscales `P0` `M` deps: E2.12 · ✅ Done (M2 wave 1)

| Line | Item                                                                                                                                                    | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 945  | Colorblind-safety checker in dev mode (warns when adjacent colorway colors are indistinguishable under deuteranopia simulation), `P2` — _deferred (P2)_ | untriaged  |

### E8.4 — CSS variable & design-token integration `P2` `S` deps: E8.1

| Line | Item                                                                                                       | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------- | ---------- |
| 955  | CSS variables resolved via `getComputedStyle` at defaults time                                             | V2-F6      |
| 956  | `config.watchColorScheme: true` re-resolves on `prefers-color-scheme` or a class change (MutationObserver) | V2-F6      |

### E8.8 — Shader hooks `P2` `M` deps: E2.4, E2.5, E2.11

| Line | Item                                                                                                                           | Tracked in   |
| ---- | ------------------------------------------------------------------------------------------------------------------------------ | ------------ |
| 978  | Named injection points per primitive: `vertex:position`, `vertex:size`, `fragment:color`, `fragment:alpha`, `fragment:discard` | V2-B8, V2-K3 |
| 979  | Uniforms supplied by the user and updated via `chart.setUniform(trace, name, value)`                                           | V2-B8, V2-K3 |
| 980  | Built-in uniforms available: `uTime`, `uResolution`, `uPixelRatio`, `uHovered`, `uSelected`                                    | V2-B8, V2-K3 |
| 981  | Docs cookbook: pulsing markers, heat-glow lines, dissolve-on-deselect                                                          | V2-B8, V2-K3 |

### E8.10 — Patterns & texture fills `P1` `M` deps: E2.6, E2.7 · 🟡 Partial (M4 wave 2)

| Line | Item                                                                                                        | Tracked in |
| ---- | ----------------------------------------------------------------------------------------------------------- | ---------- |
| 993  | Custom texture fill: `marker.texture: { url, repeat, scale }` — _deferred: needs wrap-aware atlas sampling_ | untriaged  |

### E8.12 — Post-processing effects `P2` `M` deps: E2.2

| Line | Item                                                                                                                          | Tracked in   |
| ---- | ----------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 1003 | `layout.effects: { bloom: {strength, radius, threshold}, outline: {onHover, onSelect, color}, ssao, fxaa \| smaa, vignette }` | V2-B8, V2-K3 |
| 1004 | Effects render per viewport and are disabled automatically during export when `effects.export: false`                         | V2-B8, V2-K3 |

### E8.13 — Scene access & custom objects `P1` `S` deps: E2.3

| Line | Item                                                                                                              | Tracked in |
| ---- | ----------------------------------------------------------------------------------------------------------------- | ---------- |
| 1008 | `chart.addObject(object3D, { subplot: 'xy' \| 'scene', coords: 'data' \| 'paper' \| 'world', followZoom: true })` | untriaged  |
| 1009 | `chart.dataToWorld(subplot, {x, y, z})` and `worldToData` helpers                                                 | untriaged  |
| 1010 | Custom objects take part in hover if they provide `userData.hover`                                                | untriaged  |

### E8.14 — Customization guide & cookbook (docs) `P1` `M` deps: E8.1–E8.13, E19.1

| Line | Item                                                                                                                 | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1014 | One page per layer in §8, with a runnable example each                                                               | untriaged  |
| 1015 | "Recreate this chart" cookbook: FiveThirtyEight style, Economist style, the Tufte minimal style, a neon 3D dashboard | untriaged  |

### E9.3 — `scatter`: text mode `P0` `M` deps: E9.1, E2.9 · ✅ Done (M1 wave 2)

| Line | Item                                                                                                                        | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1046 | Label collision culling option (`textoverlap: 'hide' \| 'show'`, a holochart extension, `P2`) — _deferred: P2, not started_ | untriaged  |

### E9.5 — Bubble charts `P0` `S` deps: E9.1 · 🟡 Partial (M2 wave 1)

| Line | Item                                                                                                | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------- | ---------- |
| 1058 | Size legend (a Holochart extension: `marker.sizelegend: { values, title }`), `P2` — _deferred (P2)_ | untriaged  |

### E9.6 — Dot plots & dumbbell / lollipop recipes `P1` `S` deps: E9.1, E3.6 · 🟡 Partial (M1 wave 3)

| Line | Item                                              | Tracked in |
| ---- | ------------------------------------------------- | ---------- |
| 1064 | Optional helper `Holochart.recipes.dumbbell(...)` | untriaged  |

### E10.1 — `histogram` `P1` `L` deps: E9.9 · 🟡 Partial (M3 wave 1)

| Line | Item                                                                                   | Tracked in |
| ---- | -------------------------------------------------------------------------------------- | ---------- |
| 1133 | Rebinning on zoom (`P2`, holochart extension `xbins.adaptive: true`) — _deferred (P2)_ | untriaged  |

### E10.2 — `histogram2d` & density heatmap `P1` `M` deps: E10.1, E11.1 · 🟡 Partial (M3 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1138 | GPU aggregation path for > 1M samples (binning with additive blending into a float render target) — _deferred_: CPU binning ~25 ms per million samples, and a… | untriaged  |

### E10.6 — Strip plot `P1` `S` deps: E10.4 · 🟡 Partial (M3 wave 1)

| Line | Item                                                                                                         | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| 1165 | Beeswarm layout option (a Holochart extension: `jittermode: 'random' \| 'beeswarm'`), `P2` — _deferred (P2)_ | untriaged  |

### E11.1 — `heatmap` `P1` `L` deps: E2.12, E3.4 · 🟡 Partial (M4 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1210 | 4096×4096 heatmap adds <100 ms above matching 2×2 startup, with pan/zoom at 60 fps — C2 restatement (2026-10-12): 316.8 ms total, 145.1 ms baseline, 171.7 ms… | untriaged  |

### E11.6 — Ternary subplot & `scatterternary` `P2` `M` deps: E2.4, E3.3

| Line | Item                                                                                             | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------ | ---------- |
| 1240 | `layout.ternary.{sum, aaxis, baxis, caxis (each with min, title, ticks, grid), bgcolor, domain}` | V2-E4      |
| 1241 | `scatterternary`: `a`, `b`, `c`, `sum`, and all scatter modes and fills                          | V2-E4      |
| 1242 | Ternary contour recipe via `Holochart.ff.ternaryContour` (`P3`)                                  | V2-E4      |

### E11.7 — `quiver` (2D vector field) `P2` `M` deps: E2.4

| Line | Item                                                                                                                                                             | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1246 | Native `quiver` trace (Plotly offers this only as a figure factory): `x`, `y`, `u`, `v`, `sizemode: 'scaled' \| 'absolute' \| 'raw'`, `sizeref`, `anchor: 'tail… | V2-E6      |
| 1247 | Instanced arrow glyphs (single draw call)                                                                                                                        | V2-E6      |
| 1248 | `Holochart.ff.quiver(x, y, u, v, opts)` for Plotly API compatibility                                                                                             | V2-E6      |

### E11.8 — `streamline` (2D) `P2` `M` deps: E2.5

| Line | Item                                                                                                                 | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1252 | RK4 integration over a gridded field. Evenly spaced seeding (Jobard–Lefer) with `density`, `arrowscale`, `minlength` | V2-E7      |
| 1253 | Animated flow option (dash-offset animation via `uTime`, a Holochart extension)                                      | V2-E7      |
| 1254 | `Holochart.ff.streamline(x, y, u, v, opts)` compatibility helper                                                     | V2-E7      |

### E11.9 — Dendrogram `P2` `M` deps: E9.2

| Line | Item                                                                                                                                                          | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1258 | `Holochart.ff.dendrogram(X, { orientation, labels, colorThreshold, linkage: 'single' \| 'complete' \| 'average' \| 'ward', distance })` → scatter line traces | untriaged  |
| 1259 | Recipe: clustered heatmap with dendrograms on two sides                                                                                                       | untriaged  |

### E11.10 — Carpet, `scattercarpet`, `contourcarpet` `P3` `L` deps: E11.2

| Line | Item                                                                                                            | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------- | ---------- |
| 1263 | `carpet` trace: `a`, `b`, `x`, `y`, `aaxis`/`baxis` (with carpet-specific tick/grid attributes), `cheaterslope` | V2-E8      |
| 1264 | `scattercarpet` and `contourcarpet` mapped through the carpet's coordinate transform                            | V2-E8      |

### E12.3 — `candlestick` `P1` `M` deps: E2.7, E12.2 · 🟡 Partial (M4 wave 2)

| Line | Item                                        | Tracked in |
| ---- | ------------------------------------------- | ---------- |
| 1292 | 3D-native: extruded candles (`depth`), `P2` | untriaged  |

### E12.6 — `funnelarea` `P1` `M` deps: E9.11 · 🟡 Partial (M4 wave 2)

| Line | Item                                                                             | Tracked in |
| ---- | -------------------------------------------------------------------------------- | ---------- |
| 1310 | 3D-native: extruded pyramid option (`depth`, `shape: 'pyramid' \| 'cone'`), `P2` | untriaged  |

### E12.7 — `indicator` (number, delta, gauge, bullet) `P1` `L` deps: E2.8, E2.9 · ✅ Done (M4 wave 2)

| Line | Item                                        | Tracked in |
| ---- | ------------------------------------------- | ---------- |
| 1319 | 3D-native gauge (`depth`, `material`), `P2` | untriaged  |

### E13.2 — `sunburst` `P1` `L` deps: E13.1, E2.8 · ✅ Done (M5 wave 0)

| Line | Item                                                               | Tracked in |
| ---- | ------------------------------------------------------------------ | ---------- |
| 1340 | 3D-native: layered extrusion by depth (`depth`, `depthstep`), `P2` | untriaged  |

### E13.3 — `treemap` `P1` `L` deps: E13.1, E2.7 · ✅ Done (M5 wave 1)

| Line | Item                                                                 | Tracked in |
| ---- | -------------------------------------------------------------------- | ---------- |
| 1348 | 3D-native: "city" treemap (tile height encodes a second value), `P2` | untriaged  |

### E13.5 — `sankey` `P1` `XL` → split into E13.5a–c deps: E2.6, E2.7

| Line | Item                                                                                 | Tracked in |
| ---- | ------------------------------------------------------------------------------------ | ---------- |
| 1369 | Extruded ribbons in 2.5D view — _deferred until a 2.5D view exists (E9.10/E9.12/M6)_ | untriaged  |

### E14.4 — `mesh3d` `P1` `L` deps: E14.1, E2.11 · ✅ Done (M6 wave 1)

| Line | Item                                                                       | Tracked in |
| ---- | -------------------------------------------------------------------------- | ---------- |
| 1421 | Load helpers: `Holochart.io.meshFromSTL/OBJ/PLY/GLTF` → mesh3d trace, `P2` | untriaged  |

### E14.6 — `streamtube` `P1` `L` deps: E14.1 · ✅ Done (M6 wave 2)

| Line | Item                                                                                                             | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ---------- |
| 1432 | Animated flow texture (Holochart extension), `P2` — _deferred_; also worker integration, `hovertemplatefallback` | untriaged  |

### E14.11 — 3D performance & quality `P1` `M` deps: E14.2–E14.8

| Line | Item                                                                                                             | Tracked in          |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------------- |
| 1457 | Frustum culling, LOD for huge meshes, progressive refinement during orbit (lower DPR while moving, full on idle) | V2-C6               |
| 1458 | MSAA/FXAA default. Optional SSAO for mesh-heavy scenes (E8.12).                                                  | V2-B8, V2-C6, V2-K3 |

### E15.1 — Geo subplot & projections `P3` `L` deps: E2.6

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1468 | `layout.geo.{projection.{type (all d3-geo projections Plotly supports), rotation, scale, parallels}, scope, showland, landcolor, showocean, oceancolor, showl… | untriaged  |
| 1469 | Topojson basemaps (Natural Earth 110m/50m), lazy-loaded                                                                                                        | untriaged  |

### E15.2 — `scattergeo` `P3` `M` deps: E15.1

| Line | Item                                                                                         | Tracked in |
| ---- | -------------------------------------------------------------------------------------------- | ---------- |
| 1472 | `lat`, `lon`, `locations`, `locationmode`, markers, lines (great-circle interpolation), text | untriaged  |

### E15.3 — `choropleth` `P3` `M` deps: E15.1

| Line | Item                                                                                                                                               | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1475 | `locations`, `z`, `geojson`, `featureidkey`, `locationmode: 'ISO-3' \| 'USA-states' \| 'country names' \| 'geojson-id'`, colorscale, `marker.line` | untriaged  |

### E15.4 — 3D globe (holochart-exclusive) `P3` `L` deps: E15.1, E14.1

| Line | Item                                                                                                                                              | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1478 | `projection.type: 'globe3d'` renders an actual sphere with texture/choropleth draped on it, extruded choropleth "spikes", and arcs between points | untriaged  |

### E15.5 — Tile maps (`scattermap`, `choroplethmap`, `densitymap`) `P3` `XL`

| Line | Item                                                                                         | Tracked in |
| ---- | -------------------------------------------------------------------------------------------- | ---------- |
| 1481 | MapLibre GL integration (shared WebGL context or composited) with the Holochart layer on top | untriaged  |
| 1482 | `densitymap` (heatmap of points) with `radius`                                               | untriaged  |

### E16.1 — Performance budgets & benchmark harness `P0` `M` deps: E0.4

| Line | Item                                                                                                                                    | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1493 | `apps/bench` scenarios: scatter 100k/1M, line 10×100k, bar 10k, heatmap 2048², surface 512², treemap 50k, SPLOM 8×50k, streaming append | V2-C1      |
| 1494 | Metrics: time to first render, update (restyle color), relayout (zoom), pan FPS, memory (JS heap + GPU estimate)                        | V2-C1      |
| 1495 | Results stored per commit. PR comment with the delta. Budget file `perf-budgets.json`.                                                  | V2-C1      |

### E16.2 — Data decimation & LOD `P1` `M` deps: E9.2 · 🟡 Partial (M4 wave 0)

| Line | Item                                                                                                         | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------ | ---------- |
| 1500 | Point-density aggregation fallback for scatter above a threshold (`marker.aggregate: 'auto' \| false`), `P2` | untriaged  |

### E16.4 — Precision (relative-to-center encoding) `P0` `S` deps: E2.4 · ✅ Done (M0)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1509 | Per-trace float64 origin subtracted on the CPU. Camera offset applied in the shader. High/low float split for extreme zoom (`P2`). — *deferred: hi/lo split s… | V2-C4      |

### E16.5 — Web Worker calc `P2` `L` deps: E1.4, ADR-011

| Line | Item                                                                                     | Tracked in |
| ---- | ---------------------------------------------------------------------------------------- | ---------- |
| 1514 | Worker pool with transferable typed arrays. Each trace module declares `calcWorkerSafe`. | V2-B2      |
| 1515 | Progressive rendering: axes/frame render first, traces fill in when calc resolves        | V2-B2      |

### E16.6 — Memory discipline `P0` `S` deps: E2.15

| Line | Item                                                                 | Tracked in |
| ---- | -------------------------------------------------------------------- | ---------- |
| 1519 | Leak test in CI (E20.6). `renderer.info.memory` returns to baseline. | V2-C8      |
| 1520 | Object pools for hover labels, tick labels, and temporary vectors    | V2-C8      |

### E16.7 — Offscreen & headless rendering `P3` `M` deps: E2.1

| Line | Item                                                                          | Tracked in    |
| ---- | ----------------------------------------------------------------------------- | ------------- |
| 1524 | `config.offscreen: true` path (no DOM text; interaction proxied via messages) | V2-C11, V2-C3 |

### E16.9 — Line primitive memory & dash cost `P2` `M` deps: E2.5 · 🟡 Partial (M1 wave 3)

| Line | Item                                                                                                     | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------- | ---------- |
| 1529 | Pack per-vertex colors as normalized u8 and skip them when one color is used                             | untriaged  |
| 1530 | Cheaper dashes: look up the dash interval for the fragment's segment instead of looping over the pattern | untriaged  |
| 1531 | Target (spike B, safe runner): ≤ 2× `Line2` GPU time solid, ≤ 3× dashed at 1M segments (today 5× / 10×)  | untriaged  |

### E16.10 — Marker small-symbol fast path `P3` `S` deps: E2.4

| Line | Item                                                                                                 | Tracked in    |
| ---- | ---------------------------------------------------------------------------------------------------- | ------------- |
| 1535 | Evaluate a `gl_POINTS` / sprite path for small circles (1 vertex instead of 4) and a packed `aStyle` | V2-C11, V2-C3 |
| 1536 | Remaining gap after PR #5: 1.4–1.7× a trivial point shader (spike A)                                 | V2-C11, V2-C3 |

### E16.8 — WebGPU renderer (opt-in) `P3` `L` deps: ADR-009

| Line | Item                                                                             | Tracked in |
| ---- | -------------------------------------------------------------------------------- | ---------- |
| 1540 | Primitives ported to TSL/node materials. GPU-compute binning and marching cubes. | V2-C10     |

### E18.2 — Vector export (SVG/PDF) `P2` `XL` → split before starting deps: E2.4–E2.9

| Line | Item                                                                                                             | Tracked in   |
| ---- | ---------------------------------------------------------------------------------------------------------------- | ------------ |
| 1594 | A parallel "vector backend" that walks the render model (markers, lines, fills, rects, arcs, text) and emits SVG | V2-D1, V2-D2 |
| 1595 | Exact for 2D primitives. 3D subplots embedded as raster images.                                                  | V2-D1, V2-D2 |
| 1596 | PDF via svg → pdf (e.g. `svg2pdf.js`)                                                                            | V2-D1, V2-D2 |

### E18.3 — JSON serialization `P0` `S` deps: E1.1 · 🟡 Partial (M1 wave 3)

| Line | Item                                                                                                                                 | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1602 | Round-trip test over every example — _deferred: examples build their figure inside `run(el)`; needs examples to export their figure_ | untriaged  |

### E18.4 — Plotly figure importer `P1` `L` deps: most trace epics

| Line | Item                                                                                                                              | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1606 | `@mk7s/holochart-compat-plotly`: `fromPlotly(fig) → { figure, report }`. The report lists unsupported attributes and trace types. | V2-E1      |
| 1607 | Run against the plotly.js `test/image/mocks` corpus (MIT-licensed). Coverage % published in docs.                                 | V2-E1      |
| 1608 | Mapping tables maintained next to the schema (`plotlyPath` metadata from E1.1)                                                    | V2-E1      |
| 1609 | `plotly_*` event aliases on the functional API                                                                                    | V2-E1      |

### E18.5 — Framework wrappers `P1` `M` each deps: E1.8

| Line | Item                                                                                                                                             | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1613 | `@mk7s/holochart-react`: `<Chart data layout config frames onClick onHover ... revision />`, with hooks `useChart()` and SSR-safe dynamic import | V2-G2      |
| 1614 | `@mk7s/holochart-vue`, `@mk7s/holochart-svelte`, `@mk7s/holochart-angular` (`P2`)                                                                | V2-G2      |
| 1615 | `<holo-chart>` Web Component (attributes, or a `figure` property for JSON)                                                                       | V2-G2      |

### E18.6 — Server-side / headless image generation `P2` `M` deps: E18.1

| Line | Item                                                                                                                                              | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1619 | `@mk7s/holochart-node` CLI + API using headless Chromium (Playwright) with a warm page pool: `render(figure, { format, width, height }) → Buffer` | V2-D3      |
| 1620 | Docker image                                                                                                                                      | V2-D3      |

### E18.7 — Jupyter / Python bridge (anywidget) `P3` `L` deps: E18.3 · ✅ Implemented ahead of M8 (unpublished)

| Line | Item                                                                                  | Tracked in |
| ---- | ------------------------------------------------------------------------------------- | ---------- |
| 1628 | Publish the Python package after the first npm release (independent of other M8 work) | untriaged  |

### E18.8 — Clipboard & data export `P2` `S` deps: E6.3

| Line | Item                                                   | Tracked in |
| ---- | ------------------------------------------------------ | ---------- |
| 1632 | Modebar button `downloadCSV` and a `copySelection` API | V2-D5      |

### E19.1 — Docs site scaffold `P0` `M` deps: E0.2 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1705 | Deployed on every merge to `main` (preview deploys per PR) — *deferred: published manually with `pnpm docs:publish --deploy` into the mk7s Pages project; CI…  | untriaged  |
| 1706 | Versioned docs served under `mk7s.dev/holochart/v1/`, `…/v2/`, and so on, with `mk7s.dev/holochart/` always pointing to the latest release — *deferred: post-… | untriaged  |
| 1707 | Playground at `mk7s.dev/holochart/playground/`. Gallery at `mk7s.dev/holochart/gallery/`. — *deferred: placeholder pages; playground is E19.6, gallery E19.5…  | V2-I1      |
| 1708 | Versioned docs (dropdown per minor version) once 1.0 ships — _deferred: post-1.0_                                                                              | untriaged  |

### E19.2 — Example format & live embeds `P0` `M` deps: E19.1 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1714 | Deterministic data via a seeded RNG helper (`Holochart.examples.rng(seed)`) and bundled sample datasets (iris, gapminder, stocks, tips, wind, elevation, flig… | untriaged  |

### E19.3 — Schema-driven attribute reference generator `P0` `L` deps: E1.1, E19.1 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1721 | "Used in examples" backlinks computed by statically scanning `examples/` — _deferred: per-trace links only; per-attribute backlinks later_                     | untriaged  |
| 1722 | Machine-readable `plot-schema.json` and JSON Schema published with each release (editor autocomplete for JSON figures) — *deferred: `plot-schema.json` served… | untriaged  |

### E19.4 — Per-chart-type doc page template `P0` `S` deps: E19.2 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1727 | Page lint in CI: required sections present, ≥ 5 examples, every example renders without console errors — *deferred: sections and ≥ 5 examples enforced for `c… | untriaged  |

### E19.6 — Playground `P1` `L` deps: E19.2

| Line | Item                                                                                               | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------- | ---------- |
| 1737 | Monaco with TS types for autocomplete (the generated `.d.ts` loaded into Monaco)                   | V2-I1      |
| 1738 | Modes: JSON figure, TS code, Express                                                               | V2-I1      |
| 1739 | Share via URL (compressed figure in the hash; no server needed). Export to CodeSandbox/StackBlitz. | V2-I1      |
| 1740 | Schema-aware JSON autocomplete and inline validation errors (E1.3)                                 | V2-I1      |

### E19.7 — API reference (TypeDoc) `P0` `S` deps: E1.2 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                   | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1745 | Every public export has a TSDoc comment with an `@example`. Lint rule enforces it. — _deferred: lint rule not written_ | untriaged  |

### E19.8 — Generated reference galleries `P1` `S` deps: E2.4, E8.2

| Line | Item                                                                               | Tracked in |
| ---- | ---------------------------------------------------------------------------------- | ---------- |
| 1749 | Pages generated from the registries (not hand-maintained). Click to copy the name. | untriaged  |

### E19.9 — Tutorials & guides `P1` `L` deps: most epics

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1753 | "Your first chart", "Build a dashboard", "Real-time streaming chart", "From Plotly to Holochart", "Your first 3D surface", "Theming for your brand", "Write a… | untriaged  |
| 1754 | Each tutorial is tested end to end (code blocks extracted and executed in CI)                                                                                  | untriaged  |

### E19.10 — Docs quality gates `P0` `M` deps: E19.3 · 🟡 Partial (M2 wave 2)

| Line | Item                                                                                                                                                          | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1760 | Link checker. Spell checker with a project dictionary. — internal links checked (hard); spell check is a typo list only; external links reported, not fetched | untriaged  |

### E19.11 — LLM-friendly docs `P2` `S` deps: E19.3

| Line | Item                                                                                                      | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------- | ---------- |
| 1764 | `mk7s.dev/holochart/llms.txt` and `mk7s.dev/holochart/llms-full.txt` generated from the schema and guides | untriaged  |

### E19.12 — Changelog & migration guides `P1` `S` deps: E21.3

| Line | Item                                                                                               | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------- | ---------- |
| 1768 | Changesets → changelog pages. Breaking changes get a migration guide with codemods where feasible. | V2-I2      |

### E20.1 — Unit test foundation `P0` `S` deps: E0.1 · ✅ Done (M0)

| Line | Item                                                                                                                                               | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1778 | Vitest with coverage thresholds: `core` ≥ 90%, trace calc ≥ 85% — _deferred: core ≥ 90% enforced; trace-calc ≥ 85% added with trace packages (M1)_ | untriaged  |

### E20.5 — Cross-browser matrix `P1` `M` deps: E20.3

| Line | Item                                                                                                  | Tracked in |
| ---- | ----------------------------------------------------------------------------------------------------- | ---------- |
| 1798 | Nightly smoke run on Chromium, Firefox, WebKit (Playwright), and real devices via BrowserStack (`P2`) | V2-J1      |

### E20.6 — Memory leak tests `P0` `S` deps: E2.15

| Line | Item                                                                                                            | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------- | ---------- |
| 1801 | Create → update ×100 → destroy ×50 loop. Asserts `renderer.info.memory` and listener counts return to baseline. | untriaged  |

### E20.7 — Plotly mock corpus runner `P1` `M` deps: E18.4

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1804 | `tools/mock-runner` renders every plotly.js mock through the importer. Tracks: renders without error, unsupported-attribute count, and (for selected mocks) a… | V2-E1      |

### E20.9 — Bit-exact baseline refresh and exact-diff reporting `P1` `S` deps: E20.3 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1808 | Regenerate line baselines in the pinned CI container: PR #4's `gl_FragCoord` / join-offset changes moved 13–18k pixels (max Δ242) in `lines-*` and `viewports… | untriaged  |
| 1810 | Document that quad-geometry changes shift SwiftShader's fixed-point interpolation (PR #5 finding), so tiny exact diffs are expected there — *deferred: docume… | untriaged  |

### E20.8 — Accessibility audits `P1` `S` deps: E17.*

| Line | Item                                                                 | Tracked in |
| ---- | -------------------------------------------------------------------- | ---------- |
| 1813 | `axe-core` on docs pages and examples. Keyboard-only scenario tests. | untriaged  |

### E21.1 — Partial bundles & registration `P0` `M` deps: E22.2 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                     | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1824 | Prebuilt CDN bundles: `holochart-basic`, `holochart-cartesian`, `holochart-3d`, `holochart-full` — _deferred: only the full IIFE so far_ | untriaged  |

### E22.1 — Trace module contract `P0` `L` deps: E1.1, E2.* · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1861 | Built-in traces use **only** this public contract (enforced by an import-boundary lint rule) — *deferred: contract used exclusively; the import-boundary lint… | V2-B8      |

### E22.2 — Registry `P0` `S` deps: E22.1 · 🟡 Partial (M1 wave 1)

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1864 | `register(...modules)` for traces, components, locales, themes, symbols, colorscales, fonts, and axis/scale types — *deferred: traces, components and templat… | V2-B8      |

### E22.3 — Component plugin contract `P1` `M` deps: E5.*

| Line | Item                                                                                                   | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------ | ---------- |
| 1869 | `ComponentModule { name, layoutSchema, supplyLayoutDefaults, draw(ctx), pushMargin?, onInteraction? }` | untriaged  |

### E22.4 — Custom scale & axis types `P2` `M` deps: E3.1

| Line | Item                                                                                                                                    | Tracked in |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1872 | Register scales such as `symlog`, `sqrt`, `logit`, `probability` (normal-probability plots), and `pow` as additional axis `type` values | V2-B4      |

### E22.5 — Lifecycle hooks `P1` `S` deps: E2.2

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1875 | `beforeDefaults`, `afterDefaults`, `afterCalc`, `beforePlot`, `afterPlot`, `beforerender`, `afterrender`, `destroy`. Hooks can inspect or modify at the docum… | untriaged  |

### E22.6 — Example plugins `P1` `M` deps: E22.1–E22.3

| Line | Item                                                                                                                                                          | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1878 | `@mk7s/holochart-plugin-hexbin` (hexagonal binning trace), `@mk7s/holochart-plugin-horizon` (horizon chart), `@mk7s/holochart-plugin-watermark` (component).… | V2-B8      |

### E23.6 — Express function catalogue `P1` `L` deps: E23.2 + trace epics · 🟡 Partial (M3 wave 3; 3D in M6 wave 3)

| Line | Item                                                                                                                                                          | Tracked in |
| ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1906 | `scatter`, `line`, `area`, `bar`, `timeline`, `pie`, `sunburst`, `treemap`, `icicle`, `funnel`, `funnelArea`, `histogram`, `box`, `violin`, `strip`, `ecdf`,… | untriaged  |

### 14.1 Every Story

| Line | Item                                                                           | Tracked in |
| ---- | ------------------------------------------------------------------------------ | ---------- |
| 2490 | Acceptance criteria met and demonstrated in the dev sandbox or docs            | untriaged  |
| 2491 | Unit tests (and visual/interaction tests where rendering or input is involved) | untriaged  |
| 2492 | Types generated/updated, no `any` in public API                                | untriaged  |
| 2493 | Docs updated (reference is automatic; guides and examples are manual)          | untriaged  |
| 2494 | Changeset added                                                                | untriaged  |
| 2495 | No perf-budget or bundle-size regressions (or an explicit, approved exception) | untriaged  |
| 2496 | Reviewed and approved by ≥ 1 maintainer                                        | untriaged  |

### 14.2 Every Trace Type

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 2500 | **Schema:** every attribute declared with type, default, `editType`, `description`, `plotlyPath` (if applicable), and `animatable` flag                        | untriaged  |
| 2501 | **Defaults & calc:** `supplyDefaults` + `calc` unit-tested, including edge cases (empty data, NaN/null, single point, all-equal values, huge values, dates, c… | untriaged  |
| 2502 | **Rendering:** uses shared primitives. Draw calls independent of point count (or documented otherwise).                                                        | untriaged  |
| 2503 | **Hover:** supports every applicable `hovermode`. `hovertemplate` works. Events carry the full point payload.                                                  | untriaged  |
| 2504 | **Legend:** glyph matches the trace style. Visibility toggling works.                                                                                          | untriaged  |
| 2505 | **Selection:** box/lasso and `selectedpoints` (where applicable)                                                                                               | untriaged  |
| 2506 | **Transitions:** `animatable` attributes interpolate. Enter/exit handled with `ids`.                                                                           | untriaged  |
| 2507 | **Theming:** respects templates, colorway, fonts. Looks correct in light, dark, and high-contrast themes.                                                      | untriaged  |
| 2508 | **Customization:** `arrayOk` attributes accept arrays, style rules, and functions. Material/depth options where 3D-native applies.                             | untriaged  |
| 2509 | **Accessibility:** `describe()` summary implemented. Keyboard navigation between points.                                                                       | untriaged  |
| 2510 | **Performance:** benchmark scenario added with a budget                                                                                                        | untriaged  |
| 2511 | **Docs:** chart-type page following the E19.4 template with ≥ 5 examples, each also a visual baseline and gallery thumbnail                                    | untriaged  |
| 2512 | **Plotly compat:** importer maps the Plotly trace. Relevant plotly.js mocks render.                                                                            | untriaged  |

### 14.3 Every Milestone

| Line | Item                                                                       | Tracked in |
| ---- | -------------------------------------------------------------------------- | ---------- |
| 2516 | All P0 stories for the milestone done. Remaining P1/P2 stories re-triaged. | untriaged  |
| 2517 | Release published with changelog, docs versioned, demo examples updated    | untriaged  |
| 2518 | Parity matrix and roadmap in this file updated                             | untriaged  |

## [`backlog.md`](archive/backlog.md)

108 open, 25 with a match in v2/v3.

### Runtime robustness

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 235  | Follow-up: troika's glyph generator keeps one more WebGL context per page; move it onto the shared context or its JS fallback.                                 | untriaged  |
| 252  | Follow-up (three.js): destroying a chart after a restore logs one `INVALID_OPERATION: delete` console warning per GPU object, because three keeps its pre-los… | untriaged  |

### Browsers, tests and CI

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 296  | A manual pass on real Safari (macOS and iOS) and Firefox with a checklist: text, lines, 3D, touch, export.                                                     | untriaged  |
| 312  | Firefox: the `holochart:mesh` program logs an unused-varying warning, and shadow scenes a depth-texture filtering warning (both draw correctly).               | untriaged  |
| 314  | WebKit: range selector buttons have no `tabindex`, so Tab skips them.                                                                                          | untriaged  |
| 315  | Leak L1: every destroyed chart with its own context leaves its canvas, renderer and lost context object reachable (~25 kB), through a `dispose` listener thre… | untriaged  |
| 318  | Leak L2: on the shared renderer, 1–4 GL buffers stay behind per destroyed chart in 15 of 22 chart families: troika replaces a text batch attribute and orphan… | untriaged  |

### Docs and migration

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 386  | When the text worker or the built-in font is blocked (a CSP without `blob:`), the chart draws without text and the promises of `newPlot` / `react` never sett… | untriaged  |
| 389  | The framework recipes for React, Svelte and Angular and the Next.js / Nuxt snippets are type-checked but were not run in those frameworks (the pages say so);… | untriaged  |
| 392  | The CSP guide corrects the bullets above: also needed are `script-src blob:`, `connect-src blob:`, `font-src blob:` and `style-src 'unsafe-inline'`; `data:`…  | untriaged  |
| 395  | `config.debug` is in the schema but nothing reads it.                                                                                                          | untriaged  |

### API surface

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 465  | `stripInternal` is off, because an `@internal` entry export breaks the declaration build; a post-bundle step strips `@internal` members only. Two unreference… | untriaged  |
| 468  | The declaration build is not reproducible: inferred unions come out in different orders between clean builds in 4 to 5 packages (noted in ADR-015; the report… | untriaged  |
| 470  | 123 internal types still leak through public signatures (166 before), none with bundler-made names.                                                            | untriaged  |
| 472  | Classification calls to review before the freeze: trace `*Attributes` schemas and `*Calc` types are experimental; the traces-3d scene pick and hover API is i… | untriaged  |
| 475  | `chart.three.root` is experimental; the Dashboards guide reaches the canvas through `chart.element.querySelector('canvas')`.                                   | untriaged  |

### Accessibility and i18n

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 501  | The script-tag build has no stops for the 2D families: with them `holochart.iife.min.js` was at 689.6 of 690 kB. `scriptWithoutTraceA11yPlugin` in `packages/… | untriaged  |
| 505  | No point stops for surface, mesh3d, cone, streamtube, isosurface, volume and bar3d. Not navigated at all: `image`, `splom`, `table`, `indicator`, strip plots. | untriaged  |
| 507  | Treemap and icicle tiles and sankey links are not highlighted under the keyboard cursor as they are under the pointer.                                         | untriaged  |
| 509  | Two `color-contrast` findings are allowlisted (`AXE_STRICT=1` shows them): the pressed range selector button (4.39:1, from the built-in template) and white h… | untriaged  |
| 526  | Native review. `it`, `pt-BR` and the new `de`/`fr`/`es` strings had no second reader.                                                                          | untriaged  |
| 527  | Still English: the 3D trace descriptions, most of the hidden description (axis and 2D trace lines, table captions), the modebar's "Chart toolbar" (initial ch… | untriaged  |
| 531  | `pt-PT` falls back to `pt-BR`'s sentences and `zh-TW`/`zh-HK` to `zh-CN`'s (documented).                                                                       | untriaged  |

### Performance targets still red

| Line | Item                                                                                                                                                            | Tracked in    |
| ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------- |
| 542  | 4096² heatmap first draw is ≈ 700 ms against < 100 ms (E11.1). Try R32F packing to halve the 134 MB upload (plan.md L2199), and incremental upload. — 🟡 768 →… | untriaged     |
| 548  | Lines cost 5× `Line2` solid and 10× dashed, against ≤ 2× and ≤ 3× targets (E16.9); markers cost 1.4–1.7× a trivial shader (E16.10). Per-vertex u8 color packi…  | V2-C11, V2-C3 |

### Found in wave R3

| Line | Item                                                                                                                                                           | Tracked in   |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------ |
| 562  | Text-dependent trace extremes are measured before the built-in font loads and never re-measured (`#fontsChanged` in `runtime/src/chart.ts` schedules only `la… | V2-A3        |
| 567  | A glyph missing from the bundled font makes troika fetch a fallback from jsDelivr; offline, `ready` never resolves.                                            | V2-A3        |
| 569  | `BigInt64Array` passes validation, then throws in `core/src/scales/scale.ts:212`.                                                                              | V2-A3        |
| 570  | A plain color list as `colorscale` is ignored unless `autocolorscale: false` (`traces-basic/src/shared/colorscale.ts:108`, `traces-3d/src/surface/defaults.ts… | V2-A3        |
| 572  | Contour `colorExtent` (`traces-sci/src/contour/calc.ts:100-123`) reads the raw `contours` attributes: a reversed start/end or a missing size gives the right…  | V2-A3        |
| 575  | `imageExtremes` on a log axis collapses the autorange when the image starts at or below 0.                                                                     | V2-A3        |
| 576  | Strict mode does not validate style-only updates, and a rejected strict update leaves the bad value in `chart.data`. `chart.update` with an out-of-range trac… | V2-A3        |
| 579  | Dead schema keys beyond `config.debug`: `config.worker`, `textRenderer`, `hoverRenderer`, seven `edits` keys, `layout.autosize`, `hoverlabel.grouptitlefont`,… | V2-A3        |
| 582  | `newPlot` does not decode `{ dtype, bdata }` (plotly.js does). Unknown colorscale names give no warning. Histograms have no `LAYER_RANK` entry and draw at sc… | V2-A3        |
| 584  | Stale texts in generated output: `make-subplots.ts` errors name M4/M6, `modebar.ts:370` says axes have no `showspikes`, shape schema descriptions say legend…  | V2-A3, V2-F1 |
| 587  | `eraseActiveShape` is not exported. Public examples `shapes/draw` and `line/streaming` would help.                                                             | V2-A3        |
| 589  | Flaky: the scatter3d Delaunay property test fails on a near-degenerate sliver by a hair over its 1e-9 tolerance (`FC_SEED=330387662`), and its 50k-point perf… | V2-A3        |
| 592  | `demos/tqqq-soxl/drawdowns` and `rolling-vol` fail the visual suite on macOS (1.1–1.3% of pixels): their baselines are the CI renderings since da0b545.        | V2-A3        |

### Before 1.0, epic: geographic charts

| Line | Item                                                                                                                                                           | Tracked in           |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------- |
| 704  | Accept or reject ADR-024 to ADR-027. Two of them carry a choice the numbers do not make: ADR-025 (110m while rotating, against a shader projection that rotat… | untriaged            |
| 708  | Measure what GEO1 did not: a mid-range laptop and a phone for the projection numbers; Firefox, Safari, a production build and a style with real tiles for Map… | V2-A2                |
| 710  | Read the UN geodata terms before considering Plotly's current topojson files (ADR-024).                                                                        | untriaged            |
| 711  | The spike pages added `d3-geo`, `d3-geo-projection`, `topojson-client`, `world-atlas` and `maplibre-gl` as dev dependencies of the examples package. Remove w… | V2-A3, V2-E17, V2-E3 |
| 725  | The table in the docs of which projections are in (GEO10).                                                                                                     | V2-E17               |
| 733  | `geo.uirevision` (the subplot's own) is not read, as with polar and scene (see "Found in wave R3").                                                            | V2-A3                |
| 740  | ADR-025's first draw at `resolution: 50` (110m first, 50m when idle) is not done: 50m is projected at once. The 110m swap while rotating and the staged swap…  | untriaged            |
| 742  | 50m data is 283 kB gzip with all layers against ADR-024's 235 kB, because it is on a 2e4 grid (1.1 km); the 1e4 grid the target was measured on drops three s… | untriaged            |
| 745  | Modebar buttons for maps (GEO6). Keyboard view keys are done.                                                                                                  | V2-E17               |
| 746  | A failed basemap warns twice when a trace also needs it for `locations`.                                                                                       | untriaged            |
| 747  | Visual baselines for `examples/scattergeo/*` and `examples/choropleth/*` from the CI container (GEO10).                                                        | V2-E17               |
| 761  | Not done: `marker.angleref`, `standoff`, `gradient`, `marker.line.dash`, and the `…templatefallback` attributes.                                               | untriaged            |
| 763  | Rotation cost: 100k markers reproject in 6–13 ms per frame on an M1 Max (ADR-025's follow-up); 10,000 long lines take 49–75 ms, and nothing simplifies lines…  | untriaged            |
| 776  | Target: a GeoJSON of about 3,000 US counties pans at 60 fps and first draws in under a second; triangulation moves to the worker when S3.7 lands. Measured on… | V2-B2, V2-C8         |
| 780  | Rotation cost (ADR-025): the 50m world is 43 ms per frame in full, 6 ms with the swap to 110m while rotating. User GeoJSON has no coarser copy: above about 2… | untriaged            |
| 783  | A shared `coloraxis` works with marker-colored traces (scatter, scattergeo, bar), not with heatmap or contour.                                                 | untriaged            |
| 807  | Six projections draw correctly but their default view is cropped at the top (`albers`, `bonne`, `collignon`, `conic equal area`, `conic equidistant`, `hill`)… | untriaged            |
| 811  | Translucent fills would show the triangle overlap at the rim of `craig` and `wiechel`.                                                                         | untriaged            |
| 827  | Color is the only encoding of a choropleth: document patterns or labels as the redundant encoding (done in the docs: labels, hover, keyboard, table; the trac… | untriaged            |
| 833  | Modebar buttons for maps.                                                                                                                                      | untriaged            |
| 834  | The geo leak case takes over two minutes under load because it uses a 50m globe.                                                                               | untriaged            |
| 844  | The Plotly mock corpus (S3.1) reports geo coverage as its own line, so maps do not drag down or flatter the overall percentage. Waits for S3.1.                | V2-E1                |
| 868  | An animated transition between a flat projection and the globe is a stretch goal. Not done.                                                                    | untriaged            |
| 873  | Markers are not depth-tested: one behind a prism is drawn over it, and `scattergeo` hover does not know about prisms.                                          | untriaged            |
| 875  | At `projection.scale: 1` an arc or prism rising past the limb at the top or bottom is cut by the subplot's domain; the examples use a smaller scale.           | untriaged            |
| 877  | No perspective or tilt (`satellite` is the perspective twin), and no lighting attributes.                                                                      | untriaged            |
| 878  | A dashed graticule's dashes slide while the globe turns.                                                                                                       | untriaged            |
| 879  | The default hover label of an extruded region does not show the elevation.                                                                                     | untriaged            |
| 880  | Context loss with regions or prisms drawn is not tested (it is for the base layers).                                                                           | untriaged            |
| 881  | The script-tag build has no geo add-on; a globe will need the 3D add-on's chunks too.                                                                          | untriaged            |
| 885  | `layout.map` (`center`, `zoom`, `bearing`, `pitch`, `style`, `bounds`, `layers`) and the traces `scattermap`, `choroplethmap` and `densitymap`, under Plotly'… | untriaged            |
| 888  | Rendering as decided in GEO1. Either way the map's camera drives Holochart's, and hover, selection and events behave as on a `geo` subplot.                    | V2-A2                |
| 890  | `densitymap`: points accumulate into a float target through a kernel of `radius`, then a colorscale lookup. Needs a float render target; check it through `ro… | untriaged            |
| 893  | No default tile provider that needs a key. The style is the user's URL or object, and the attribution control is always shown.                                 | untriaged            |
| 895  | A map counts against the browser's WebGL context limit beside the chart's (ADR-023): document it, and measure a dashboard of several maps.                     | untriaged            |
| 897  | Tiles that fail or never arrive must not hang `ready`; `toImage` waits for the tiles in view, with a timeout.                                                  | untriaged            |
| 905  | A guide for tile maps (styles, attribution, keys, offline). Waits for GEO9.                                                                                    | V2-E17, V2-E3        |
| 911  | Demos: a world choropleth, US counties, flight routes on great circles, a globe with extruded regions, an earthquake density map. The examples cover the firs… | V2-A3, V2-E17, V2-E3 |
| 914  | Baselines for the new examples come from the CI container, not from macOS: 25 examples (`scattergeo/*`, `choropleth/*`, `geo/*`, `express/scatter-geo`) have…  | untriaged            |

### Epic: network graphs

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1011 | `link.dash` and the arrowheads are one value per trace, not per link.                                                                                          | untriaged  |
| 1012 | Links are cut at the node's edge only at ends with arrowheads, and arrow tips stop at the circle of the node's size whatever its symbol.                       | untriaged  |
| 1014 | A group hidden through the legend still takes part in the layout and in autorange.                                                                             | untriaged  |
| 1015 | A graph alone has `dragmode: 'zoom'` like any cartesian chart; whether it should default to `'pan'` is a follow-up of ADR-029.                                 | untriaged  |
| 1033 | The tick count falls with size (300 up to 3,000 nodes, 90 at 10,000), which is how 10,000 nodes meet 2 s; a full 300 ticks there take about 3.3 s.             | untriaged  |
| 1035 | Collision treats every node as a circle, box nodes included.                                                                                                   | untriaged  |
| 1036 | The trace's defaults differ from d3's (charge −60, velocity decay 0.25, 600 ticks up to 500 nodes), because d3's leave small sparse graphs folded.             | untriaged  |
| 1054 | Links can cross cluster frames; clusters do not nest; a group whose nodes are far apart in rank gets a tall, mostly empty frame.                               | untriaged  |
| 1056 | No rank-balancing pass after network simplex, so ranks can be wider than Graphviz's.                                                                           | untriaged  |
| 1057 | On a random cyclic graph of 5,000 nodes the layout takes seconds (122,000 dummy nodes); DAGs of that size take 0.1 to 0.5 s.                                   | untriaged  |
| 1070 | `ff.dendrogram` (plan.md E11.9) is not written; the layout it would target is.                                                                                 | untriaged  |
| 1071 | A second click or Enter while a fold is still moving (about 0.5 s) is ignored.                                                                                 | untriaged  |
| 1087 | The highlight follows the pointer only: the keyboard cursor and `chart.hover()` show a label and highlight nothing.                                            | untriaged  |
| 1089 | Without `force.simulate`, a drop writes `force.start` (the picture on screen), after which other `force` options change nothing until it is unset.             | untriaged  |
| 1091 | Nodes of `layered`, tree, arc and hive arrangements do not drag.                                                                                               | untriaged  |
| 1103 | No `force.simulate`, worker, level of detail, bundling, node drag or selection in 3D. The 2D animation code carries two coordinates.                           | untriaged  |
| 1105 | The layered mode has ranks and cycle breaking only, no crossing reduction.                                                                                     | untriaged  |
| 1106 | Sizes are fixed at the first view, so a fly-in from far away magnifies the nodes.                                                                              | untriaged  |
| 1126 | **`worker` is off by default** (it follows `config.worker`). Making it `'auto'` is one line; it waits for ADR-011 and for the worker file to be tried with we… | untriaged  |
| 1129 | 50k nodes and 200k links take 3.4 s in the worker. That is where a GPU or multi-worker simulation would matter.                                                | untriaged  |
| 1131 | Force bundling is refused above 20,000 links and blocks the main thread below 1,000.                                                                           | untriaged  |
| 1132 | No benchmark was run on an idle machine; every number above is from a loaded one.                                                                              | untriaged  |
| 1133 | A strict CSP needs `worker-src 'self'` (the docs' working policy has `blob:` alone).                                                                           | untriaged  |
| 1145 | Chord: the gradient is stepped (24 strips), there is no `link.line`, and a node that is only a target has no ↓ from the keyboard.                              | untriaged  |
| 1158 | Express does not compute communities itself (it depends on no trace package): pass `louvain(...)` as `color`.                                                  | untriaged  |
| 1160 | No facets or animation frames for the three Express functions, and none for `graph3d`.                                                                         | untriaged  |
| 1161 | The Express functions add about 3 kB to the full bundle and to the script-tag build, which cannot draw `graph` or `chord` yet (its budget went from 690 to 69… | untriaged  |
| 1180 | **Visual baselines and gallery thumbnails of every new example were made locally.** As for the maps, the baselines have to come from the CI container.         | untriaged  |
| 1182 | The locale sentences are machine translations, not reviewed by native speakers.                                                                                | untriaged  |
| 1183 | The demo's commit graph uses `'preset'` with lanes computed in its analysis module; no arrangement draws git-style lanes.                                      | untriaged  |
| 1185 | The Les Misérables data is Knuth's, taken from the locally installed networkx 3.6.1 (BSD-3-Clause) and credited in THIRD_PARTY_NOTICES.md; the owner should c… | untriaged  |

## [`backlog-site.md`](archive/backlog-site.md)

11 open, 9 with a match in v2/v3.

### SITE-22 — Preserve performance as density increases · P0 · M

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 684  | Resolve the Wave 4 gallery-directory mobile LCP budget miss: compare the unchanged artifact and a retained baseline under controlled host load before launch.… | V2-I5      |

### SITE-23 — Verify accessibility and responsive behavior · P0 · M

| Line | Item                                                                                           | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------- | ---------- |
| 701  | Review chart-canvas contrast, screen-reader speech and native 200% browser zoom with a person. | V2-I5      |

### SITE-25 — Launch with route continuity and editorial ownership · P0 · M

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 732  | Run the user tasks from the success criteria, record results, and fix the highest-friction steps before declaring the redesign complete.                       | V2-I5      |
| 736  | Retain the previous deploy artifact and route map for rollback; verify the deployed build after release rather than assuming preview results cover hosting be… | V2-I5      |

### SITE-26 — Add hosted notebook launchers after verification · P1 · M

| Line | Item                                                                                  | Tracked in   |
| ---- | ------------------------------------------------------------------------------------- | ------------ |
| 748  | Add launcher buttons only for hosts with repeatable successful runs and pinned setup. | V2-H4, V2-I5 |

### SITE-27 — Improve discovery from observed usage · P1 · M

| Line | Item                                                                                                                                                           | Tracked in |
| ---- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 758  | Review failed search queries and observed navigation problems using user studies or an explicitly selected analytics approach. Do not require analytics infra… | V2-I5      |
| 762  | Expand Python coverage by demand and verified bridge support rather than mechanically translating every browser example.                                       | V2-I5      |

### SITE-28 — Explore advanced browsing tools · P2 · M

| Line | Item                                                                                                                                                       | Tracked in |
| ---- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 771  | Evaluate a chart chooser by analytical task, side-by-side chart comparisons, and saved example collections only after core category browsing is effective. | V2-I5      |
| 776  | Prototype optional density controls if users need both compact scanning and larger previews.                                                               | V2-I5      |

### Redesign definition of done

| Line | Item                                                                                       | Tracked in |
| ---- | ------------------------------------------------------------------------------------------ | ---------- |
| 835  | Human screen-reader and native 200% browser-zoom review is complete.                       | untriaged  |
| 842  | User-task results, release-state checks, contributor guidance, and ownership are recorded. | untriaged  |
