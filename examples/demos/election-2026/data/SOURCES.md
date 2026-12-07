# 2026 election atlas: sources and methods

Bundled snapshot retrieved **2026-10-28**. This is a nonpartisan charting demonstration,
not a forecast, election-results service, polling average, or voting guide. All 2026
outcomes are unknown in this snapshot. The page covers the 50 states' voting House seats
and Senate contests; it does not attempt to inventory state, local or territorial elections.

## Official sources

- **Election date:** [Federal Election Commission, Election and voting information](https://www.fec.gov/introduction-campaign-finance/election-results-and-voting-information/).
  The regularly scheduled federal general election is Tuesday, November 3, 2026.
- **House allocation and population:** [Census Bureau, 2020 apportionment data](https://www.census.gov/data/tables/2020/dec/2020-apportionment-data.html),
  [Table C2 workbook](https://www2.census.gov/programs-surveys/decennial/2020/data/apportionment/apportionment-2020-tableC2.xlsx).
  Uses the 2020 apportionment population, number of representatives and change since
  the 2010 allocation, plus the 1960–2010 historical columns. Apportionment population
  includes the overseas federal employees and dependents assigned to states under Census
  rules. It is not a current population estimate, number of citizens, eligible voters or
  registered voters. Population per seat is the state average, not a district's population.
  All seven displayed allocations sum to 435; Alaska and Hawaii are states throughout
  this displayed period. The current allocation applies to the 2022–2030 House elections.
- **Geographic groupings:** [Census regions and divisions](https://www2.census.gov/geo/pdfs/maps-data/maps/reference/us_regdiv.pdf).
  The four Census regions are Northeast, Midwest, South and West. DC is excluded from
  these 50-state analyses because it has no voting House seat or Senate seats.
- **Senate classes and affiliation:** [U.S. Senate roster](https://www.senate.gov/senators/index.htm)
  and [Senate Daily Press, Senate Facts](https://www.dailypress.senate.gov/on-the-floor/senate-facts/).
  There are 33 regular Class II contests (13 Democratic-held and 20 Republican-held)
  plus Class III special contests in Florida and Ohio (both Republican-held), for 35.
  Current affiliation describes the sitting seat, including appointments, not the identity
  of the nominee or an assessment of the race. Retirements do not change the seat's current
  party classification. No candidate biographies or race ratings are included.
- **Special elections:** [Florida Division of Elections candidate listing](https://dos.elections.myflorida.com/candidates/CanList.asp?OfficeCode=USS&elecid=20261103-GEN)
  and [Ohio Secretary of State special-election writ](https://www.ohiosos.gov/globalassets/elections/directives/2025/directive-2025-54---writ-of-special-election-for-united-states-senate-election.pdf).
  The two Class III contests fill unexpired terms rather than starting full six-year terms.
- **2024 presidential results:** [FEC official state results workbook](https://www.fec.gov/documents/5645/2024presgeresults.xlsx),
  the first worksheet's state totals: column M (Harris), Y (Trump), AE (all votes).
  Uses only the 50 state-total rows, without adding district subtotals, the national total,
  or DC. Alaska uses the published FEC candidate totals. Other/write-in votes are
  total minus Harris minus Trump. These are 2024 presidential results, not 2026
  congressional polling, turnout rates or a prediction of congressional votes.
- **House history:** [Office of the Historian, Party Divisions of the House](https://history.house.gov/Institution/Party-Divisions/Party-Divisions/),
  initial election results for the 105th–119th Congresses (1996–2024 elections).
  Later special elections, resignations and party changes are not included. The 2018 and
  2020 rows each leave one seat unresolved in that source; it is preserved as a separate
  category. Do not substitute these rows for final certified results or current membership.

## Reproduction and transformations

`python3 examples/demos/election-2026/data/refresh.py` fetches four official files and
rebuilds `snapshot.json` with Python's standard library. It records retrieval date,
source URLs and SHA-256 hashes. The other linked pages explain the calendar and scope.
The script fails on missing state joins or invalid House/Senate totals; a maintainer
should review changed source layouts and affiliation counts before accepting a refresh.
The demo itself does not make live data requests to these sources. Holochart's geographic
renderer uses the same map assets as the other geographic examples.

- A 2024 margin is **100 × (Trump votes − Harris votes) / all presidential votes** in
  that state. Zero is a tied vote. Both sides use the same ±45 percentage-point color
  range; the hover shows the exact margin, even when the color scale saturates.
- Each state gets equal weight in histograms, box plots and violins. They are descriptions
  of **50 state averages**, not a sample of voters. The violin smooths those observations;
  its density is not a likelihood or election probability. Individual states remain visible.
- Treemap, sunburst and icicle areas are House seats, with region totals equal to their
  children and a root total of 435. The views are alternative encodings of the same data.
- Region membership is static. Historical lines connect decennial allocation snapshots;
  the filled regional area is not a measurement of annual changes between censuses.
- House changes subtract the prior election's *initial* party division. They are net
  seat-count changes, not a count of individual districts that flipped.
- Parallel coordinates and the 3D scatter join **2020 apportionment population** and
  **2024 votes** as labeled. Their ratio is not eligible-voter turnout. Their association
  does not establish causation. 3D views are optional alternate views of the same inputs.

## Explicit scenarios and illustrations

These contain **no polls, estimated state outcomes, modeled win probabilities or party-specific
turnout assumptions**. Their inputs are visible and deterministic.

- **Senate seat slider:** a two-bloc arithmetic exercise. The 65 seats not on the 2026
  ballot are held fixed at 34 Democratic-aligned (including the two currently caucusing
  independents) and 31 Republican-aligned. The 35 contested seats are allocated by the
  slider: D-aligned total = 34 + D-aligned wins; R-aligned total = 31 + (35 − D-aligned wins).
  A 51-seat bloc has an outright majority. At 50–50, control depends on the vice president
  and organizational arrangements; the chart does not call a winner. Assumes all contested
  seats resolve into these two blocs and no holdover seat changes affiliation or becomes vacant.
  The default 13/22 division simply preserves the snapshot's 47/53 alignment, not a forecast.
- **Turnout contour and surface:** two fictional preference groups. A's share of eligible
  people is `s`, A turnout is `a`, and B turnout is fixed at `b = 0.60`. Every voter votes
  for their group's option. A vote share = `s*a / (s*a + (1-s)*b)`. Both support and
  turnout axes are hypothetical inputs; no geography, real party or voter segment is implied.
- **Sampling error:** hypothetical 50% support, simple random samples of 400, 1,000,
  2,500 and 10,000. The nominal 95% normal half-width is `1.96*sqrt(p*(1-p)/n)`.
  Excludes design effects, weighting, nonresponse, coverage and other nonsampling errors;
  it is not a forecast interval or an assessment of any real poll.
- **Counting order:** two fictional batches of 50,000 votes. A gets 60% of one batch
  and 40% of the other. Counting either batch first changes the apparent lead but ends
  at the identical 50,000-to-50,000 tie. These batches do not represent actual voting
  methods, jurisdictions or expected reporting sequences. There is no curve value at zero
  votes counted, because the share is undefined there.

## Neutral presentation

Democratic affiliation uses blue and Republican affiliation uses salmon, with identical
chart scales and both named explicitly. Nonpartisan quantities use emerald green or Census-region
colors. Other affiliations and initially unresolved seats have their own categories.
Geographic shading always has a descriptive legend. The Senate map is about seat affiliation,
not competitiveness, and presidential margins are labeled with the historical year.
