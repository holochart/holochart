---
title: A bar chart race that tilts into 3D
description: Fifty-one weeks of OpenRouter tokens by model author as a 2D bar chart race, and then the same chart tilts into a 2.5D view, and back.
status: complete
aside: false
pageClass: hc-demo hc-ascii
---

<script setup>
import AsciiBanner from './components/AsciiBanner.vue';
</script>

<AsciiBanner
  text="2D => 3D"
  path="showcase/02-bar-race-3d"
  current="bar-race-3d"
  :lines="[
    'frames ........ 51 weeks of real token counts, one frame per week',
    'finale ........ the same bars tilt into 2.5D blocks, no second chart',
    'buttons ....... replay, tilt, flat',
    'reason 02 ..... 2D and 3D are one model, so a chart can move between them',
  ]"
/>

# A bar chart race that tilts into 3D

<p class="hc-ascii-lede">
  Tokens served on OpenRouter from September 2025 to September 2026, summed week by week for the
  top model authors. When the race ends, the plot plane tilts and turns and the bars rise into blocks. It
  is the same chart with the same trace, animated into its 2.5D view. Press
  <strong>Flat</strong> to fold it back.
</p>

<Example id="demos/bar-race-3d/app" bare :height="700" />

## How it works

- **A race is frames.** One horizontal `bar` trace has a bar per author. Each animation frame
  moves every bar to its rank (`y`) and running total (`x`), and `chart.animate` tweens between
  frames, so bars slide past each other. The x axis autoranges, so it grows with the leader.
- **The tilt is one more frame.** The frame `3d` sets `layout.view3d.enabled`. The animation turns
  the plot plane from where the flat view draws it while `depth` raises the bars into blocks. The
  frame `flat` animates back. In other libraries the 3D view would be a second chart.
- **Reduced motion is respected.** With `prefers-reduced-motion`, every transition jumps to its
  end state.

Building this page turned up a runtime bug, now fixed. In a frame sequence where every frame both
moved an axis range and moved the traces, the traces stayed at the first frame until the last.
The transition that each new frame interrupts now hands its held values on.

## Source and transcript {#source-and-transcript}

- Source: [`examples/demos/bar-race-3d/app.ts`](https://github.com/holochart/holochart/blob/main/examples/demos/bar-race-3d/app.ts).
- Screen-reader transcript: open **Screen-reader transcript** under the chart. It shows what
  `chart.describe()` returns at the current frame and refreshes as the race runs.

## Data notes {#data-notes}

Weekly tokens by model author from OpenRouter's public rankings endpoints, retrieved on
2026-09-23, the same snapshot as the [OpenRouter demo](./openrouter#sources). The race uses the
51 complete weeks (the snapshot's first week is truncated and its last is partial) and the top
eight authors. "Others" is not one author, so it does not race. Running totals are sums of the
weekly figures, in trillions of tokens. See
[`SOURCES.md`](https://github.com/holochart/holochart/blob/main/examples/demos/openrouter/data/SOURCES.md).
