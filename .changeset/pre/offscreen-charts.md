---
'@mk7s/holochart-core': minor
'@mk7s/holochart-render': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': minor
---

Charts scrolled out of view no longer draw. A new `config.offscreen` setting controls it, and
its default is `'release'`: frames wait until the chart is back in view, and after 10 s out of
view the GPU memory of the chart's geometry is freed and uploaded again when the chart next
draws. `'pause'` only holds the frames, and `'draw'` restores the old behaviour. The canvas keeps
its last frame, so nothing goes blank, and image export always draws.

`RenderRoot` takes the matching `offscreen` and `releaseOffscreenAfter` options, and has an
`offscreen` getter. New example `demos/dashboard-200`: 200 live charts on one page.
