# C2: cold startup and large-grid first draw

Measured 2026-10-12 on Apple M1 Max, Chromium 153 headless, ANGLE Metal, DPR 1.
Five fresh-browser runs per case, interleaved with order reversed each round. The two batches
were separate before/after runs; the machine was busy (1-minute load 11–15 on 10 cores), so
these are local measurements rather than idle-machine calibration. CPU profiles are extra
diagnostic runs, include data generation, and never contribute to the timing medians.

Raw [before](c2-first-draw-2026-10-12/before.json),
[after](c2-first-draw-2026-10-12/after.json),
[line results](c2-first-draw-2026-10-12/lines.json) and
[target audit](c2-first-draw-2026-10-12/target-audit.json) retain all samples and CPU profiles.
Both batches identify `2f42238` with uncommitted changes; the changes between them are described
below. The older complete [GPU report](gpu-benchmarks.md) remains historical evidence.

| Case                           | Before median (range), ms | After median (range), ms |
| ------------------------------ | ------------------------- | ------------------------ |
| Empty chart                    | 121.1 (113.9–181.1)       | 120.2 (115.8–167.3)      |
| 2×2 heatmap, large-grid layout | 141.4 (138.6–148.9)       | 145.1 (138.2–155.2)      |
| 2×2 surface, large-grid scene  | 146.3 (145.2–446.9)       | 149.7 (148.3–161.0)      |
| 4096² heatmap                  | 341.5 (331.8–359.1)       | 316.8 (308.6–353.1)      |
| 1024² surface                  | 269.4 (261.8–279.6)       | 185.1 (182.5–185.5)      |

Times are `createChart` → `chart.ready` plus queued GPU work from `gl.finish()`. Data generation
is excluded. Baselines use the same canvas, layout and trace family as the large case, with
four values; their data extents and resulting tick labels can differ. Subtracting their medians
estimates added wall time, not isolated CPU/GPU algorithm time, because work can overlap.

## Startup and fixes

Empty-chart profiles identify context creation, shader first use, text metrics, text-worker
work, garbage collection and font loading. The smallest observed empty startup exceeded
100 ms in this protocol; tiny surfaces exceeded 140 ms. Cold chart startup therefore cannot
be counted inside the original 50/100 ms grid-work budgets in these measurements.

Surface axis detection previously flattened a million typed heights into a JavaScript array
before sampling at most 1,000 values. Native numeric typed rows now take the same linear-type
shortcut as numeric typed columns. Mixed arrays, custom iterators and multicategory detection
retain their original rules. This also avoids spread-argument overflow for very wide typed rows.
Sampled `autoType` self time falls from 74.0 to 0.1 ms; the surface median falls 31.3%.

Grid summaries now accumulate each row's sum/count in locals and keep minimum/maximum values
in locals instead of rereading array elements. Column sums, finite-value filtering, first-index
tie order and summary caching are preserved. Property tests compare averages with independent
row/column reductions over gaps and infinities. Sampled `scanGrid` self time falls 94.8 → 83.3 ms;
heatmap median falls 7.2%. This remains the heatmap's largest data-specific CPU cost.

Both upload paths already use single-channel float32 textures; heatmap's 4096² value texture is
67 MB, rather than the old 134 MB value/valid texture. Values are packed relative to an origin
to preserve precision. Colorscale LUTs and color-domain changes remain separate cached resources
and uniforms. Profiled heatmap packing is about 27 ms and upload about 24 ms; surface upload is
about 0.9 ms. Deferring colors until after readiness would change the fully-drawn contract and
does not address the dominant startup/summary costs. No texture or color correctness is relaxed.

## Targets, restated 2026-10-12

E11.1 now requires a 4096² grid to add **less than 100 ms above 2×2 heatmap startup**.
E14.3 requires a 1024² grid to add **less than 50 ms above 2×2 surface startup**. Absolute cold
latencies stay visible. The benchmark refuses a relative result without recorded chart timings
and matching canvas/DPR samples from the baseline in the same report.

| Target                                 | After                                   | Status                                                          |
| -------------------------------------- | --------------------------------------- | --------------------------------------------------------------- |
| E11.1 added wall time <100 ms          | 171.7 ms (316.8 total − 145.1 baseline) | Unmet; summary scanning, calc and packing remain follow-up work |
| E14.3 added wall time <50 ms           | 35.4 ms (185.1 total − 149.7 baseline)  | Met in this local run                                           |
| E16.9 solid line GPU cost ≤2× `Line2`  | 6.82 / 2.66 = 2.56×                     | Unmet; original target retained                                 |
| E16.9 dashed line GPU cost ≤3× `Line2` | 7.00 / 2.62 = 2.67×                     | Met in this local run                                           |

Line measurements use the isolated safe spike runner, 1M segments, 1024×640, three repetitions
per implementation, real Metal GPU timer queries. Implementations are grouped within one browser,
with a new context per repetition; the loop is uncapped, so its reported fps is not the chart's
60-Hz animation rate. No line shader was changed. These dated deviations preserve the unresolved
heatmap and solid-line work; the target audit does not turn those misses into passes. Pan/zoom
and orbit were not remeasured by this first-draw-only run.

## Reproduce

```sh
pnpm bench:gpu --only startup --only heatmap/large --only surface/perf-1024 \
  --runs 5 --mount-only --interleave --profile --out /tmp/c2-first-draw
```

Use `--only heatmap` or `--only surface` to include the corresponding baseline and sweep tests.
The safe line command remains in [S2.16](s2-16-first-draw-and-line-cost.md#commands).

## Exact calc-statistics follow-up (2026-10-12)

[A further five-round heatmap run](c2-first-draw-2026-10-12/statistics.json) supplies exact calc
statistics to the optional `GridInsight.statistics` contract. Calc records the first minimum
index alongside its existing maximum and finite count. A complete finite grid can then sum rows
and columns without repeating per-cell validity checks, count updates or extrema comparisons.
Sums still use JavaScript's double precision and the original row-major order; gaps and incomplete
or structurally invalid hints retain the original scan. Providers must supply exact statistics
for the same immutable values and dimensions. No values or accessible content are sampled.

Profiled summary self time falls 83.3 → 35.0 ms. The machine was busier in this follow-up
(load 17.1 → 18.2 on 10 cores, compared with 11.2 → 11.9 previously), so the total median change
316.8 → 310.6 ms is small and noisy. The tiny heatmap median is 153.0 ms and added grid time is
157.6 ms: the 100 ms target remains unmet. Raw samples and the separate diagnostic profiles
remain in the artifact; this is not an idle-machine performance claim.

Verification of the statistics follow-up: the full suite passes 9,093 tests in 652 files with
all coverage gates. After the final code-size cleanup and ordinary-row argument-limit fix,
402 tests in 24 files pass with coverage scoped to the changed algorithms (99.0% lines,
95.49% functions, 93.29% branches and 97.83% statements). Property tests compare hinted and
unhinted summary text, including overflow and first-tie order; incomplete, invalid and older
worker hints use the original scan. The final heatmap visual matrix passes ten cases, with two
explicitly skipped interaction/performance examples; the heatmap axe audit and two generated
summary checks also pass. The ordinary-row fallback uses `flatMap` rather than argument spread,
so a 200,000-value date row retains date detection without exceeding the argument limit.

All local bundle gates pass: full ESM is 527.462/545 kB and retains C9's 528.65 kB working-room
gate. The script measures 699.005 kB after trimming duplicate scan returns and deferred-statistic
placeholders, against a documented 699.25 kB limit (previously 699). Its ledger records the
0.195 kB growth from 698.810 kB; the single-file script includes accessibility summaries.
These functional/code-size cleanups preserve the measured algorithm; no additional GPU timing
batch is implied by the verification runs.

Final package/tooling typechecks, all 16 package builds, all 21 API reports, package/type-resolution
lint, ESLint and formatting pass. The API diff intentionally adds optional experimental
`GridInsight.statistics` and optional internal `CellValueStats.minAt`. The final browser rerun
passes all 13 selected checks (ten visuals and three accessibility/summary checks). Initial
core + graph is 240.917/241 kB, core + scatter 162.105/162.25 and basic 255.833/256 kB.
