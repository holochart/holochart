# Sources: the closest races of 2026

Snapshot retrieved **2026-10-28**. `snapshot.json` is generated from the two research files in this folder:

```bash
python3 convert.py senate-research.json house-gov-research.json snapshot.json
```

`senate-research.json` and `house-gov-research.json` keep every number with its source URL, the pinned Wikipedia
revision where one was used, and the retrieval time. `convert.py` and `convert_house.py` only rename fields,
choose the Silver Bulletin (Senate) or Decision Desk HQ (governor) average, and normalize Polymarket prices
so the two main candidates sum to 100%. They do not compute or estimate any input.

## Conventions

- Margins are Republican minus Democratic percentage points. In Nebraska's Senate race the independent
  (Dan Osborn) replaces the Democrat; there is no Democratic nominee.
- Monthly trend values are plain means of the listed polls by end month, including partisan polls.
  They are not aggregator averages.
- The polling-error illustration (`simulateSenate` in `analysis.mts`) is seeded and labeled as an
  illustration on the page. It is not a forecast.

## Senate

- Nebraska: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Nebraska) (revision 1382333605)
- Iowa: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Iowa) (revision 1382373851)
- Kansas: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Kansas) (revision 1382369941)
- South Carolina: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_South_Carolina) (revision 1382376146)
- Maine: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Maine) (revision 1382307509)
- Texas: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Texas) (revision 1382347189)
- Alaska: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Alaska) (revision 1382336526)
- Michigan: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Michigan) (revision 1382283084)
- Ohio: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_special_election_in_Ohio) (revision 1382374596)
- Minnesota: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Minnesota) (revision 1382177967)
- Florida: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_special_election_in_Florida) (revision 1382328181)
- New Hampshire: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_New_Hampshire) (revision 1382247288)
- Georgia: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Georgia) (revision 1382267810)
- North Carolina: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_North_Carolina) (revision 1382345721)
- Mississippi: [nominees, ratings, polls, aggregates, fundraising](https://en.wikipedia.org/wiki/2026_United_States_Senate_election_in_Mississippi) (revision 1382314180)

Generic ballot: Silver Bulletin generic congressional ballot average (daily model series from the Datawrapper chart embedded at https://www.natesilver.net/p/generic-ballot-average-2026-nate-silver-bulletin-congress-polls, dataset https://datawrapper.dwcdn.net/rfiFi/4714/dataset.csv; page shows "Updated October 26, 2026").

### Senate caveats

- Scope: all 2026 Senate races Cook rates Toss-up/Lean/Likely as of Oct 20, 2026 (AK, GA, IA, KS, ME, MI, MN, MS, NE, NH, NC, OH, SC, TX), plus the Florida special, which Cook rates Solid R but Sabato, Inside Elections, and Silver Bulletin rate Likely R. The array is sorted by closeness of the Silver Bulletin average, and MS (no average) is last.
- Primary data source: English Wikipedia race pages, retrieved 2026-10-28 (~11:05-11:20 UTC) and pinned by revisionId in each race's sources. Ratings, aggregator averages, polls, and fundraising were machine-parsed from those pages' wikitext tables and spot-checked by hand against the raw wikitext. Wikipedia is a secondary transcription, so re-check against the primary sources before publishing.
- Ratings: Cook (dated Oct 20), Sabato (Oct 14, or Oct 27 for IA/NC/SC/FL), and Inside Elections (Oct 15) come from each page's Predictions table. Cook's own site returned 403. Cook's Oct 20 changes (MN Likely D to Lean D, SC Likely R to Lean R, MS Solid R to Likely R) and the Oct 6 changes (KS to Toss-up, NH to Lean D, NC to Likely D) were cross-checked against 270toWin and political.org coverage. Inside Elections uses 'Tilt' categories.
- currentAverage is always Silver Bulletin as listed in Wikipedia's 'Aggregate polls' table. otherAverages carries 270toWin, DDHQ, FiftyPlusOne, RCP, etc. Averages do not include undecided/other, so D+R < 100. Alaska's Silver Bulletin figure is stale (updated Oct 8); its RCP/DDHQ rows were updated Oct 11-12. Mississippi has no aggregator average on Wikipedia, so its average is null.
- trend values are NOT aggregator averages. They are plain monthly means computed here from the polls listed on Wikipedia: one entry per poll (LV version preferred, otherwise the first-listed variant), bucketed by field end date, partisan and sponsored polls included. Months with no polls are null. Some early-summer entries are pre-primary hypothetical match-ups (for example MI June-July, before El-Sayed was the nominee, and ME July). Maine's series starts in July, since Jackson became nominee July 25 after Platner withdrew. MS has only two polls since June.
- polls: the 8 most recent distinct polls since June 1, 2026 for every race (MS has only 2). When a pollster published several versions (LV/RV, with/without leaners or third parties), the LV version is used, and among LV versions the first-listed one. Pollster labels keep Wikipedia's partisan tags, e.g. '(R)', '(D)'. sampleSize is null where Wikipedia lists '–' or TBA (e.g. Marist LV subsamples). moe is null where not listed.
- Nebraska: there is no Democratic nominee. Polls, trend, and averages use key 'I' for independent Dan Osborn instead of 'D'.
- Alaska: poll numbers are first-choice (first-past-the-post table) figures. The ballot has two Republicans named Dan Sullivan (incumbent Dan S. Sullivan and Dan J. Sullivan Jr.). Wikipedia also has a separate RCV-round table, not used here.
- South Carolina: per Wikipedia, Sen. Lindsey Graham died July 11, 2026, and his sister Darline Graham was appointed and sworn in July 14 and won the Aug 25 special GOP runoff. Polymarket lists her as 'Darline Graham Nordone'. These are unusual facts, so verify them independently before publishing.
- Texas: Cornyn lost the GOP primary runoff to Ken Paxton (Wikipedia says 63.8% for Paxton). Maine: Democratic nominee Graham Platner withdrew July 10 and Troy Jackson was chosen at the July 25 convention.
- Fundraising: cumulative 2025-26 cycle receipts (totalRaised), disbursements, and cash on hand through Oct 14, 2026 (FEC pre-general report coverage), from Wikipedia's FEC-sourced tables. ME, TX, IA, and KS were cross-checked against the FEC API and matched. The other states could not be checked because the FEC DEMO_KEY rate limit was hit. Wikipedia tables omit some minor candidates.
- previousResult: the last regular or special general election for the same seat. GA is the Jan 2021 runoff, OH and FL use 2022 (the seats now up in specials), and NE uses the 2024 special. AK 2020's 'D' is Al Gross, an independent who held the Democratic nomination. pres2024 margins are computed from Wikipedia infobox percentages (R% minus D%).
- Forecasts: Polymarket prices were fetched 2026-10-28T11:10:28Z and Kalshi last-trade prices 2026-10-28T11:10:45-56Z, both via public APIs. These are market prices, not model probabilities, and Kalshi sides can sum to slightly more than 1. Silver Bulletin, Race to the WH, and Economist race-level probabilities were not retrieved (Silver Bulletin is paywalled, the others were not findable as text) and are null. A Newsweek snippet quoted Silver Bulletin figures (e.g. Brown 73.9% in OH, Jackson 70.6% in ME, Talarico 60.7% in TX) but its date was unclear, so those figures were omitted.
- Generic ballot: daily Silver Bulletin model series (dem/rep columns) from the Datawrapper dataset behind natesilver.net's generic ballot page, sampled on the 1st and 15th of each month plus the latest date (2026-10-27: D 51.0, R 42.2). This matches Wikipedia's Oct 27 transcription. Values are rounded to 0.1. Other aggregators differ by about 1 point (see crossCheck).
- Nothing here is estimated or invented. null means not found.

## Governors and House

- Alaska governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Alaska governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Alaska_gubernatorial_election>
- Alaska governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Alaska_gubernatorial_election>
- Alaska governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Arizona governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Arizona governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Arizona_gubernatorial_election>
- Arizona governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Arizona_gubernatorial_election>
- Arizona governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Florida governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Florida governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Florida_gubernatorial_election>
- Florida governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Florida_gubernatorial_election>
- Florida governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Georgia governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Georgia governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Georgia_gubernatorial_election>
- Georgia governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Georgia_gubernatorial_election>
- Georgia governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Iowa governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Iowa governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Iowa_gubernatorial_election>
- Iowa governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Iowa_gubernatorial_election>
- Iowa governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Kansas governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Kansas governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Kansas_gubernatorial_election>
- Kansas governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Kansas_gubernatorial_election>
- Kansas governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Michigan governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Michigan governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Michigan_gubernatorial_election>
- Michigan governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Michigan_gubernatorial_election>
- Michigan governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Nebraska governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Nebraska governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Nebraska_gubernatorial_election>
- Nebraska governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Nebraska_gubernatorial_election>
- Nebraska governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Nevada governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Nevada governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Nevada_gubernatorial_election>
- Nevada governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Nevada_gubernatorial_election>
- Nevada governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Ohio governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Ohio governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Ohio_gubernatorial_election>
- Ohio governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Ohio_gubernatorial_election>
- Ohio governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Oregon governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Oregon governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Oregon_gubernatorial_election>
- Oregon governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Oregon_gubernatorial_election>
- Oregon governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Texas governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Texas governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Texas_gubernatorial_election>
- Texas governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Texas_gubernatorial_election>
- Texas governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- Wisconsin governor, ratings: <https://en.wikipedia.org/wiki/2026_United_States_gubernatorial_elections#Predictions>
- Wisconsin governor, nomineesPollsAverages: <https://en.wikipedia.org/wiki/2026_Wisconsin_gubernatorial_election>
- Wisconsin governor, previousGovernor: <https://en.wikipedia.org/wiki/2022_Wisconsin_gubernatorial_election>
- Wisconsin governor, pres2024: <https://en.wikipedia.org/wiki/2024_United_States_presidential_election#Results_by_state>
- House districts: <https://www.270towin.com/2026-house-election/table/cook-political-report-2026-house-ratings>
- House districts: <https://en.wikipedia.org/wiki/2026_United_States_House_of_Representatives_election_ratings>
- House districts: <https://en.wikipedia.org/wiki/2026_United_States_House_of_Representatives_elections>
- House districts: <https://www.270towin.com/2026-house-election/table/cook-political-report-2026-house-ratings> — 270toWin per-district data (margin_congress / margin_president fields, D-minus-R, sign flipped here). Presidential figures on redrawn districts match The Downballot's new-lines estimates where spot-checked (CA-22 Trump +1.8, TX-15 Trump +17.8).
- House districts: <https://en.wikipedia.org/wiki/2024_United_States_House_of_Representatives_elections>
- House districts: <https://api.open.fec.gov/v1/candidates/totals/?election_year=2026&office=H> — FEC candidate totals; cash_on_hand_end_period from the latest report (pre-general, coverage through 2026-10-14 for all matched nominees)
- House rating counts: <https://www.270towin.com/2026-house-election/table/cook-political-report-2026-house-ratings>
- House rating counts: <https://newsweek.com/map-shows-closest-house-races-as-cook-shifts-19-seats-toward-democrats-12611217>
- House rating counts: <https://en.wikipedia.org/wiki/2026_United_States_House_of_Representatives_election_ratings>

### Governor and House caveats

- Sign convention: every margin field named *RminusD is Republican % minus Democratic % in percentage points (positive = R ahead).
- Governor polling: polls/averages are transcribed from each Wikipedia race page (retrieved 2026-10-28), not pulled directly from the aggregators (RCP/DDHQ/Silver Bulletin pages were not fetched). Spot checks: AJC/UGA GA poll (46-45, 1,000 LV, +/-3.1) and Marquette WI Sept poll (49-46 LV, n=692, +/-4.8) match news reports; RCP Ohio 48.7-44.3 matches the Washington Post-cited figure.
- currentAverage uses Decision Desk HQ for every state where Wikipedia lists it (asOf = DDHQ update date); all other aggregators listed on Wikipedia are in otherAverages. Oregon has only a Silver Bulletin average (Oct 8); Alaska has no aggregator average (null).
- trend = unweighted monthly mean of the polls listed on Wikipedia, bucketed by field END date, one entry per poll (LV preferred over RV/A, full-field version preferred over head-to-head), includes partisan/sponsored polls. Months with no polls are null. This is a derived figure, not an aggregator average.
- polls = 5 most recent by end date, same selection rule. moe null = not reported; sampleSize null = Wikipedia shows population without n (e.g. Marist LV subsamples).
- Alaska (top-four primary + ranked-choice general): three Republicans (Wilson, Bronson, Taylor) and one Democrat are on the ballot. Alaska polls are the FINAL ranked-choice round (Kreiss-Tomkins vs. Wilson). Previous-governor 2022 figures are first-round shares (Dunleavy won outright).
- Nebraska governor polls exclude America First nominee Brett Lindstrom (~4-9%) and LMN candidate Rick Beard from D/R columns; D and R shares are therefore low.
- Nevada: Wikipedia lists a Grassroots Targeting (R) poll dated "July 8-6, 2026" (probable typo); it is bucketed in July.
- Wisconsin: Wikipedia shows no general-election polls after Oct 9; a Marquette poll was scheduled for release Oct 28 and is not included.
- Cook governor ratings are as of Oct 27, 2026 (final ratings: Kansas moved Lean R -> Toss-up and Nebraska Likely R -> Lean R that day; Ohio Toss-up -> Lean D on Oct 23; Alaska Toss-up -> Lean D ~Oct 13). Sabato and Inside Elections ratings are as transcribed on Wikipedia; Sabato/IE sites were not fetched (403).
- Governor races included: all 13 rated Toss-up or Lean by Cook (Toss-up: GA, KS, NV, WI; Lean D: AK, AZ, IA, MI, OH, OR; Lean R: FL, NE, TX).
- Mid-decade redistricting in effect for 2026: AL, CA, FL, LA, NC, OH, TN, TX, UT (per Wikipedia). Missouri's 2025 map was NOT used (2022 map stays after SCOTUS stay on Sept 25, 2026); Virginia's amendment was struck down by the VA Supreme Court (May 8, 2026), so Virginia uses its old map.
- House districts: all 50 seats rated Lean D, Toss-up or Lean R by Cook as of Oct 23 (17 Toss-up, 16 Lean D, 17 Lean R). Of the Lean D seats 12 are R-held (Cook marks them as flips).
- house2024MarginRminusD: for unchanged districts it is the actual 2024 result (270toWin, one decimal). For districts redrawn for 2026 it is the 2024 result on the OLD lines with the same number (rounded Wikipedia percentages) and is labeled as such; FL-22 and TX-35 are new seats -> null.
- pres2024MarginRminusD is on the lines used in 2026 (270toWin/Downballot). Small (~0.1-0.3 pt) disagreements with other sources exist, e.g. VA-02: 270toWin Trump +0.2 vs. Akashic Trump +0.3.
- AK-AL D nominee per Wikipedia is Eric Hafner (D), who files no FEC reports; cash on hand null.
- TX-34 R nominee Eric Flores: FEC match uses candidate H-id for "FLORES, ERIC" (not Mayra Flores, who also filed for TX-34).
- Cook counts cited as of Oct 23 differ from the Oct 9 snapshot (21 Toss-ups); Cook may update again before Nov 3.
