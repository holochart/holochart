---
title: The closest races of 2026
description: The tightest Senate, governor and House contests of the 2026 U.S. midterms, as they stood six days before the vote, in 34 interactive Holochart charts — polling averages, every recent poll, ratings, money, past results and a labeled polling-error illustration.
status: complete
aside: false
pageClass: hc-demo
---

<script setup>
import StatTiles from './components/StatTiles.vue';
import { RETRIEVED } from '@mk7s/holochart-examples/demos/close-races-2026/analysis.mts';
const stats = [
  { value: '0.2 pts', label: 'Nebraska Senate: the closest polling average', aside: 'Osborn (I) 46.5 · Ricketts (R) 46.3' },
  { value: '14', label: 'Senate and governor races within 3 points', aside: '7 Senate · 7 governor' },
  { value: '17', label: 'House seats rated Toss-up by Cook', aside: '12 Republican-held · 4 Democratic-held · 1 new' },
  { value: 'D +8.8', label: 'National generic congressional ballot', aside: 'Silver Bulletin average, Oct 27' },
];
</script>

<p class="hc-eyebrow">U.S. midterms · Tuesday, November 3, 2026 · snapshot {{ RETRIEVED }}</p>

# Too close to call

::: info Archived: a snapshot from before the vote
The data on this page is from {{ RETRIEVED }}, six days before the election of November 3, 2026.
It is kept as it was, as an example of charting. It has no results and isn't updated. For official
results, see [your state election office](https://www.usa.gov/election-office).
:::

<p class="hc-verdict"><strong>Six days out, seven Senate races were inside three points.</strong>
Nebraska, Iowa and Kansas were each separated by less than a point in the polling averages. On the
governors' side, Nevada, Oregon, Georgia, Kansas, Texas, Nebraska and Ohio were just as tight, and
17 House seats were rated pure toss-ups. This page puts all of them under the microscope.</p>

<StatTiles :items="stats" />

This demo uses **34 live Holochart charts** built from a snapshot of public polling averages,
individual polls, rating-desk calls, FEC filings and past results, taken on **October 28, 2026**.
Hover anything for details, use the toggles above charts to switch views, drag the 3D charts to
rotate, and click legend entries to isolate series.

**How to read it.** Every margin is **Republican minus Democratic percentage points**, so
Democratic leads plot to the **left** in **blue** and Republican leads to the **right** in
**salmon**; amber marks toss-ups and the shaded band marks ±3 points. In Nebraska there was no
Democratic nominee, so independent Dan Osborn takes the non-Republican slot and appears in green
where he is shown individually. A poll lead inside the shaded band is well within normal polling
error: polls describe a race on the day they are taken, they do not call it.

**Jump to:** [Senate](#the-senate) · [Polls up close](#the-polls-up-close) ·
[Ratings and money](#ratings-money-and-markets) · [Polling error](#what-if-the-polls-are-off) ·
[Governors](#governors) · [House](#the-house) · [National mood](#the-national-mood) ·
[Sources](#sources-and-method)

### The closest margins at a glance

<Example id="demos/close-races-2026/scoreboard" :height="300" bare />

### Every competitive statewide race, ranked

Senate (circles) and governor (diamonds) races that had a published polling average, ordered with the
closest at the top. Switch to one office with the toggle.

<Example id="demos/close-races-2026/closest-ladder" :height="640" bare />

## The Senate

Republicans held the chamber 53–47 (counting the two independents who caucused with Democrats).
Thirty-five seats were on the ballot, including specials in Ohio and Florida. Democrats needed
a net gain of four seats for an outright majority; at 50–50 the vice president breaks ties.

### Where the fights were

Each competitive state is shaded by its polling margin on October 28. Mississippi was rated
competitive but had no polling average, so it stays gray.

<Example id="demos/close-races-2026/senate-map" bare />

### Polling averages and how much the polls disagreed

The dot is the Silver Bulletin average. The gray bar spans the lowest to highest margin among the
eight most recent polls, a quick visual check on how settled each race looked.

<Example id="demos/close-races-2026/senate-ladder" :height="520" bare />

### The undecided were still big enough to swing it

Averages do not add to 100%. The gray middle is undecided or third-party support. In most of the
closest races it was larger than the gap between the candidates.

<Example id="demos/close-races-2026/senate-shares" :height="520" bare />

### Same race, different polls

Each dot is one recent poll's margin, and the box shows the middle half. Wide boxes mean
pollsters disagree, which is common when the race is close and turnout is uncertain.

<Example id="demos/close-races-2026/senate-poll-spread" bare />

### How the margins moved since June

These are monthly means of the polls listed for each race, a simple summary computed for this
demo rather than an aggregator's average. Early months include polls taken before some nominees
were settled; Maine's Democratic nominee changed in July. Click legend entries to compare races.

<Example id="demos/close-races-2026/senate-trend" bare />

## The polls up close

### Every recent poll in the closest races

Pick a race. Each marker is a single poll, with its reported margin of error as a whisker; dotted
lines follow the monthly means. When the whiskers overlap, the poll alone can't tell who is
ahead.

<Example id="demos/close-races-2026/senate-polls" bare />

### Compared with the last time the seat was up

Hollow circle: the seat's previous result (2020 for most, 2022 for the Ohio and Florida specials,
2024 for Nebraska). Filled dot: the polling average on October 28. Long connectors mark the seats where
the picture had changed the most.

<Example id="demos/close-races-2026/senate-shift" :height="520" bare />

### Running ahead of the top of the ticket

The diagonal is where a Senate race would sit if it matched the 2024 presidential result. Points
below it are states where the Democrat or independent was polling better than Kamala Harris did
in 2024. In Nebraska, Kansas, South Carolina, Texas and Alaska the gap was 15 points or more.
Maine was the clear exception: Susan Collins was running well ahead of the 2024 Republican ticket.

<Example id="demos/close-races-2026/senate-split" :height="520" bare />

## Ratings, money and markets

### Three rating desks, one heatmap

Cook Political Report, Sabato's Crystal Ball and Inside Elections, as of mid- to late October. Where
they disagreed by more than one step, the race was genuinely uncertain.

<Example id="demos/close-races-2026/senate-ratings" :height="520" bare />

### The whole Senate on one bar

The 65 seats not on the ballot at the ends, then every contested seat by its Cook rating. Contests
outside the competitive list are counted with the sitting party. The dashed line is 50 seats, the
dotted line 51.

<Example id="demos/close-races-2026/senate-balance" :height="300" bare />

### From who held the seat to who led the polls

Ribbon width counts races. The flow shows how many Republican-held seats were rated
toss-ups and how many of those showed a Democratic or independent polling lead.

<Example id="demos/close-races-2026/senate-flow" bare />

### Fundraising

Candidate committees only, cumulative for the cycle through the FEC pre-general report period
(October 14). Outside spending by parties and super PACs is not included. Toggle between total
raised and cash on hand.

<Example id="demos/close-races-2026/senate-money" :height="520" bare />

### Does cash track the polls?

Horizontal: the Democrat or independent's share of the two candidates' combined cash on hand.
Vertical: the polling margin. Bubble size: combined cash.

<Example id="demos/close-races-2026/senate-cash" :height="480" bare />

### What the prediction markets were pricing

Polymarket prices on October 28, normalized so the two main candidates sum to 100%. Market prices
reflect traders' bets, not a statistical model, and can move quickly.

<Example id="demos/close-races-2026/senate-forecast" :height="480" bare />

### Six measures at once

Each line is a Senate race across six axes, colored by polling margin. Drag along any axis to
filter, for example to races where the 2024 presidential margin was Republican but the polls lean
Democratic.

<Example id="demos/close-races-2026/senate-profiles" bare />

The same races in three dimensions: the 2024 presidential margin, the current polling margin, and
the cash share. Drag to orbit.

<Example id="demos/close-races-2026/senate-3d" :height="560" bare />

## What if the polls are off?

::: info Illustration, not a forecast
This section shows how ordinary polling error spreads out the possible results. It takes each
competitive race's polling average (or its Cook rating midpoint where no average exists, as in
Mississippi). It then shifts every race by one shared national error plus an independent
state-level error, and counts the seats over 20,000 seeded draws. It ignores candidate quality,
turnout models, fundamentals and everything else a real forecast includes. Seats outside the
competitive list stay with the sitting party, and Osborn is counted in the non-Republican bloc
only for this arithmetic.
:::

### How the seat count spreads out

Pick a typical polling error. At ±3 points, the polls are taken nearly at face value. At ±7
points, which is closer to historical misses in some cycles, the distribution spreads out and
both a Democratic majority and a Republican majority become plausible.

<Example id="demos/close-races-2026/senate-sim" bare />

### Which races flip most often

The same draws, race by race: how often the non-Republican candidate finishes ahead. Bars close to
50% are the coin flips; they are mostly the same races at the top of the polling ladder.

<Example id="demos/close-races-2026/senate-sim-races" :height="480" bare />

## Governors

Thirty-six governorships were up in 2026. Cook rated thirteen of them Toss-up or Lean. Averages
here are from Decision Desk HQ, except Oregon, where only an October 8 Silver Bulletin average was
available. Alaska had no polling average and is left off the polling charts.

### The map

<Example id="demos/close-races-2026/gov-map" bare />

### Polling averages and recent polls

Nevada was the closest governor's race in the averages. Oregon, Georgia, Kansas, Texas, Nebraska
and Ohio were all within three points. In Nebraska, an independent candidate polling in the
single digits is excluded from these shares.

<Example id="demos/close-races-2026/gov-ladder" :height="480" bare />

### Month by month

<Example id="demos/close-races-2026/gov-trend" bare />

### Compared with 2022

Ohio (won by 25 points in 2022), Iowa and Nebraska showed the biggest moves toward Democrats in
the polls, followed by Florida and Texas. Kansas went the other way: Democrats won it in 2022 and
trailed in the polls. Most of these were open seats, so the candidates differ from 2022.

<Example id="demos/close-races-2026/gov-shift" :height="480" bare />

### Rating desks

<Example id="demos/close-races-2026/gov-ratings" :height="480" bare />

## The House

The House is decided district by district, and district polling is sparse, so this section relies
on Cook's ratings (as of October 23) and on 2024 results. Several states redrew their maps for
2026 (Alabama, California, Florida, Louisiana, North Carolina, Ohio, Tennessee, Texas and Utah).
For those districts, the 2024 presidential margin is on the new lines, while the 2024 House margin
is the old district with the same number.

### All 435 seats

<Example id="demos/close-races-2026/house-balance" :height="280" bare />

### Each party's path to 218

Each side's Solid, Likely and Lean seats, stacked, followed by how many more seats it would need
to reach a majority. Democrats started closer: 220 seats were at least Lean Democratic, against 198
at least Lean Republican.

<Example id="demos/close-races-2026/house-path" bare />

### Fifty competitive districts

Every Toss-up and Lean district with both numbers, plotted by its 2024 presidential margin and 2024
House margin. Diamonds are Toss-ups. Only 9 of the 48 sit inside the shaded box, where both 2024
results were within five points. The ratings reflect new lines, open seats and the 2026
environment, not just the 2024 election.

<Example id="demos/close-races-2026/house-tossups" :height="560" bare />

### By rating and state

Click a rating to zoom into its states and districts, or switch to a sunburst.

<Example id="demos/close-races-2026/house-treemap" :height="560" bare />

### Where they are

<Example id="demos/close-races-2026/house-states" bare />

### The seventeen toss-ups

<Example id="demos/close-races-2026/house-table" :height="640" bare />

### How close is close?

The fifteen narrowest House results of 2024 (old district lines). California's 13th was decided by
187 votes out of nearly 211,000; even the fifteenth-closest race was under 2.5 points. The log
scale keeps the smallest margins visible.

<Example id="demos/close-races-2026/house-2024" :height="520" bare />

## The national mood

### The generic ballot

National polls asking which party voters wanted to control Congress. The Silver Bulletin average,
sampled on the 1st and 15th of each month. Democrats led all year, and the lead grew
from about 5 points in January to almost 9 in late October.

<Example id="demos/close-races-2026/generic-ballot" bare />

<Example id="demos/close-races-2026/generic-margin" :height="380" bare />

A national lead does not translate seat-for-seat. The House map, the Senate's state-by-state
calendar and candidate-specific factors all sit between the national number and the result.

## Sources and method

This page bundles an **October 28, 2026 snapshot** and does not update in your browser. Polls
and ratings kept changing until the election, so this page is not the final state of any race.

- **Senate polling averages:** [Silver Bulletin](https://www.natesilver.net/), as listed on each race's Wikipedia page.
  **Governor averages:** [Decision Desk HQ](https://decisiondeskhq.com/) (Oregon: Silver Bulletin).
- **Individual polls:** the eight (Senate) or five (governor) most recent since June 1 listed on each race's
  Wikipedia page, with the original pollster, dates, sample, population and margin of error.
  Likely-voter versions are used where pollsters published several.
- **Monthly trends:** a plain mean of those listed polls by month, including partisan polls. They are computed for
  this demo and are not an aggregator's average.
- **Ratings:** [Cook Political Report](https://www.cookpolitical.com/), [Sabato's Crystal Ball](https://centerforpolitics.org/crystalball/)
  and [Inside Elections](https://insideelections.com/), as of October 14–27. The House counts are via
  [270toWin's mirror of Cook's table](https://www.270towin.com/2026-house-election/table/cook-political-report-2026-house-ratings).
- **Fundraising:** [FEC](https://www.fec.gov/data/) candidate committee totals through October 14, 2026.
- **Markets:** [Polymarket](https://polymarket.com/) public prices, October 28, 2026, ~11:10 UTC.
- **Generic ballot:** [Silver Bulletin generic ballot average](https://www.natesilver.net/p/generic-ballot-average-2026-nate-silver-bulletin-congress-polls).
- **Past results:** previous Senate, governor and House results and 2024 presidential margins by state and district,
  from official canvasses as compiled on Wikipedia and [The Downballot](https://www.the-downballot.com/).

The [source notes](https://github.com/holochart/holochart/blob/main/examples/demos/close-races-2026/data/SOURCES.md)
list per-race URLs and the pinned page revisions, plus every caveat: Alaska's first-choice poll
figures, the redrawn districts, the Nebraska independent and the races with missing averages.
[Chart sources](https://github.com/holochart/holochart/tree/main/examples/demos/close-races-2026)
follow the same example contract as the other demos and run in the sandbox and gallery.
