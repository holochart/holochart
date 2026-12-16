# ADR-031: Rendering stays on the main thread; heavy JavaScript moves to workers

- **Status:** Accepted (2026-12-06, by the owner: the 1M+ hover index always goes to the worker)
- **Date:** 2026-12-06
- **Deciders:** backlogv3 V3-S5; accepted by the owner
- **Related:** backlogv3 V3-S5, V3-S1; backlogv2 V2-C11; [ADR-011](011-calc-in-web-worker.md),
  [ADR-023](023-shared-renderer-context-budget.md)

## Context

V3-S5 proposes moving the whole chart off the main thread: the WebGL context on an
`OffscreenCanvas` in a worker, with the page forwarding input (V2-C11). The backlog gates it:
"start after V3-W1 shows main-thread time is the limit". This ADR records that measurement.

**Method.** `pnpm bench:compare --library holochart --runs 1 --profile <dir>` records a Chrome
CPU profile of each 3 s drag. The time is split into idle, Holochart JavaScript, native WebGL
calls and V8 overhead (`(program)`, GC). Machine: Linux, AMD Radeon RX 9070 XT, Chrome 157,
heavily loaded (load average 23–36 on 32 cores). One run each, so treat the shares as indicative.
Not published to `docs/perf`.

**Main thread during a drag, default config (`worker: false`).**

| Scenario                          | Drag fps | Idle | Holochart JS | Native WebGL calls |
| --------------------------------- | -------- | ---- | ------------ | ------------------ |
| heatmap, 1000²                    | 58       | 86%  | 6%           | < 1%               |
| line, 1M                          | 58       | 77%  | 13%          | ~1.4%              |
| scatter, 1M                       | 58       | 69%  | 20%          | < 1%               |
| scatter, 10M                      | 55       | 1%   | 89%          | < 1%               |
| scatter, 10M, `aggregate: 'auto'` | 58       | 1%   | 90%          | < 1%               |

At 10M points, 2.9 s of the 3.2 s goes to one thing. That is the hover index
(`render/src/picking/point-index-steps.ts`, `hilbert.ts`, flatbush), built in 8 ms slices on
the main thread after the first hover (V3-S1). Drawing itself, the three.js scene walk and the
GL calls, stays under 1% everywhere.

**The same drags with `config.worker: 'auto'`.** The index is built in the existing scatter
worker. Idle time during the 10M drag rises from 1% to 83%; at 1M it rises from 69% to 78%.
But `'auto'` also moves the calc and copies its input. First draw of 10M points went from
1.7 s to 6.4 s in this run, and the 10M markers drag dropped to 38 fps. The machine was loaded,
so the drop needs a rerun before anyone relies on it.

## Decision

1. **Keep rendering on the main thread.** Rendering is not where main-thread time goes. An
   `OffscreenCanvas` renderer would cost the most where Holochart is strongest:
   - The DOM layers would need a cross-thread protocol: the accessibility mirror, hover labels,
     legends, the modebar and DOM-drawn traces (ADR-030).
   - Input would need forwarding, and synchronous hit testing would become asynchronous.
   - The shared renderer (ADR-023) would have to move with it.

   By count, 25 files in runtime, render and components reference `HTMLElement` and 21 use
   `ownerDocument`. It would also keep only rendering work off the page, which the table
   shows is already small. V3-S5 stays parked, and is reopened only if a profile shows GL
   submission above about 25% of a frame.

2. **Move the remaining heavy JavaScript to the workers that already exist.** The one hot spot
   measured is the hover index of traces of 1M points or more. Build it in the scatter worker
   whenever workers are available, independently of whether the calc runs there. Fall back to
   main-thread slices when they are not. The calc keeps following `config.worker`. This changes
   the contract of `worker: false` (the default), which used to keep scatter interaction indexes
   on the main thread at every size; the owner chose this over keeping it (see "Alternatives").
   `spatialForHover` (`traces-basic/src/scatter/spatial.ts`) calls `spatialInWorker`. The worker
   host's own sliced fallback covers pages where no worker can be created.
3. **Keep the profile step in the benchmark.** `--profile` stays in `tools/bench` so this
   measurement can be repeated on the reference machines (V3-W1) before V3-S5 is reconsidered.

## Consequences

- No new rendering architecture; ADR-004 and ADR-023 stand.
- With decision 2, a 10M-point chart leaves the page about 80% idle while panning instead of
  about 1%. The cost is a copy of `x`, `y` and marker sizes into the worker. That is 240 MB at
  10M points, or 160 MB with a single marker size, held until the index is built.
- `config.worker`'s description changes: hover indexes of 1M+ points use a worker when one can
  be created, whatever the setting.

## Alternatives considered

- **`OffscreenCanvas` rendering (V3-S5 as written).** Rejected for now; see decision 1.
- **Keep the `config.worker` contract.** Document `worker: true` for very large traces, and
  leave the default on main-thread slices. Rejected by the owner: the default would keep a 10M
  chart's page busy while it pans.
- **A separate setting, such as `config.hoverIndexWorker`.** Rejected: one more option for a
  case the default should handle.

## References

- `tools/bench/src/compare/cli.ts` (`--profile`), `tools/bench/src/compare/scenarios.ts`
- `packages/traces-basic/src/scatter/spatial.ts` (`spatialForHover`, `buildInSlices`)
- `packages/traces-basic/src/worker/client.ts` (`spatialInWorker`)
- `packages/traces-basic/src/scatter/preparation.ts` (the `config.worker` gate)
