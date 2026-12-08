---
title: Ten million taxi pickups, filtered live
description: Ten million simulated taxi pickups drawn as GPU density in one scatter trace, panned and zoomed at full frame rate and filtered by hour of day as you drag.
status: complete
aside: false
pageClass: hc-demo hc-ascii
---

<script setup>
import AsciiBanner from './components/AsciiBanner.vue';
</script>

<AsciiBanner
  text="10M TRIPS"
  path="showcase/01-taxi-trips"
  current="taxi-trips"
  :lines="[
    'points ........ 10,000,000 in one scatter trace',
    'draw .......... GPU density: binned per pixel, coloured on a log scale',
    'filter ........ by hour of day, as you drag',
    'reason 01 ..... scale nobody else draws in a browser tab',
  ]"
/>

# Ten million taxi pickups, panned and filtered live

<p class="hc-ascii-lede">
  Every pickup of a simulated city's day is in one trace. Drag to pan, scroll to zoom, and
  pull the hour sliders or press <strong>Play the day</strong>. The city empties at 4 a.m. and
  the nightlife district lights up after 8 p.m. Zoom far enough into a street and the density
  turns back into individual markers.
</p>

<Example id="demos/taxi-trips/app" bare no-poster :height="820" />

## How it works

- **One trace, ten million points.** The map is a plain `scatter` trace with
  `marker.aggregate: 'auto'`. The GPU bins every point into a count per pixel and colours the
  counts on a log scale. Panning and zooming only change uniforms, so they stay at the screen's
  frame rate. Below about one point per pixel the trace draws markers again.
- **Filtering is a view, not a copy.** The trips are generated hour by hour, so they are sorted
  by pickup hour. An hour range is one slice of the arrays (two when it wraps past midnight). The
  filter hands `chart.restyle` a `subarray` of the full `Float32Array`, so nothing is scanned or
  copied in JavaScript. The status line reports how long each filter took to draw.
- **Linked charts with plain events.** Clicking a bar of the hour chart (`click`) or dragging
  across bars (`selected`) sets the sliders. The sliders call the same filter.
- **Generated in your browser.** About a second of seeded arithmetic makes the trips, one hour
  per task so the page stays responsive. Nothing is downloaded.

On the Linux machine this page was built on, the first draw of all ten million points took about
2.5 s. A filter to one hour (about half a million trips) drew in under 50 ms, and back to all
hours in about half a second. Your numbers are in the status line.

## Source and transcript {#source-and-transcript}

- Source: [`examples/demos/taxi-trips/app.ts`](https://github.com/holochart/holochart/blob/main/examples/demos/taxi-trips/app.ts)
  (the page) and [`city.mts`](https://github.com/holochart/holochart/blob/main/examples/demos/taxi-trips/city.mts)
  (the simulated city).
- Screen-reader transcript: open **Screen-reader transcript** under the charts. It shows what
  `chart.describe()` returns for both charts, the same text the hidden accessible mirror gives
  assistive technology, and it updates as you filter.

## Data notes {#data-notes}

The trips are a seeded simulation, not real records. Eight districts each have their own demand
by hour (a business district by day, a nightlife district by night, two airports all day). Pickups
are scattered around each district's centre, most of them snapped to a street grid turned 29°,
and none lands in the river. Every visitor gets the same ten million trips.
