# Planning index

Every planning document in this repository: what it covers, whether it is current, and which one
wins when two disagree. Start here before picking up work. Code and its tests are the final word
on what exists; these documents say what is planned.

## Current

| Document                                                | Covers                                                                                                                                         | Status                                                                                                      |
| ------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| [backlogv3.md](../../backlogv3.md)                      | Why pick Holochart (benchmarks, scale, the 2D↔3D continuum, catalogue, accessibility, Python) and agent readiness (tracks AG, AR). IDs `V3-*`. | Current. Each item's heading or checkboxes say what is done.                                                |
| [backlogv2.md](../../backlogv2.md)                      | The engineering plan after the first alpha: contracts, scale, export, catalogue, interaction, frameworks, Python, docs, release. IDs `V2-*`.   | Current. Its decisions for the owner are still open unless marked.                                          |
| [backlogv4.md](../../backlogv4.md)                      | Sharing, links, embeds and the payloads behind them.                                                                                           | Tracked draft. Use its checkpoints for sharing status.                                                      |
| [backlog-performance.md](../../backlog-performance.md)  | Page-load performance, first paint and per-trace loading. IDs `PL-*`.                                                                          | Supplemental implementation backlog. Its order of work applies within the page-load track.                  |
| [backlog-busywork.md](../../backlog-busywork.md)        | Small jobs (an hour to two days) with a medium or large payoff, from v2, v3, carried-over items and PR #57's CI. IDs `BW-*`.                   | A selection, not a plan: each item points to the v2/v3 item it comes from, which stays the source of truth. |
| [backlog-adversarial.md](../../backlog-adversarial.md)  | An adversarial review: the strongest case against the project, with evidence and mitigation options for each finding.                          | A critique, not a plan: findings that become work go into v2, v3 or the busywork list.                      |
| [release-criteria.md](../release/release-criteria.md)   | What has to be true before beta and before 1.0.                                                                                                | Draft for the owner to confirm; once confirmed, the only release bar.                                       |
| [plotly-parity-backlog.md](../plotly-parity-backlog.md) | Plotly.js comparability (PC01–PC30), reviewed 2026-10-02.                                                                                      | Reference. Its open items are in backlogv2's ID map.                                                        |
| [ADRs](../adr/README.md)                                | Decisions and their reasons. A **Proposed** ADR is open; **Accepted** ones bind the code.                                                      | Current.                                                                                                    |
| [carried-over.md](carried-over.md)                      | Dispositions for the 287 checkboxes left open at archival, including links to current work.                                                    | Historical ledger. The active backlogs track implementation and acceptance.                                 |

## Which one wins

1. An **Accepted ADR** over any backlog: change the decision with a new ADR, not a backlog line.
2. **backlogv3.md** over **backlogv2.md** for the items v3 promotes or takes over (its
   [ID map](../../backlogv3.md#id-map-v2-items-this-file-depends-on-or-promotes)). Otherwise
   backlogv2 is the engineering plan and v3 does not repeat it.
3. **backlogv2.md** over everything in [`archive/`](archive/): its
   [ID map](../../backlogv2.md#id-map-earlier-backlogs-to-this-one) says where the earlier items went.
4. **release-criteria.md**, once confirmed, over the release bars in the archived `plan.md` (M7
   exit), `backlog.md` ("shippable") and `plotly-parity-backlog.md`.

`backlogv4.md` is tracked as a draft. Accepted ADRs and the current engineering plan still apply
to shared dependencies such as the custom element, untrusted figures and headless export.

`backlog-busywork.md` and `backlog-adversarial.md` never win. Where a busywork entry and the v2
or v3 item it cites disagree, the cited item is right. The adversarial review proposes; it decides
nothing until its findings are taken into a backlog.

## Archived

Kept for history and for the story IDs later backlogs cite (`E7.3`, `S3.1`, `GEO6`, `SITE-26`).
Each starts with a line saying it is archived. Do not plan from them; open items that still matter
are in [carried-over.md](carried-over.md) or in a current backlog.

| Document                                   | Was                                                                                          |
| ------------------------------------------ | -------------------------------------------------------------------------------------------- |
| [plan.md](archive/plan.md)                 | The original plan (version 1.1, 2026-09-23): vision, architecture, epics E0–E21, milestones. |
| [backlog.md](archive/backlog.md)           | The ship backlog to the first alpha and 1.0 (phases 1–3, `S*`, `GEO*`, `G*`).                |
| [backlog-site.md](archive/backlog-site.md) | The docs site redesign, waves 1–4 (`SITE-*`). Evidence stays in [`docs/site/`](../site/).    |
| [research.md](archive/research.md)         | HDR rendering and a data-to-video studio; now backlogv2's V2-K1 and V2-K2.                   |

## Related, not plans

- [ARCHITECTURE.md](../../ARCHITECTURE.md): how the code is built today.
- [CONTRIBUTING.md](../../CONTRIBUTING.md) and [AGENTS.md](../../AGENTS.md): how to work in this
  repository.
- [docs/release/](../release/README.md): versioning, bundle size, releasing, browser support.
- [docs/perf/](../perf/) and [docs/spikes/](../spikes/README.md): measurements, not plans.

## Adding a planning document

Put a new backlog at the root next to the others (`backlogvN.md`), add a row above with its
status, and say in it which earlier document it replaces or extends. When one is superseded, move
it to `archive/`, add the archived notice as its first line, and record where its open items went.
