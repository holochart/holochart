# Browser support

Holochart draws with WebGL2 and nothing else: there is no SVG, Canvas 2D or WebGL1 fallback (a
non-goal). A browser without WebGL2 gets `WebGLUnavailableError` and a text fallback, never a
chart. This page says which browsers are tested, how, what is known to differ, and what to check
by hand before a release.

## Matrix

"Automated" means Playwright's build of the engine. Playwright's WebKit is not Safari:
it shares WebCore and the WebGL implementation, not the system text stack, the touch handling of
iOS or Safari's settings. The version columns are what was run, not minimum versions: no minimum
versions have been established.

| Browser                          | Status                | How it is tested                                                                                                                     |
| -------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Chrome, Edge (Chromium), desktop | Supported, tested     | Every PR: unit, visual, interaction, bundle and package suites on headless Chromium with software GL                                 |
| Firefox, desktop                 | Supported, tested     | [Nightly Linux interaction and bundle suites](#nightly-runs) on Playwright's Firefox. F1 and F2 track differences observed on macOS. |
| Safari, macOS                    | Supported, not tested | The [nightly interaction and bundle suites](#nightly-runs) use Playwright's Linux WebKit. Native Safari is on the manual checklist.  |
| Safari, iOS and iPadOS           | Supported, not tested | By hand only ([checklist](#manual-pass))                                                                                             |
| Chrome, Android                  | Supported, not tested | By hand only; touch gestures are covered on desktop Chromium with injected touch events                                              |
| Firefox, Android                 | Not tested            |                                                                                                                                      |
| Any browser without WebGL2       | Not supported         | `tests/bundle/iife-no-webgl.spec.ts`: `newPlot` rejects with `WebGLUnavailableError`, fallback shown                                 |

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

The nightly workflow runs on Linux in the pinned Playwright container without a physical GPU.
Firefox needs a virtual display for software WebGL2, so all its jobs run under `xvfb-run`.
Linux WebKit provides WebGL2 in the same container, with the known differences below.

### Nightly runs

On December 11, 2026, both interaction shards and the bundle job passed for Firefox 159.0
(Playwright build 1572) and WebKit 27.2 (build 2388) on Linux. The Firefox shared-geo leak case
failed its allowed buffer-growth threshold on the nightly revision `93395d95`. Chromium and
WebKit passed their nightly leak jobs. The December 9 and 10 browser workflows passed on the same
revision. [December 11 browser workflow](https://github.com/holochart/holochart/actions/runs/48873365633).

On integration revision `157fa858`, the shared-geo case passed two independent 100-round Firefox
replays in the same pinned image. Both measured 36 live GL buffers after warmup, at midpoint and
after the final round. This revision includes the text-buffer ownership fix with the zero-growth
check enabled. [Engineering backlog](../legacy/backlogv2.md#track-a-close-out-v1).

On December 12, 2026, Firefox 159.0 (build 1572) passed all nine classic 3D add-on tests on
Linux in the pinned Playwright 1.65.1 image. The context-loss replay compared all four restored
frames and passed after accounting for Firefox's specific depth-filter warning. Firefox and
WebKit 27.2 (build 2388) each passed four touch checks, including single and double taps, the
drag-mode `touch-action` checks, and drilling into a treemap by tap. The seven multi-step
gesture cases use Chromium's DevTools Protocol. Native Safari and device runs remain on the
[manual checklist](#manual-pass).

On December 13, 2026, Chromium, Firefox and WebKit each passed both classic-script CSP tests
in the pinned Playwright 1.65.1 Linux image. The tests blocked the text worker or the built-in
font and verified that the chart mounted, accepted an update, and emitted one text warning.

WebKit also passed the nine focused interaction checks for JPEG and WebP export, restoring geo
charts, graph neighborhood dimming, and surface highlights. The five notebook bundle checks
passed in the same image. These runs cover the WebKit failures first recorded on October 11.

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

- `export.spec.ts` "encodes JPEG and WebP" detects whether the canvas supports WebP. Linux
  WebKit does, while Safari may not. Where the encoder is absent, `toImage({ format: 'webp' })`
  must reject with "this browser cannot encode webp".
- `axes.spec.ts` "zoom and pan across range breaks": Firefox and WebKit deliver pointer positions
  rounded to whole pixels, Chromium fractional ones, so the pan distance is checked to a pixel
  there instead of to a hundredth.

Playwright's WebKit sends `blob:` URLs through `page.route`. The bundle test harness lets those
URLs through so the text worker can start. When CSP actually blocks the worker or font,
`newPlot` and `react` settle with one warning, as checked by
[`iife-text-csp.spec.ts`](../../tests/bundle/iife-text-csp.spec.ts).

## Known issues

The test annotations identify the engine and platform where the corresponding issue was
observed.

**F1. Firefox: shader link warning for the mesh program.** On Firefox (macOS, GPU) linking the
`holochart:mesh` program logs

```
THREE.WebGLProgram: Program Info Log: WARNING: Output of vertex shader 'webgl_…' not read by fragment shader
```

through `console.warn`: some variant of the fragment shader does not read a varying the vertex
shader writes. The scene draws correctly. Seen with `mesh3d`, extruded 2.5D bars and 3D pies.
Tests: `tests/bundle/iife-3d.spec.ts` "3D add-on draws a scene…" and "3D pies come with the 3D
add-on" (both assert that nothing is logged), `tests/interaction/context-loss.spec.ts` "every
chart draws the same frame…". The three tests run on Linux Firefox. Their macOS Firefox
annotations remain in place.

**F2. Firefox: shadow-map filtering warning.** A scene with `castshadow` logs

```
WebGL warning: drawElementsInstanced: Depth texture comparison requests (e.g. `LINEAR`) Filtering, but behavior is implementation-defined, and so on some systems will s…
```

The shadows draw, and the frames before and after a context restore match. Test:
`tests/interaction/context-loss.spec.ts` "every chart draws the same frame…" (which also sees
Firefox's own "WebGL context was lost." warning). The test permits these specific warnings and
checks the restored frames and remaining console output.

**F3. Firefox: cube map initialization warnings.** three.js 0.187 allocates the cube maps of a
scene's `lighting.environment` before it draws their faces. Firefox logs one warning per face and
mipmap level:

```
WebGL warning: generateMipmap: Tex image TEXTURE_CUBE_MAP_POSITIVE_X level 0 is incurring lazy initialization.
```

The scene draws correctly, before and after a context restore. Same test as F2, which permits this
warning. Firefox logs only 32 WebGL warnings per context by default; `tests/browsers.ts` raises that
limit, so that these don't hide others.

**W1. Resolved in Playwright WebKit.** Range selector buttons now have an explicit `tabindex="0"`.
The keyboard interaction test verifies that Tab reaches both buttons after the chart toolbar
and Shift+Tab returns to the previous button.

**W2. Retested on Linux WebKit (2026-12-12).** An earlier Playwright WPE run showed a blank
3D canvas after a GPU pick until the pointer left, while `toImage` and `readPixels` returned
the complete frame. On pinned WebKit 27.2 (build 2388), all 17 screenshot cases for scene
clipping passed. The surface highlight and graph neighborhood tests each passed twice.
The nightly suite now runs these cases in WebKit. A native Linux WebKit run remains open.

**W3. WebKit: teardown after context restore deletes old buffers.** Three.js replaces its
geometry and attribute caches on `webglcontextrestored`. Existing geometry dispose listeners
can still reference the old cache. The December 11 integration replay passed all six geo
redraw and interaction cases in WebKit. Adding an explicit `chart.destroy()` reproduced
`WebGL: INVALID_OPERATION: delete: object does not belong to this context` in each case, across
both 2D and 3D and across dedicated and shared contexts. The cleanup now releases registered
primitive geometry during context loss. The pinned Linux image passed all seven redraw and
teardown cases in Chromium, Firefox and WebKit. WebKit ran all seven twice.

## Leak test

`tests/interaction/leak.spec.ts` creates, updates and destroys every chart family (24 families
covering every registered trace type), on a context of its own and on the shared renderer, and
checks that GPU resources, WebGL contexts, DOM nodes, listeners, observers and (Chromium) live
objects return to where they were. PR CI runs 10 rounds per family (`LEAK_CYCLES=10`); the nightly
workflow runs 100 on all three browsers. Run by hand on macOS on 2026-10-02, all 45 tests passed
on Chromium, Firefox and WebKit, with the same counts on each. See the [dated Linux runs](#nightly-runs)
for current hosted and focused replay results.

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
