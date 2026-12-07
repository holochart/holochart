# Browser support

Holochart draws with WebGL2 and nothing else: there is no SVG, Canvas 2D or WebGL1 fallback (a
non-goal). A browser without WebGL2 gets `WebGLUnavailableError` and a text fallback, never a
chart. This page says which browsers are tested, how, what is known to differ, and what to check
by hand before a release.

## Matrix

"Automated" means Playwright's build of the engine, headless. Playwright's WebKit is not Safari:
it shares WebCore and the WebGL implementation, not the system text stack, the touch handling of
iOS or Safari's settings. The version columns are what was run, not minimum versions: no minimum
versions have been established.

| Browser                          | Status                | How it is tested                                                                                                                                                                               |
| -------------------------------- | --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Chrome, Edge (Chromium), desktop | Supported, tested     | Every PR: unit, visual, interaction, bundle and package suites on headless Chromium with software GL                                                                                           |
| Firefox, desktop                 | Supported, tested     | Run by hand on macOS: interaction and bundle suites on Playwright's Firefox; [known issues](#known-issues) F1, F2. The nightly run on Linux has not passed yet ([Nightly runs](#nightly-runs)) |
| Safari, macOS                    | Supported, not tested | Nightly: interaction and bundle suites on Playwright's WebKit, with failures open ([Nightly runs](#nightly-runs)), known issue W1; real Safari by hand                                         |
| Safari, iOS and iPadOS           | Supported, not tested | By hand only ([checklist](#manual-pass))                                                                                                                                                       |
| Chrome, Android                  | Supported, not tested | By hand only; touch gestures are covered on desktop Chromium with injected touch events                                                                                                        |
| Firefox, Android                 | Not tested            |                                                                                                                                                                                                |
| Any browser without WebGL2       | Not supported         | `tests/bundle/iife-no-webgl.spec.ts`: `newPlot` rejects with `WebGLUnavailableError`, fallback shown                                                                                           |

"Supported, not tested" is the project's claim (any browser with WebGL2), without a run on that
browser to back it yet.

### What was run

Local runs on macOS 26 (Apple silicon), headless, with `@playwright/test` 1.63.0, on 2026-10-02.
Counts are for the suites as they were that day, without `leak.spec.ts` (see
[Leak test](#leak-test)); the WebKit run had two more tests than the Firefox run
(`containers.spec.ts` was added in between). "fixme" are the known issues below.

| Engine                              | WebGL2                               | Interaction suite             | Bundle suite     |
| ----------------------------------- | ------------------------------------ | ----------------------------- | ---------------- |
| Chromium 153 (SwiftShader)          | yes, software (ANGLE on SwiftShader) | the PR baseline               | the PR baseline  |
| Firefox 155 (Playwright build 1543) | yes, on the GPU ("Apple M1")         | 239 pass, 10 skipped, 1 fixme | 16 pass, 2 fixme |
| WebKit 26.6 (Playwright build 2359) | yes, on the GPU ("Apple GPU")        | 241 pass, 10 skipped, 1 fixme | 18 pass          |

### Nightly runs

The nightly workflow runs the same suites on Linux
(`mcr.microsoft.com/playwright:v1.63.0-noble`, no GPU). It has failed every night since it
started on 2026-10-04. As of the run of 2026-10-11:

- **Firefox has never been tested there.** Headless Firefox gave no WebGL context at all in the
  container, with or without `webgl.force-enabled`, so every test that draws failed with
  "WebGL2 is unavailable": 15 of 26 bundle tests and 48 of 49 leak tests, and the interaction
  legs were cancelled. Under a virtual display (`xvfb-run`) the same Firefox gives a WebGL2
  context on Mesa's llvmpipe; the workflow now runs its Firefox legs that way. That was checked
  with a probe in the container, not yet by a nightly run, so what Firefox on Linux really
  passes is not known. (The nightly runs `main`, which did not have the `xvfb-run` change yet.)
- **WebKit has WebGL2 there** and passes 518 of 525 interaction tests and 27 of 28 bundle tests.
  Failing: four `geo.spec.ts` context-loss tests ("the map is drawn again after a restore"),
  `graph3d.spec.ts` "hovering a node dims what is not its neighbourhood", `surface.spec.ts`
  "highlight lines go through the hovered point", `export.spec.ts` "encodes JPEG and WebP", and
  `tests/bundle/notebook.spec.ts`.

Looked into on 2026-11-03, by running the suites in the same container locally:

- Firefox under `xvfb-run`: the interaction suite passed 600 tests, skipped 21 and failed 6 (in
  15 minutes, unsharded), and the bundle suite passed 32 and skipped 2. The 6 were the
  `geo.spec.ts` context-loss tests, whose filter for the browser's own loss notice did not
  match Firefox's wording ("WebGL context was lost."); it does now.
- `export.spec.ts`: Linux WebKit has a canvas WebP encoder (macOS WebKit and Safari do not), so
  the test now asks the canvas instead of going by the browser's name.
- `notebook.spec.ts`: the same `blob:` routing as below; that spec had been missed.
- Two newer specs, not on `main` yet, failed there too: `scene-clip.spec.ts` is W2, and
  `registered-scale.spec.ts` compared a reported range exactly, where JavaScriptCore's `Math`
  gives `3.0000000000000004` for V8's `3`; it now compares to 9 digits.
- `geo.spec.ts` context loss: known issue [W3](#known-issues).
- `graph3d.spec.ts` and `surface.spec.ts`: known issue [W2](#known-issues).
- The Chromium leak run also failed on about half the nights: the `scene` family's 100 rounds
  ran past their 12-minute budget when both its modes shared the two workers (7.5 minutes on a
  passing night). `scene` now gets the per-round budget of `geo` and `globe`.

Nothing reports a failed nightly run: it shows only in the Actions tab.

### How to run them

```sh
pnpm exec playwright install firefox webkit
HOLOCHART_BROWSER=firefox pnpm test:interaction
HOLOCHART_BROWSER=webkit pnpm test:bundle
```

`HOLOCHART_BROWSER` (`chromium`, `firefox`, `webkit`; `tests/browsers.ts`) picks the one browser
a run uses. Without it, and in PR CI, that is `chromium-swiftshader`. The nightly workflow is
`.github/workflows/browsers-nightly.yml`. The visual suite compares pixels against SwiftShader
baselines and stays Chromium-only.

### Tests that skip outside Chromium

These are limits of the test harness or of the browser's API, not of Holochart.

- **Multi-step touch gestures** (10 tests: `touch.spec.ts` pinch, two-finger pan, swipes, select
  drag, sankey drag; the touch tests of `legend-scroll`, `polar` and `scene`). They inject touches
  with the DevTools protocol (`Input.dispatchTouchEvent`), which only Chromium has. Taps
  (`page.touchscreen.tap`) run and pass on all three. Real touch is on the manual checklist.
- **The heap part of the leak test**: forced GC and the live-object census use the DevTools
  protocol. The GPU, context, DOM and listener counts run on all three.

Two tests behave differently per browser instead of skipping:

- `export.spec.ts` "encodes JPEG and WebP": WebKit's canvas has no WebP encoder (neither has
  Safari), so there `toImage({ format: 'webp' })` must reject with "this browser cannot encode
  webp". PNG and JPEG work.
- `axes.spec.ts` "zoom and pan across range breaks": Firefox and WebKit deliver pointer positions
  rounded to whole pixels, Chromium fractional ones, so the pan distance is checked to a pixel
  there instead of to a hundredth.

Harness fix found on the way: Playwright's WebKit sends `blob:` URLs through `page.route`, and the
bundle tests answered them with 404, which stopped the text engine's worker and left `chart.ready`
pending. The routes now let `blob:` through. (Product note: a chart whose text worker cannot start
never resolves `ready`; that is not specific to a browser and is not covered by a test.)

## Known issues

Real differences found by the runs above. Each is `test.fixme` for that browser only, so the
nightly run stays meaningful; remove the annotation with the fix.

**F1. Firefox: shader link warning for the mesh program.** On Firefox (macOS, GPU) linking the
`holochart:mesh` program logs

```
THREE.WebGLProgram: Program Info Log: WARNING: Output of vertex shader 'webgl_…' not read by fragment shader
```

through `console.warn`: some variant of the fragment shader does not read a varying the vertex
shader writes. The scene draws correctly. Seen with `mesh3d`, extruded 2.5D bars and 3D pies.
Tests: `tests/bundle/iife-3d.spec.ts` "3D add-on draws a scene…" and "3D pies come with the 3D
add-on" (both assert that nothing is logged), `tests/interaction/context-loss.spec.ts` "every
chart draws the same frame…".

**F2. Firefox: shadow-map filtering warning.** A scene with `castshadow` logs

```
WebGL warning: drawElementsInstanced: Depth texture comparison requests (e.g. `LINEAR`) Filtering, but behavior is implementation-defined, and so on some systems will s…
```

The shadows draw, and the frames before and after a context restore match. Test:
`tests/interaction/context-loss.spec.ts` "every chart draws the same frame…" (which also sees
Firefox's own "WebGL context was lost." warning, not matched by the test's filter).

**W1. WebKit: range selector buttons are not tab stops.** The range selector's `<button>`s have
no `tabindex`. WebKit, like Safari with its default settings, only tabs to buttons that have one,
which the legend, modebar, update menus and sliders set. Tab therefore leaves the chart after the
toolbar instead of reaching "3m" and "All". Test: `tests/interaction/keyboard.spec.ts` "controls
are reachable in the documented tab order" (focus order ends at the toolbar; the next stop is
outside the chart).

**W2. Linux WebKit: a GPU pick blanks the presented 3D canvas.** In Playwright's Linux WebKit
(WPE), after a hover runs a GPU pick on a 3D scene, the page shows the canvas empty until the
pointer leaves. The frame itself is right: `toImage` and `readPixels` on the default framebuffer
both return the full scene, highlight included. Only what the page composites is missing. The
same GL calls made by hand (render-target draw, `readPixels` into a PBO, fence) do not reproduce
it, and macOS WebKit does not show it; whether real Linux browsers built on WebKit (GNOME Web)
do is not known. Tests: `tests/interaction/surface.spec.ts` "highlight lines go through the
hovered point…", `tests/interaction/graph3d.spec.ts` "hovering a node dims what is not its
neighbourhood…", and `tests/interaction/scene-clip.spec.ts` "fragments and picks respect…"
(all families but `text`, `errors` and `surface`) and "sorted translucent clipping…"; each reads
a screenshot after the pointer has moved over the scene.

**W3. WebKit: errors for buffers of the lost context after a restore.** three.js replaces its
`WebGLGeometries` and `WebGLAttributes` on `webglcontextrestored`, but geometries keep the old
instance's `dispose` listener. A geometry disposed after a restore (a flat map's fill rebuilds
its geometry on every drag, `packages/render/src/primitives/fill.ts`) therefore also deletes its
buffers from the lost context. WebKit logs each as `WebGL: INVALID_OPERATION: delete: object does
not belong to this context` through `console.error`; Chromium and Firefox ignore them silently.
The map draws and works. Tests: `tests/interaction/geo.spec.ts` context loss, `choro`, `hires`
and `names` (the 3D variants rebuild no fill and pass).

## Leak test

`tests/interaction/leak.spec.ts` creates, updates and destroys every chart family (24 families
covering every registered trace type), on a context of its own and on the shared renderer, and
checks that GPU resources, WebGL contexts, DOM nodes, listeners, observers and (Chromium) live
objects return to where they were. PR CI runs 10 rounds per family (`LEAK_CYCLES=10`); the nightly
workflow runs 100 on all three browsers. Run by hand on macOS on 2026-10-02, all 45 tests passed
on Chromium, Firefox and WebKit, with the same counts on each. In the nightly workflow the
Firefox leg has not passed yet ([Nightly runs](#nightly-runs)).

C8 removes all known leak allowances locally (2026-10-12). The current tests require zero
persistent growth across every dedicated/shared family; the nightly 100-round jobs remain intact.

- **L1/L1b fixed locally.** Each native renderer records the texture callback installed when
  its allocation initializes. Teardown invokes only its own callback, preserving the page-wide
  glyph atlas and lighting lookup textures used by other renderers. Context restoration drops
  obsolete callbacks and watches the new native properties map. Programs remaining after native
  teardown are destroyed in that retiring renderer's context. Caller texture-disposal listeners
  are not broadcast during renderer teardown. The backend hook is checked against the
  [minimum-peer initialization sequence](https://raw.githubusercontent.com/mrdoob/three.js/r180/src/renderers/webgl/WebGLTextures.js)
  and a real Three 0.180.0 texture/frame/restoration probe.
- **L2 fixed locally (2026-10-12).** Holochart's lazy text adapter disposes glyph geometry
  before replacing or deleting an uploaded attribute. The old buffer remains reachable by
  three's cleanup handler, including when a batch becomes empty. A separate SPLOM leak left
  columns absent from the final drawn cell allocated; final cleanup now includes all shared
  columns, and one registered geometry retains ownership across replacements until redraw
  or teardown. The shared-mode buffer allowances have been removed.

Fifty Cartesian and SPLOM create/update/destroy cycles pass exact resource/context/DOM/listener
and live-instance checks and the 48 kB-per-cycle heap budget. Used heap still grows about
31–33 kB per cycle; this is a budget pass, not proof of return to baseline heap. The lit 3D
case passes ten rounds. The [dated buffer audit](../perf/c8-buffer-leaks-2026-10-12.json)
retains raw start/middle/end counters. The nightly 100-round jobs are retained; these local
checks do not establish their hosted or cross-browser results. The
[texture-ownership audit](../perf/c8-texture-leaks-2026-10-12.json) retains the all-family initial
run and unchanged isolated rechecks, including four initial timing/fetch failures. All 49 cases
have passing results. C8's combined context budget, buffer pools and complete
mixed-dashboard baseline-heap acceptance remain open. A final fifty-cycle dedicated Cartesian
check also returns all measured resource/live-instance counters to their starting values;
its used heap grows 21.9 kB per cycle, within the 48 kB budget. This is additional local cleanup
proof, not a claim of baseline heap or hosted nightly success.

C8 also removes the glyph-generation context locally (2026-10-12). The adapted lazy Troika
engine writes SDF bytes to an unpremultiplied data atlas, uploaded through chart renderers.
Six charts allocate five WebGL2 contexts; installed Vite and script-tag fixtures allocate only
their two chart contexts. Worker and unavailable-worker generation, 28 existing visual baselines,
and chart-context restoration pass in Chromium SwiftShader. The
[glyph audit](../perf/c8-cpu-glyphs-2026-10-12.json) records the checks. CPU first-draw timing
and Firefox/WebKit results remain unverified; these results do not establish a unified map budget.

C8's managed map/chart budget is now seven contexts (2026-10-12). Default and custom native
chart renderers, shared pools and participating maps use one reservation ledger; CPU text uses
no context and exports reuse shared rendering. Four offline MapLibre maps and four charts draw
in seven actual contexts, refuse overflow without changing pixels or losing contexts, reuse a
removed map's slot, and return both live contexts and reservations to zero on teardown. The
forty-chart dashboard also passes at five contexts. The
[budget audit](../perf/c8-context-budget-2026-10-12.json) records six local Chromium checks.
The MapLibre spike uses the reservation API; unrelated libraries and future tile-map packages
must participate explicitly and share the same render-module instance. This is a managed SDK
limit, not a guarantee of native browser capacity. Pools, cross-browser results and fifty-cycle
mixed-dashboard baseline heap remain open.

C8's native-calc mixed-dashboard acceptance now passes locally in Chromium SwiftShader
(2026-10-12): fifty cycles create six chart families and two offline MapLibre maps concurrently,
update every chart, then alternate teardown order and `destroy`/`purge`. Each dashboard uses
seven managed contexts and returns to zero. Destroyed renderer resource counts are zero;
DOM, listeners, observers and the live-instance census (including maps) match the warmed
baseline at every five-cycle checkpoint. Final post-GC main-thread heap is no greater than
the last warmed sample, with no byte tolerance. Intermediate heap readings are retained;
they are diagnostic rather than a promise that compiler/cache fluctuations never rise before
the fifty-cycle endpoint.

Run `MIXED_LEAK_CHECK=1 pnpm exec playwright test -c tests/interaction/playwright.config.ts mixed-leak.spec.ts --workers=1`.
The check takes about thirteen minutes locally and runs in a separate Chromium nightly job.
It saves `mixed-dashboard-baseline.json` on passing and failing local runs; the nightly job
uploads the samples and reports on both outcomes. The
[mixed-dashboard audit](../perf/c8-mixed-dashboard-2026-10-12.json) retains the initial raw
samples and subsequent verification, including the initial stricter intermediate-heap failure
and a DevTools cleanup error. The probe now prunes its dead weak-reference entries and
releases prototype/query-array handles together. Hosted results, other browsers, worker-mode
mixed dashboards and CPU timing remain unverified.

## Manual pass

Before a release, on real **Safari (macOS)**, **Safari (iOS or iPadOS)** and **Firefox
(desktop)**. Use the docs site or `pnpm dev` (on a phone: `pnpm dev --host`, then the machine's
address). Note the browser and OS version with the result. The example ids are for the sandbox
(`?example=<id>`).

Text

- [ ] `_dev/text-labels` and `scatter/basic`: titles, tick labels, legend and annotations are sharp at the
      device's pixel ratio, not blurry or doubled, and sit where they do in Chrome.
- [ ] `_dev/text-default-font`, `_dev/text-registered-font`: the built-in font and a registered
      font both draw; nothing falls back to a system font.
- [ ] `_dev/richtext-components`: bold, italic, sub/superscript and line breaks.
- [ ] Pinch-zoom the page (iOS) or change the browser zoom: text re-renders sharp.
- [ ] The console shows no errors about workers or fonts (the text engine runs in a worker
      started from a `blob:` URL).

Lines and markers

- [ ] `_dev/lines-joins-dashes`: joins, caps and dash patterns; thin (1 px) and wide lines.
- [ ] `_dev/markers-symbols`: every symbol, with outlines; no clipped or square markers.
- [ ] `_dev/fills-polygons` and the `area/` examples: fill edges meet the line; no gaps at high pixel ratios (3× phones).
- [ ] `_dev/markers-1m` or `_dev/timeseries-2m6`: draws, pans and zooms without the tab reloading
      (iOS memory limit).

3D

- [ ] `scatter3d/basic`, `surface/basic`, the `mesh3d/` examples: draw with lighting; rotate, zoom and pan
      with mouse or trackpad.
- [ ] `_dev/scene-lighting`: shadows and the environment map (Firefox: see F2).
- [ ] `volume/basic`, `isosurface/basic`: 3D textures draw (not black).
- [ ] Hover a 3D point: the label names the right point (GPU picking).
- [ ] `_dev/interaction-dashboard` (40 charts): every chart draws, none goes blank (context
      budget; iOS keeps fewer contexts than desktop).
- [ ] Put the tab in the background for a minute, open other WebGL tabs, come back: charts
      redraw (context loss and restore).

Touch (iOS, iPadOS; a touch laptop for Firefox)

- [ ] Tap a point: hover label; tap elsewhere: it hides. Tap a legend item: it toggles.
- [ ] Pan mode: one finger pans. Zoom mode: a sideways drag draws the zoom box, a vertical swipe
      scrolls the page.
- [ ] Two fingers: pinch zooms around their midpoint; moving together pans.
- [ ] 3D: one finger rotates, pinch zooms, two fingers pan; the page does not scroll or zoom
      with it.
- [ ] A long legend scrolls with a finger without toggling items.
- [ ] Sliders and update menus work by touch.
- [ ] Rotate the device: the chart resizes.

Export

- [ ] Modebar camera: a PNG downloads (iOS: opens or goes to Files) at the configured scale.
- [ ] `chart.toImage({ format: 'jpeg' })` returns a JPEG.
- [ ] `chart.toImage({ format: 'webp' })`: an image on Firefox; on Safari a rejection that says
      the browser cannot encode WebP.
- [ ] An export of a 3D scene and of a chart on the shared renderer (chart 5 of
      `_dev/interaction-dashboard`) is not blank.
- [ ] A large export (`scale: 4`) either works or fails with a clear error, not a blank image.

Keyboard and accessibility (Safari and Firefox on desktop)

- [ ] Tab into a chart: the focus ring shows; arrow keys move between points and announce them.
- [ ] Tab order through legend, menus, slider, toolbar and range selector (Safari: see W1).
- [ ] VoiceOver (Safari) reads the chart summary.
