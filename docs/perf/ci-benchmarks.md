# CI performance measurements

V2-C1 adds `pnpm bench:ci`, a CPU/SwiftShader subset alongside the existing hardware-only
`pnpm bench:gpu`. Software results never stand in for hardware FPS or for V2-B2's input-latency
and pixel-parity acceptance.

The CI job measures the PR base and head on one hosted runner. Each checkout installs its own
workspace dependencies; the measurement page is copied from head into base so the input, warmup,
sample count and measurement definitions are identical. The driver resolves canonical paths so
Vite's filesystem allow-list also works for symlinked checkouts and macOS temporary directories.
An HTTP or module-load failure is reported before any regression verdict.

The subset includes scatter calc at 100k and 1M points, 2D histogram calc at 100k, 1M-point pan,
and cartesian layout over that 1M-point chart. Seeded typed columns and real chart defaults/axes
are reused; module compilation and two warmups are excluded. Each case records seven samples
and compares their medians. Pan measures the interaction preview path; layout measures a
committed range update. These times include the browser/backend work those methods submit,
but do not claim a hardware frame rate or first-draw latency.

`tools/bench/src/ci/policy.ts` adopts 10% regression budgets. A change needs a dated ledger entry
that names its measured cause and chains from the old limit. At or above 10%, a rise of at least
1 ms fails CI; a smaller rise is still flagged in the job summary and PR comment. Incomplete,
non-finite or incompatible reports cannot pass as a successful comparison. Missing baselines on
main record results without a regression verdict; PRs require a comparable paired baseline.

CI keeps both reports for 90 days, writes its summary on failure as well as success, and updates
one comment on same-repository PRs. Forks receive the summary and artifact with no comment
write. The source workflow is `.github/workflows/ci.yml`; these changes have not been pushed or
run by GitHub yet.

For local measurements:

```sh
pnpm bench:ci --out performance-results --samples 7 --commit working-tree
pnpm bench:ci --baseline /path/to/base/performance.json --out performance-results
```

For an older checkout, run the driver from head with `--root /absolute/path/to/base`, after
installing that checkout's dependencies and copying `tools/bench/src/ci/` into it. The workflow
contains the exact paired steps. Reports from a different CPU/OS/architecture/browser/renderer
identity are rejected as a baseline.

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
