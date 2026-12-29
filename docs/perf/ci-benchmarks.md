# CI performance measurements

V2-C1 adds `pnpm bench:ci`, a CPU/SwiftShader subset alongside the existing hardware-only
`pnpm bench:gpu`. Software results never stand in for hardware FPS or for V2-B2's input-latency
and pixel-parity acceptance.

The CI job measures the PR base and head on one hosted runner. Each checkout installs its own
workspace dependencies; the measurement page is copied from head into base so the input, warmup,
sample count and measurement definitions are identical. The driver resolves canonical paths so
Vite's filesystem allow-list also works for symlinked checkouts and macOS temporary directories.
An HTTP or module-load failure is reported before any regression verdict.

Both checkouts are served at once and measured in turns: a round is one new page for each side, and
the side that goes first alternates. Every comparison takes two rounds. While a case is over its
budget the job measures that case again, up to eight rounds in all, and the median of them decides. A
full page takes about two minutes on GitHub's runner, too long to repeat every case. See
[Why pages and not samples](#why-pages-and-not-samples).

The subset includes scatter calc at 100k and 1M points, 2D histogram calc at 100k, 1M-point pan,
and cartesian layout over that 1M-point chart. Seeded typed columns and real chart defaults/axes
are reused; module compilation and two warmups are excluded. Each case records seven samples a
page (the histogram 21, after eight warmups) and compares the medians of all pages. Pan measures the interaction preview path; layout measures a
committed range update. These times include the browser/backend work those methods submit,
but do not claim a hardware frame rate or first-draw latency.

`tools/bench/src/ci/policy.ts` adopts 10% regression budgets. A change needs a dated ledger entry
that names its measured cause and chains from the old limit. At or above 10%, a rise of at least
1 ms fails CI; a smaller rise is still flagged in the job summary and PR comment. Incomplete,
non-finite or incompatible reports cannot pass as a successful comparison. Missing baselines on
main record results without a regression verdict; PRs require a comparable paired baseline.

CI keeps both reports for 90 days, writes its summary on failure as well as success, and updates
one comment on same-repository PRs. Forks receive the summary and artifact with no comment
write. The source workflow is `.github/workflows/ci.yml`.

For local measurements:

```sh
pnpm bench:ci --out performance-results --samples 7 --commit working-tree
pnpm bench:ci --base-root /absolute/path/to/base --out performance-results
pnpm bench:ci --baseline /path/to/base/performance.json --out performance-results
```

`--base-root` needs another checkout (a worktree) with its dependencies installed and
`tools/bench/src/ci/` copied into it; the workflow contains the exact steps. `--rounds` and
`--max-rounds` set how often it measures. `--baseline` compares with a recorded report, without
turns or extra rounds, so it is noisier. Reports from a different CPU/OS/architecture/browser/renderer
identity are rejected as a baseline.

## Why pages and not samples

Until 2026-12-23 the job measured base once and then head once, seven samples each, and failed pull
requests on code they didn't touch: `scatter.calc.1m` at +12% and +20%, `cartesian.layout.1m` at
2.1 → 3.4 ms. Samples of one page agree with each other; pages of the same code don't. Over 24 pages
of identical code on a 4-core Linux container, the median of `scatter.calc.1m` was between 15.0 and
20.4 ms, and that of `histogram2d.calc.100k` between 3.7 and 6.4 ms.

Drawing pages at random from those 24, 4,000 times for each method, gives how often identical code
fails, and how often a `scatter.calc.1m` made slower on purpose does:

| Rounds             | Identical code fails | 15% slower | 25% slower | 40% slower | Rounds on average |
| ------------------ | -------------------: | ---------: | ---------: | ---------: | ----------------: |
| 1 (before)         |                32.1% |        66% |        85% |        98% |                 1 |
| 6                  |                 9.6% |        80% |       100% |       100% |                 6 |
| 2, up to 8 (today) |                 1.4% |        53% |        92% |       100% |               2.6 |

The price is that a slowdown close to the 10% budget is caught about half the time. These numbers
come from one machine.

GitHub's runners turned out steady enough. In the last run of 62 pull requests (#148 to #213,
2026-12-24 to 2026-12-28) no case failed, and 60 of them needed only the first two rounds:

| Case                    | Base, ms     | Median change | Largest rise |
| ----------------------- | ------------ | ------------: | -----------: |
| `scatter.calc.100k`     | 1.1 to 2.85  |          8.0% |        22.0% |
| `histogram2d.calc.100k` | 2.4 to 5.5   |          2.2% |        11.9% |
| `scatter.calc.1m`       | 13.0 to 27.5 |          3.2% |         8.1% |
| `scatter.pan.1m`        | 0.2 to 0.5   |         12.5% |        83.3% |
| `cartesian.layout.1m`   | 0.95 to 2.5  |          8.0% |        32.1% |

Every rise above 10% was smaller than 1 ms, so it was flagged and didn't fail. That floor also means
that a case of 2 ms fails only when it gets 50% slower: only `scatter.calc.1m` is long enough for the
10% to decide alone.

## Page load: in turns, and again before failing

`page load (SwiftShader)` (`pnpm bench:load`) times 20 cases from navigation to a drawn chart. The
budget is unchanged: a case fails when its median total grows by at least 50 ms and 10% together
(`tools/bench/src/load/policy.ts`). CI builds base and head, then `--base-root` loads both in turns:

- Each round loads every case once from each side, and the order of the sides alternates, so a
  machine that slows down meanwhile changes both alike.
- After five rounds, only the cases over budget are loaded again, one round at a time, until none is
  over or a case has 15 loads a side (`--samples`, `--max-samples`). The median is over all of its
  loads. The report names the cases that were loaded again.

Until 2026-12-24 the job loaded base five times and then head five times, and a single case over
budget failed it. Pull request 124 failed that way twice, with the same shipped code on both sides:
`esm.heatmap.desktop.first` 403 → 463 ms, and on the re-run `script.heatmap.desktop.repeat`
335 → 387 ms. Most other cases stayed within 30 ms, so one unlucky median was the cause, not a
runner that got slower.

How often a job of 20 identical cases fails, and how often a case made slower on purpose does. This
is a simulation: the spread of loads comes from 30 loads of each case in a 4-core Linux container,
scaled down to hosted runners, where 880 comparisons in 44 pull requests had a standard deviation of
12 ms. The second half assumes a noisier runner, at 18 ms. Cases take 400 ms.

| Spread | Loads a side        | Identical job fails | +50 ms | +60 ms | +75 ms | +100 ms |
| ------ | ------------------- | ------------------: | -----: | -----: | -----: | ------: |
| 12 ms  | 5 (before)          |                0.4% |    54% |    83% |    98% |    100% |
| 12 ms  | 5, up to 15 (today) |               <0.1% |    24% |    69% |    97% |    100% |
| 18 ms  | 5 (before)          |                8.2% |    53% |    75% |    93% |    100% |
| 18 ms  | 5, up to 15 (today) |               <0.1% |    24% |    55% |    87% |     99% |

The price is that a slowdown right at the 50 ms limit is caught about one time in four instead of
one in two; from 75 ms on little changes. Two of the 880 comparisons grew by 50 ms or more. The simulation
gives every case the same scaled spread and leaves out drift, so read it as a comparison of the two
methods, not as a forecast.

In the container itself the spread is six times larger, and identical code still failed 22% of
simulated jobs with 15 loads. Don't judge the 50 ms budget on a machine like that.

## Local paired trial, 2026-10-11

[Base JSON](ci/2026-10-11-base.json), [working-tree JSON](ci/2026-10-11-head.json) and
[comparison](ci/2026-10-11-comparison.md) record a fresh-browser trial on the same M1 Max with
SwiftShader, against the committed v1.0 snapshot `2f42238`. Both runs used seven samples and two
warmups. Pan is 0.30 ms in both; 1M scatter calc is 1.80 → 1.90 ms; layout is 1.40 → 1.20 ms.
The 100k scatter and histogram rows are flagged for rises smaller than 1 ms. This verifies that
small increases are visible, rather than silently forgiven as noise. It is a local trial; it does
not demonstrate a successful hosted CI run, non-Apple hardware or the worker latency target.

## Hardware schedule

`.github/workflows/performance-gpu.yml` runs weekly or manually on a trusted self-hosted runner,
using `pnpm bench:gpu --runs 5 --profile`. That runner must have a real GPU and working native
ANGLE/GL; the existing runner refuses software rasterizers. Profiles and reports are uploaded
for 90 days. This workflow is separate from PR execution.

GitHub's runner inventory for this repository returned zero self-hosted runners on 2026-10-11.
Provisioning one is still required. Set `PERF_GPU_RUNNER_LABELS` to a JSON array of its labels
(default: `["self-hosted", "linux", "gpu"]`) and then set `ENABLE_GPU_BENCHMARKS` to `true`.
The hardware schedule remains gated until those external steps are complete. A non-Apple GPU
and an integrated GPU still need actual manual measurements recorded in `docs/perf/`.
