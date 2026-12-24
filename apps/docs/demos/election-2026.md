---
title: The 2026 election
description: A nonpartisan atlas of the 2026 U.S. midterm ballot, made before the vote, in 33 interactive Holochart examples, with official-source ballot structure, representation, historical results and clearly labeled scenarios.
status: complete
aside: false
pageClass: hc-demo
---

<script setup>
import { RETRIEVED } from '@mk7s/holochart-examples/demos/election-2026/analysis.mts';
</script>

<p class="hc-eyebrow">U.S. midterms · Nov 3, 2026 · snapshot {{ RETRIEVED }}</p>

# The 2026 election, in perspective

::: info Archived: a snapshot from before the vote
The data on this page is from {{ RETRIEVED }}, six days before the election of November 3, 2026.
It is kept as it was, as an example of charting. It has no results and isn't updated. For official
results, see [your state election office](https://www.usa.gov/election-office).
:::

<p class="hc-verdict"><strong>435 House seats. 35 Senate contests. Many ways to see the same election.</strong>
Explore what was on the federal ballot, how representation is distributed, and what past elections
can tell us about scale. Then try the arithmetic yourself in clearly labeled scenarios.</p>

This is an impartial charting demo, built with **33 live Holochart examples**. It contains no race
calls, endorsements, polling averages or 2026 predictions. Blue and salmon identify Democratic
and Republican affiliation on equal terms; emerald green and region colors represent nonpartisan quantities.
The [source notes](#sources-and-method) distinguish official records from hypothetical inputs.

**Explore:** [The ballot](#the-federal-ballot) · [Representation](#fifty-states-one-house) ·
[Historical context](#historical-context) · [Try-the-arithmetic scenarios](#try-the-arithmetic)

## The federal ballot

The [FEC calendar](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/)
set the regularly scheduled federal general election for **Tuesday, November 3, 2026**.
All 435 voting House seats were up, along with 33 regular Senate seats and two Senate special
elections. State, local and territorial contests also took place; this atlas covers the 50 states'
voting seats in Congress.

<Example id="demos/election-2026/overview" :height="300" bare />

\* **218** is an outright majority of a fully seated 435-member House. The chamber's membership
can change through vacancies, and particular votes can have different thresholds.

### Where were the Senate contests?

The map colors seats by the **sitting senator's affiliation in the snapshot**, including
appointments. It does not rate the race or identify a likely winner. Florida and Ohio had
special elections for unexpired Class III terms; the other 33 were regular Class II contests.
Gray means no Senate contest in that federal cycle. Hover a state for its contest type.

<Example id="demos/election-2026/senate-map" bare />

### The Senate ballot was not evenly distributed

Thirteen of the 35 contested seats were Democratic-held and 22 Republican-held. Grouping them
by Census region shows where those seats are located. This describes the ballot's composition;
it says nothing about which seats changed affiliation.

<Example id="demos/election-2026/senate-exposure" bare />

### Why 35, rather than 100?

Senators normally serve staggered six-year terms, with one class elected every two years.
In 2026 the 33 Class II seats were joined by two special elections, leaving 65 seats outside
that year's ballot.

<Example id="demos/election-2026/senate-cycle" bare />

The same 35 contests as a flow diagram: ribbon width counts **seats**, not voters, money,
polling support or probability. Hover the ribbons; drag a node to rearrange the view.

<Example id="demos/election-2026/senate-flow" bare />

## Fifty states, one House

House seats follow the **2020 Census apportionment**, which applied to the 2026 election.
Population here always means the Census's 2020 **apportionment population**, including the
assigned overseas federal population. It is not a 2026 population estimate or an eligible-voter count.

### The delegation map

Switch between House seats and the average apportionment population per representative.
The Senate gives each state two seats; House delegations vary with population. DC and the
territories have nonvoting representation and are outside this map's 435 voting seats.

<Example id="demos/election-2026/house-map" bare />

### The largest delegations

California has 52 seats, Texas 38 and Florida 28. Each dot is a delegation; color identifies
its Census region. The ranking follows seat counts and breaks ties alphabetically by postal code.

<Example id="demos/election-2026/seat-rank" :height="510" bare />

### A whole made of parts

Each state's area is its share of the 435-seat House. Switch between **treemap, sunburst and
icicle** to compare three hierarchical encodings of the same region → state structure.
Hover for seat counts; click a region to explore its children.

<Example id="demos/election-2026/delegations" :height="560" bare />

### Population and seats move together

Each bubble is one state, with bubble size increasing with delegation size. House seats are
whole numbers, and each state has at least one; allocations cannot track population perfectly.
Both axes start from the official apportionment table.

<Example id="demos/election-2026/population-seats" bare />

### People per representative

Divide each state's apportionment population by its number of House seats. The vertical guide
is the 50-state population divided by 435. These are **state averages**, not populations of
individual congressional districts; the horizontal axis is cropped to make the variation visible.

<Example id="demos/election-2026/people-per-seat" :height="820" bare />

### The distribution across regions

Boxes show the median and middle half of each region's state averages. Each visible point is a
state, so a small state has the same statistical weight as a large one in this chart.

<Example id="demos/election-2026/representation-box" bare />

The violin view makes the smoothing explicit: the width is a density estimate over those same
state averages, not a probability of an election result. Small regions have few observations;
use the visible points to judge how much the smooth shape summarizes.

<Example id="demos/election-2026/representation-violin" bare />

### Most delegations are smaller than the biggest ones

A histogram counts states in bins of five House seats. It answers a different question from
the treemap: how common each delegation size is, rather than how many seats it contributes.

<Example id="demos/election-2026/seat-histogram" bare />

### The seats that moved

The 2020 apportionment shifted seven seats between states relative to 2010. Texas gained two;
five other states gained one each; seven states lost one each. The waterfall is a running
account of that reallocation and finishes at **zero net change** to the 435-seat total.
Colors distinguish gains and losses without assigning party affiliation.

<Example id="demos/election-2026/seat-changes" bare />

### Seven censuses, fifty states

Each cell is the allocation following one census, from 1960 through 2020. The full grid keeps
small delegations visible alongside the large ones. These are decennial snapshots, not annual
measurements. Hover a cell to read its exact allocation.

<Example id="demos/election-2026/apportionment-heatmap" :height="880" bare />

Regional totals show how those same 435 seats were distributed across the country. The filled
areas connect census snapshots; their boundaries do not date individual changes between censuses.

<Example id="demos/election-2026/regional-history" bare />

The six largest current delegations, individually. A line follows each state through the seven
allocations; legend entries can hide or restore a series.

<Example id="demos/election-2026/state-history" bare />

## Historical context

### House election history

These bars reproduce the House Historian's **initial election results** for 1996–2024, not
current membership or later final totals. Other affiliations and initially unresolved seats are
retained as separate categories. The dotted guide marks 218 seats.

<Example id="demos/election-2026/house-history" bare />

### Change from the previous election

Choose either party to see its net change in initial seat counts. Gains and losses use the
same vertical scale for both parties. This is a change in a party's total, not the number of
individual districts that switched parties. Changes include both presidential and midterm years.

<Example id="demos/election-2026/house-change" bare />

The source numbers are visible here. The one unresolved seat in each of the 2018 and 2020 rows
is preserved, so every row still accounts for all 435 seats.

<Example id="demos/election-2026/house-table" :height="510" bare />

### The previous presidential election

This is **2024 presidential history**, not a 2026 congressional forecast. The margin is
Republican votes minus Democratic votes as percentage points of **all** presidential votes,
including votes for other candidates and write-ins. Both sides share a symmetric color scale;
hover reveals the exact margin even beyond its ±45-point color limits.

<Example id="demos/election-2026/past-margin-map" bare />

### The twelve closest state margins in 2024

States are ranked by the absolute size of that historical margin. Values to the left of zero
favored the Democratic presidential candidate; values to the right favored the Republican.
This ranking does not imply that these were the most competitive congressional contests in 2026.

<Example id="demos/election-2026/past-close-races" bare />

### Keep the full denominator

A 100% stacked bar keeps other candidates and write-ins in the picture. Switch between the
12 largest House delegations and the 12 closest presidential state margins. The colors and
candidate names refer specifically to the 2024 presidential election.

<Example id="demos/election-2026/vote-composition" bare />

### Look across several state measures

Each line follows a state through House seats, 2020 apportionment population, people per House
seat and 2024 presidential votes. Drag an interval on an axis to filter. Colors identify regions.
Because the population and vote counts refer to different years and different populations,
**their ratio would not be an eligible-voter turnout rate**.

<Example id="demos/election-2026/state-profiles" bare />

Every state as a categorical path: region → delegation-size group → type of Senate contest.
Here each state has weight one. Ribbon width counts states, unlike the earlier Senate flow,
which counts contested seats.

<Example id="demos/election-2026/state-paths" bare />

### Two chambers, two distributions

Overlaid polar bars compare each region's percentage of House seats with its percentage of **all 100
Senate seats**, including those outside the 2026 ballot. There are two Senate seats per state;
their regional shares consequently follow the number of states in each region.

<Example id="demos/election-2026/regional-polar" bare />

### A second view in three dimensions

The same regional House allocations as 3D bars, by census year. Drag to orbit, or use the
[regional area chart](#seven-censuses-fifty-states) above for a direct comparison without perspective.

<Example id="demos/election-2026/regional-3d" :height="560" bare />

Population, presidential vote counts and House seats together. Every dot is a state; the
three axes retain their original dates and units. This view shows association, not causation
or a turnout estimate. The earlier scatter and parallel coordinates expose the same inputs.

<Example id="demos/election-2026/population-3d" :height="560" bare />

## Try the arithmetic

::: info Scenarios and illustrations, separate from the records above
The following charts use explicit hypothetical inputs. They contain no polls, modeled race
probabilities, party-specific turnout estimates or predicted winners.
:::

### A Senate majority is a seat-count question

Move the slider to allocate the 35 contested seats between two blocs. Hold the other 65 fixed:
34 Democratic-aligned, including the two independents who caucused with them, and 31
Republican-aligned. **17 D-aligned wins produces 51 seats; 20 R-aligned wins produces 51 seats.**
At 50–50, control depends on the vice president and organizational arrangements.

The default 13/22 split preserves the snapshot's 47/53 alignment solely as a starting point.
The exercise assumes every contest resolves into one of these two blocs and no holdover seat
changes affiliation or becomes vacant. It is not a prediction or a count of race ratings.

<Example id="demos/election-2026/senate-control" :height="510" bare />

### Support and turnout are separate inputs

Imagine two fictional groups, A and B, whose members vote for their group's option. The x axis
is A's share of eligible people; the y axis is A's turnout. B's turnout stays at 60%.
The contours show A's resulting share of votes:

`A vote share = (A eligible share × A turnout) / (A eligible share × A turnout + B eligible share × B turnout)`

The 50% contour is a tie. These are invented inputs for a mathematical example, without any
mapping to real parties, states or demographic groups.

<Example id="demos/election-2026/vote-contour" bare />

The same formula as a rotatable surface. Hover reads the two inputs and the resulting vote
share; the contour chart above makes the same comparison in two dimensions.

<Example id="demos/election-2026/vote-surface" :height="560" bare />

### What a sampling interval actually covers

Every dot is a **hypothetical 50% estimate**, with four ideal simple-random-sample sizes.
The bars are nominal 95% normal sampling intervals: `±1.96 × sqrt(p × (1 − p) / n)`.
They exclude weighting, design effects, coverage, nonresponse and other nonsampling errors.
They do not represent real polls, future vote shares or chances of winning.

<Example id="demos/election-2026/sampling-error" bare />

### The path of a count is not its destination

Two fictional batches each contain 50,000 votes. A wins 60% of one batch and 40% of the other.
Count either batch first and the apparent leader changes, while the final result stays the
same **50,000-to-50,000 tie**. These batches do not represent actual voting methods, places or
reporting schedules. At zero votes counted the share is undefined, so the curves start after zero.

<Example id="demos/election-2026/counting-order" bare />

## Sources and method

This report bundles a **{{ RETRIEVED }} snapshot**. It does not refresh election data in your
browser. Geographic charts use the same Holochart map assets as the project's other map examples.

- [Federal Election Commission: election date and voting information](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/).
- [Census Bureau: 2020 apportionment data and historical Table C2](https://www.census.gov/data/tables/2020/dec/2020-apportionment-data.html).
- [Census Bureau: region definitions](https://www2.census.gov/geo/pdfs/maps-data/maps/reference/us_regdiv.pdf).
- [U.S. Senate: roster, affiliations and classes](https://www.senate.gov/senators/index.htm),
  [Senate Daily Press: Senate facts](https://www.dailypress.senate.gov/on-the-floor/senate-facts/).
- [Florida: 2026 Senate candidate listing](https://dos.elections.myflorida.com/candidates/CanList.asp?OfficeCode=USS&elecid=20261103-GEN),
  [Ohio: special-election writ](https://www.ohiosos.gov/globalassets/elections/directives/2025/directive-2025-54---writ-of-special-election-for-united-states-senate-election.pdf).
- [FEC: official 2024 presidential state totals](https://www.fec.gov/documents/5645/2024presgeresults.xlsx).
- [House Historian: initial party divisions by election](https://history.house.gov/Institution/Party-Divisions/Party-Divisions/).

The [full source and transformation notes](https://github.com/holochart/holochart/blob/main/examples/demos/election-2026/data/SOURCES.md)
explain the denominators, snapshot limits, unresolved historical seats, scenario assumptions,
reproduction script and source-file hashes.
[Chart sources](https://github.com/holochart/holochart/tree/main/examples/demos/election-2026)
follow the same canonical-example contract as the other demos and run in the sandbox and gallery.

For registration, deadlines and polling places in later elections, use
[your state or local election office](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/#voter-resources)
or [Vote.gov](https://vote.gov/).
