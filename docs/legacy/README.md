# Legacy planning documents

History only. The current plan is [backlog.md](../../backlog.md) at the root; don't plan from the
files here, and don't take an open checkbox as work to do. They are kept for the story IDs that code
comments, commits and ADRs cite (`V2-B8`, `PL-M1`, `E7.3`, `GEO6`, `SITE-26`).

Archived on 2026-12-15, unless the table says otherwise.

| Document                                             | Was                                                                          | IDs                |
| ---------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------ |
| [backlogv2.md](backlogv2.md)                         | The engineering plan after the first alpha                                   | `V2-*`             |
| [backlogv3.md](backlogv3.md)                         | Why pick Holochart, and agent readiness                                      | `V3-*`             |
| [backlogv4.md](backlogv4.md)                         | Sharing, themes, slides, the render service                                  | `V4-*`             |
| [backlog-performance.md](backlog-performance.md)     | Page-load performance and smaller modules                                    | `PL-*`             |
| [backlog-busywork.md](backlog-busywork.md)           | Small jobs picked from v2 and v3                                             | `BW-*`             |
| [backlog-adversarial.md](backlog-adversarial.md)     | An adversarial review of the project                                         | Findings 1 to 12   |
| [plotly-parity-backlog.md](plotly-parity-backlog.md) | Plotly.js comparability, reviewed 2026-10-02                                 | `PC01` to `PC30`   |
| [carried-over.md](carried-over.md)                   | What happened to 287 checkboxes left open in the four documents below        |                    |
| [plan.md](plan.md)                                   | The original plan, 2026-09-23. Archived 2026-12-07                           | `E*`, `R*`         |
| [backlog.md](backlog.md)                             | The ship backlog to the first alpha. Archived 2026-12-07                     | `S*`, `GEO*`, `G*` |
| [backlog-site.md](backlog-site.md)                   | The docs site redesign. Archived 2026-12-07                                  | `SITE-*`           |
| [research.md](research.md)                           | HDR rendering and a data-to-video studio. Archived 2026-12-07                |                    |

## How reliable they are

The v2, v3, v4, performance and busywork files were updated by the agents doing the work. When each
item was checked against the code on 2026-12-15:

- Some items marked done were not: CI failed the coverage, lint and docs gates they claimed to pass.
- Some items marked open were built: most of the render service, exports that include the selection,
  and append for candlestick charts.
- The performance backlog lists module splits as not started although they were built on commits that
  no branch points to (LAND-1 in the current backlog).

So trust the code and [backlog.md](../../backlog.md), not the checkboxes here. The current backlog's
["Where the old IDs went"](../../backlog.md#where-the-old-ids-went) maps old IDs to new ones.
