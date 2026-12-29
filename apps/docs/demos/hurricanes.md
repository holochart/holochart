---
title: Fifty hurricane seasons
description: Every Atlantic storm from 1975 to 2024 in nine Holochart charts, among them a beeswarm, a ridgeline, a horizon chart, a quiver map, a ternary plot, a decision tree and a carpet plot.
status: complete
aside: false
pageClass: hc-demo
---

<script setup>
import { withBase } from 'vitepress';
import {
  deepest,
  FIRST,
  LAST,
  LEAD,
  mph,
  PRESSURE_FIT,
  SEASONS,
  STORMS,
  TREE,
} from '@mk7s/holochart-examples/demos/hurricanes/analysis.mts';
import StatTiles from './components/StatTiles.vue';

const strongest = STORMS.reduce((a, b) => (b.peak.wind > a.peak.wind ? b : a));
const wilma = deepest('Wilma', 2005);
const major = STORMS.filter((s) => s.category >= 3).length;
const five = STORMS.filter((s) => s.category === 5);
const busiest = SEASONS.reduce((a, b) => (b.storms > a.storms ? b : a));
const fiercest = SEASONS.reduce((a, b) => (b.ace > a.ace ? b : a));
const quietest = SEASONS.reduce((a, b) => (b.ace < a.ace ? b : a));
const early = SEASONS.slice(0, 10).reduce((n, s) => n + s.storms, 0);
const late = SEASONS.slice(-10).reduce((n, s) => n + s.storms, 0);
const ahead = SEASONS.filter((_, i) => LEAD[i].at(-1) > 0).map((s) => s.year);
const aheadSince = ahead.filter((year) => year >= 1995);
const pct = (node) => `${Math.round((node.major / node.storms) * 100)}%`;
const node = (id) => TREE.find((n) => n.id === id);
const expected = (storm) => Math.round(PRESSURE_FIT.at(storm.fix.wind, storm.fix.lat));
const [sandy, andrew, katrina] = [
  deepest('Sandy', 2012),
  deepest('Andrew', 1992),
  deepest('Katrina', 2005),
];

const stats = [
  {
    value: String(STORMS.length),
    label: `storms with a name, ${FIRST} to ${LAST}`,
    aside: `most in a season: ${busiest.storms}, in ${busiest.year}`,
  },
  {
    value: String(major),
    label: 'became major hurricanes',
    aside: `${five.length} of them reached category 5`,
  },
  {
    value: `${strongest.peak.wind} kt`,
    label: `strongest wind: ${strongest.name}, ${strongest.season}`,
    aside: `${mph(strongest.peak.wind)} miles an hour, sustained for a minute`,
  },
  {
    value: `${wilma.fix.pressure} mb`,
    label: `lowest pressure: ${wilma.name}, ${wilma.season}`,
    aside: 'the average at sea level is 1,013',
  },
];
</script>

<p class="hc-eyebrow">North Atlantic · National Hurricane Center best tracks, 1975 to 2024</p>

# Fifty hurricane seasons

<p class="hc-verdict">
  <strong>More storms, and more of the worst ones.</strong> The ten seasons to {{ LAST }} had
  {{ late }} storms with a name, about twice the {{ early }} of the ten from {{ FIRST }}. Part of
  that is better watching. But {{ aheadSince.length }} of the {{ ahead.length }} seasons with more
  energy than average came in 1995 or later.
</p>

<StatTiles :items="stats" />

Every few hours of a storm's life, forecasters record where it is, how hard it blows and how low its
pressure is. This page draws fifty years of those records in nine charts, most of them of types
that no other demo uses. Hover for the numbers, drag to zoom, and use the toggles above a chart to
switch what it shows. Winds are in knots, as recorded; 100 knots is 115 miles an hour.

## Every storm

Each dot is a storm, at the strongest wind it reached. The colors are the steps of the
Saffir–Simpson scale, which start at the lines. Category 3 and up counts as a major hurricane.

<Example id="demos/hurricanes/storm-swarm" bare :height="620" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/statistical/beeswarm')">beeswarm</a>. Winds are recorded in steps of
  5 knots; dots with the same wind are spread over part of the step.
</p>

The weak storms on the left grew the most in number. Short storms far out at sea are the ones that
were easiest to miss in the 1970s, so some of that growth is in the watching. Hurricanes of category
5 are hard to miss, and there were ten in the last decade against three in the first.

## The season

The official season runs from June 1 to November 30. It has the same middle at
every strength: half of the time that storms spent at a given wind had passed between September 7 and 14.

<Example id="demos/hurricanes/season-ridges" bare :height="480" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/statistical/ridgeline')">ridgeline</a>. Every curve has the same
  height, so compare their shapes and not their sizes.
</p>

What differs is the spread. Winds of tropical storm strength come from June on, while those of
category 3 and 4 are rare before the last third of August. Category 5 has
a small bump in July from two storms, Emily in 2005 and Beryl in 2024.

### Season by season

Forecasters sum up a season as its energy: the squared wind of all its storms, added up four times
a day. Each row below is one season's running total against the average of all fifty by the same
date. Red is ahead of the average, blue is behind, and a darker shade is further away.

<Example id="demos/hurricanes/season-horizon" bare :height="760" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/statistical/horizon')">horizon chart</a>: fifty lines, each folded into
  four bands so that it fits in a row.
</p>

The rows turn from mostly blue to mostly red in 1995. {{ fiercest.year }} ended furthest ahead, with
an energy of {{ Math.round(fiercest.ace) }}; {{ quietest.year }} was the quietest, with
{{ Math.round(quietest.ace) }}. A season can also change its mind. 2024 began far ahead with Beryl,
had fallen behind by late September, and then finished well ahead.

### Busy or fierce

A season with many storms is not always one with many bad ones. Here each season is a dot, placed by
what became of its storms: toward the top if many turned into major hurricanes, toward the lower left
if most stayed below hurricane strength.

<Example id="demos/hurricanes/season-mix" bare :height="640" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/scientific/ternary')">ternary plot</a>. A larger dot had more storms, a
  brighter one more energy.
</p>

2020 had the most storms of all, {{ busiest.storms }}, yet less energy than 2005, and 1996 turned
nearly half of its 13 storms into major hurricanes. In 2013 no storm got past category 1.

## Where storms go

Storms drift with the wind around them. In the tropics the trade winds carry them west. Farther
north they slow down and turn, and then the westerlies sweep them back across the ocean, faster than
they came.

<Example id="demos/hurricanes/steering" bare :height="600" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/scientific/quiver')">quiver chart</a> over coastlines. Each arrow is the
  mean motion of the storms in a cell of five degrees with at least eight readings.
</p>

Now and then nothing carries a storm anywhere. Nadine spent more than three weeks in the middle of
the ocean, crossing its own path.

<Example id="demos/hurricanes/wanderers" bare :height="560" />

<p class="hc-demo-source">
  <a :href="withBase('/charts/basic/line#arrows-along-a-line')">Arrows along a line</a>, one for each
  day, in the color of the wind at the time. Gray is below storm strength or no longer tropical.
</p>

## Which ones become major

About one storm in five becomes a major hurricane. How much can you tell on the day it gets its name?
This tree looked for the questions about place and date that best separate the major hurricanes from
the rest.

<Example id="demos/hurricanes/major-tree" bare :height="840" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/hierarchical/decision-tree')">decision tree</a>, fitted to all
  {{ STORMS.length }} storms. No branch has fewer than 40.
</p>

The first question is how far north it was. Of the storms named north of 20° N, {{ pct(node('A2')) }}
became major. Of those named south of it from mid-August on, {{ pct(node('A12')) }} did, and south of
13° N it was {{ pct(node('A121')) }}. A storm that starts far south in the peak season has the
longest way to go over warm water. The tree could also ask how far west a storm was, and never did.
It describes these fifty years. It is not a forecast.

## Wind and pressure

The lower the pressure in the eye, the stronger the wind. The latitude matters too: the same wind
goes with a lower pressure farther north. To read the grid, follow a blue line for the wind to a green
line for the latitude, and read the pressure on the left.

<Example id="demos/hurricanes/pressure-carpet" bare :height="600" />

<p class="hc-demo-source">
  A <a :href="withBase('/charts/scientific/carpet')">carpet plot</a> of a fit to
  {{ PRESSURE_FIT.fixes.toLocaleString('en-US') }} readings, which are typically within
  {{ Math.round(PRESSURE_FIT.error) }} millibars of it. Each storm is at its lowest pressure.
</p>

The storms that miss their place on the grid are the interesting ones. Sandy had the wind of a
category 1 hurricane off New Jersey, with a pressure of {{ sandy.fix.pressure }} millibars where the
fit expects {{ expected(sandy) }}: it was huge, and spread its force over a wide area. Andrew was
small, and blew as hard as Katrina with a pressure {{ andrew.fix.pressure - katrina.fix.pressure }}
millibars higher.

## What day was it?

Tracks are kept in UTC, so that everyone means the same moment. The people in a storm's way live by
another clock. Milton came ashore on October 10, 2024 in the records, and on the evening of October 9
in Florida.

<Example id="demos/hurricanes/local-time" bare :height="460" />

<p class="hc-demo-source">
  A line chart with a <a :href="withBase('/fundamentals/dates-time-series')">time zone</a>. The toggle
  changes the clock and not the data.
</p>

## Data and limits

The tracks are the National Hurricane Center's best tracks for the Atlantic, as packaged in the R
package dplyr. They are what forecasters settled on after each season, and still estimates: winds are
rounded to 5 knots, and older storms were measured with less. A few storms that never got a name are
missing. The
[source notes](https://github.com/holochart/holochart/blob/main/examples/demos/hurricanes/data/SOURCES.md)
have the details.

<p class="hc-demo-source">
  Chart sources and data:
  <a href="https://github.com/holochart/holochart/tree/main/examples/demos/hurricanes" target="_blank" rel="noopener">examples/demos/hurricanes</a>.
</p>
