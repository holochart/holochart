> **Archived (2026-12-15): not the current plan.** Kept for history and for the story IDs that code and commits cite. Current work is in [backlog.md](../../backlog.md); see the [legacy index](README.md).

# Holochart: an adversarial review

The strongest case against Holochart as it stands, put the way a skeptical adopter, a competitor
or a reviewer would put it, with the evidence for each point and a few ways to answer it. Written
2026-12-07 against `a7ba92b` (`npm-release-preflight`, PR #57). Numbers come from the repository,
PR #57's CI run 47986669774, `docs/perf/comparison.md`, GitHub, npm and PyPI on that date.

This is a critique, not a plan. Where a finding turns into work, put it in `backlogv2.md`,
`backlogv3.md` or [backlog-busywork.md](backlog-busywork.md); the
[planning index](README.md) says which wins. The review argues one side on purpose;
[What holds up](#what-holds-up) gives the other.

## Summary

| #   | Finding                                                                 | Severity | Recommended answer                                   |
| --- | ----------------------------------------------------------------------- | -------- | ---------------------------------------------------- |
| 1   | Nobody uses it yet, and the work goes into plans and breadth            | Critical | Ship what exists; freeze breadth until users arrive  |
| 2   | The speed story doesn't hold at the sizes most charts are               | Critical | Narrow the claim; fix small-chart startup            |
| 3   | It is heavy: 769 kB gzipped for one 2D chart                            | High     | Drop the bundled font by default; partial bundles    |
| 4   | Nobody can review what is being merged                                  | High     | Cap change size; split what blocks the release       |
| 5   | One person, personal infrastructure                                     | High     | Second maintainer with publish rights; project-owned |
| 6   | The package names are not yours yet                                     | High     | Claim the npm and PyPI names (owner action)          |
| 7   | "Plotly-compatible" is unmeasured, and misses Plotly's large-data trace | High     | Run the corpus and publish the rate                  |
| 8   | WebGL2 or nothing, tested on a software renderer                        | Medium   | State the support matrix; test real devices          |
| 9   | Accessibility is claimed ahead of any audit                             | Medium   | Say "in progress" until an audit says otherwise      |
| 10  | The trust boundary assumes developers write every figure                | Medium   | Define what a shared figure may carry                |
| 11  | Dependencies already out of range                                       | Medium   | Widen `three`; plan for troika                       |
| 12  | Documents drift from the code, in both directions                       | Medium   | Fewer documents, each with an exit metric            |

## 1. Nobody uses it yet, and the work goes into plans and breadth · Critical

**The case.** Eleven weeks in, the GitHub repository has 1 star, 0 forks and 1 open issue. npm's
`latest` is `0.1.0-alpha.0`, published 2026-10-10: two months of work, PR #57's 140,000 added
lines among it, have not reached anyone. Meanwhile the project carries 18 packages, 51 chart-type
pages, election and taxi demos, a Python bridge, a CLI, an MCP server, an agent eval harness, and
a draft v4 for a hosted sharing service. The plans run to more than 8,000 lines across
`backlogv2.md`, `backlogv3.md` and the archive, before `backlogv4.md`, the busywork list and this
file. A competitor would say Holochart is being designed for users it hasn't met.

**Options.**

- **A. Ship now, then freeze breadth.** Get PR #57 green (busywork BW-01 to BW-10), publish
  `0.1.0-alpha.1`, and take no new track until a stated number of outside users or issues exist.
  Cost: features wait; the demos and agent work stop growing. Gain: every later choice gets
  feedback.
- **B. Pick one wedge.** Plotly users whose data outgrew plotly.js (finding 2 says that's where
  Holochart wins) via the plotly.py renderer and `scattergl` (finding 7). Everything else goes
  to maintenance. Cost: the 3D and sharing stories go quiet. Gain: one claim, easy to prove.
- **C. Keep the breadth, gate it.** Each new track needs a usage signal first: a request, a
  download count, a user. Cost: weaker discipline than A. Gain: nothing is thrown away.

**Recommendation:** A and B together. B tells A what the first release notes say.

## 2. The speed story doesn't hold at the sizes most charts are · Critical

**The case.** Holochart is a GPU library, so the first thing anyone checks is speed. The project's
own comparison (`docs/perf/comparison.md`) lists where it is behind:

- 10,000-point scatter: first draw 217 ms against 33 ms for d3 on Canvas 2D; dragging runs at
  36.6 fps where plotly.js, plotly.js WebGL and both d3 variants hold 54 to 60.
- 100,000 points: 407 ms first draw against 66 ms (d3 Canvas 2D).
- 10 million points: dragging at 35.7 fps against 59.3 for plotly.js's WebGL trace.
- Heap use above d3 in every scenario measured, and above plotly.js for candlesticks.

All of it is from one machine with a 1-minute load average up to 57.6 on 32 cores. A reviewer
would say the evidence is weak where it is good and bad where it is strong.

**What holds:** at 1M and 10M points Holochart draws first in 357 ms and 2.0 s against
3.5 s and 35 s for plotly.js WebGL, with a third of the memory, and plotly.js's SVG traces collapse
from 100,000 points.

**Options.**

- **A. Narrow the claim** to what the numbers show: "keeps charts interactive at millions of
  points, where plotly.js stalls". Cost: gives up "fast" in general. Gain: every claim holds.
- **B. Treat small-chart startup as a budget.** 217 ms for 10,000 points is shader compilation,
  font loading and pipeline setup, not drawing. Profile it, set a first-draw budget for the
  10,000-point scatter, and gate it in CI (V2-C1). Cost: a week or two of profiling.
- **C. Re-measure before quoting anything**: an idle machine, plus one integrated GPU and one
  phone (V2-C1's open bullet). Cost: hardware and an afternoon. Gain: numbers that survive a
  reviewer.

**Recommendation:** A now, C before the "Why Holochart" page is promoted, B as the first perf
work after the release.

## 3. It is heavy · High

**The case.** A 2D chart loads 769 kB gzipped (script, the TeX Gyre Heros font and a lazy view),
8 times d3's 93 kB; a 3D chart, 883 kB. plotly.js is heavier at 1,486 kB, but the comparison
users make is with Chart.js, ECharts and uPlot. The full ESM budget is 548 kB against a 560 kB
ceiling. PR #57 fails nine size entries, one of them the text engine's lazy chunk at 305 kB
against 49 kB.

**Options.**

- **A. Use the system font by default** and make the built-in font opt-in for exact
  cross-platform output (exports, visual tests). Cost: text measures differently per OS; the
  visual suite already pins its own font. Gain: likely the largest single saving for page loads.
- **B. Make the partial bundles the documented default.** "Import what you draw"
  (`core + scatter` measures about 167 kB) instead of the full bundle in quick starts. Cost: one more
  decision for new users. Gain: most pages ship a third of the bytes.
- **C. Freeze the ceiling for real.** A PR that grows the shipped bytes states the cost in its
  description; nine entries over budget is the policy not holding. Cost: friction. Gain: the
  ceiling means something.

**Recommendation:** fix the 305 kB chunk first (it is a bug, BW-08), then A and B.

## 4. Nobody can review what is being merged · High

**The case.** About 249,000 lines of package source (tests and generated code excluded) in 196
commits over 11 weeks, by one person, 122 of the commits co-authored by an AI model. Commit
`41a9908` alone changes 1,335 files (+140,147 lines). PR #57 is that commit and three more, and its
CI fails in 15 jobs: 200 visual examples have no baseline, so nothing compared their pixels;
coverage gates fail; nine size budgets are over. No one, human or model, has read all of it. Bugs
in code nobody has read are found by users, and finding 1 says there aren't any.

**Options.**

- **A. Split PR #57 into stacked PRs by track**, each green before the next. Cost: days of git
  work, and the merge with `main` gets harder. Gain: each part is reviewable and revertible.
- **B. Merge once green and let the tests be the review**, with one read-through per package
  afterwards against its `AGENTS.md`. Cost: accepts unread code into a release. Gain: fastest
  path to finding 1's answer.
- **C. Cap change size from now on.** A CI check that fails a PR over a set number of changed
  lines, generated files and baselines excluded, with a label to override. Cost: agents must
  plan smaller waves. Gain: the problem stops growing.

**Recommendation:** B for PR #57 (it is too late to split cheaply), C from the next PR.

## 5. One person, personal infrastructure · High

**The case.** One human maintainer. The docs are served from a personal domain (`mk7s.dev`), the
npm scope is `@mk7s`, the docs deploy is a manual command, npm publishing still uses a long-lived
token (V2-A4), and the first PyPI upload waits on the maintainer. A company evaluating Holochart
asks what happens when that person is unavailable, and the answer today is that nothing ships.

**Options.**

- **A. A second maintainer with publish rights** on GitHub, npm and PyPI, even if part-time.
  Cost: finding and trusting someone. Gain: the strongest answer there is.
- **B. Move to project-owned infrastructure**: a `holochart` npm organization, a project domain
  for the docs, deploys from CI with trusted publishing (BW-46). Cost: a rename for the scoped
  packages before 1.0, which is the cheapest time for it. Gain: nothing depends on one account.
- **C. Write it down**: a GOVERNANCE page with a succession and escrow plan (V2-J4). Cost: an
  afternoon. Gain: the question gets an answer, even a modest one.

**Recommendation:** C now, B before beta, A when finding 1 produces candidates.

## 6. The package names are not yours yet · High

**The case.** The unscoped `holochart` on npm and both `holochart` and `holochart-py` on PyPI
return 404: anyone can register them. The Python package installs as `holochart-py` and imports as
`holochart`, so the import name invites a lookalike package. A squatted name is a malware vector
with Holochart's name on it, and it can't be taken back once someone has it.

**Options.**

- **A. Claim the three names** with placeholder releases pointing at the real packages. Cost: an
  hour of the owner's time; it is publishing, so the owner does it. Gain: closes the risk.
- **B. Rename the Python package to `holochart`** so install and import names match. Cost: the
  docs and V3-P1's one-liner change. Gain: no lookalike.
- **C. At least claim PyPI's `holochart`**, the import name, if one rename is too many.

**Recommendation:** A this week; decide B before the first PyPI upload, since it can't change
cheaply after.

## 7. "Plotly-compatible" is unmeasured · High

**Follow-up (2026-12-11).** V2-E1 now measures the pinned 1,308-mock corpus. The results show
successful first frames and schema losses. Per-trace visual agreement remains in V3-W3.
[Corpus results](../../apps/docs/reference/plotly-compat.md#figure-corpus).

**The case.** Compatibility with Plotly is the adoption story, but its measure, the share of
plotly.js mocks that render, doesn't exist yet (V2-E1, V3-W3 blocked on it). The type Plotly
users pick for large data, `scattergl`, isn't registered, so the users finding 2 says Holochart
serves best get an error first (V2-E2). The plotly.py bridge imports a private module
(`plotly.io._base_renderers`), and the bridge's own test fails on plotly 5.

**Options.**

- **A. Build the mock corpus runner and publish the number**, however low, with the failure list
  (V2-E1: `tools/mock-runner` doesn't exist yet). Cost: about a week. Gain: a measured claim, and
  a ranked to-do list for the attribute work.
- **B. Say "Plotly-shaped" until the number is good**: same figure format and API names, without
  a compatibility promise. Cost: a weaker headline. Gain: no claim a user can disprove in a minute.
- **C. Fix the cheap misses first**: `scattergl` and `scatterpolargl` aliases with one warning
  that lists what was dropped (BW-25), and the private import (BW-42).

**Recommendation:** C this week, A before beta, B in the copy until A says otherwise.

## 8. WebGL2 or nothing, tested on a software renderer · Medium

**The case.** Without WebGL2 a chart shows an error message, not a chart; there is no Canvas 2D or
SVG path. Visual tests run on SwiftShader, the interaction suite runs on Firefox and WebKit only
nightly, the manual Safari and iOS pass is still open (carried over), and all hardware numbers come
from one AMD card. Corporate VDI, old Android and locked-down browsers are where charts fail
silently, and a dashboard with many charts meets the browser's context limit unless it uses the
shared renderer.

**Options.**

- **A. A static fallback**: when WebGL2 is missing, render server-side (the export package) or show
  an image exported at build time. Cost: a server, or a build step. Gain: something always shows.
- **B. A Canvas 2D path for the basic traces** (scatter, line, bar). Cost: weeks, and a second
  renderer to keep in sync. Gain: true graceful degradation.
- **C. Publish the support matrix honestly** and run one real-device pass (integrated GPU, iPhone,
  Android) per release. Cost: a day per release. Gain: users know before they hit it.

**Recommendation:** C, and A for docs pages and exports, where it's nearly free. B only if
finding 1 brings users who need it.

## 9. Accessibility is claimed ahead of any audit · Medium

**The case.** The accessibility work is real: summaries, a hidden table, keyboard navigation. But
no screen reader has been run against it (V3-Y1 open), two contrast failures are allowlisted
rather than fixed, several families have no keyboard stops or highlights (V2-F5, BW-24), and the
translated announcements were machine-translated without a native reader. A canvas chart that
calls itself accessible will be tested by someone who relies on it.

**Options.**

- **A. Say "accessibility in progress"** with a list of what works and what doesn't, until an
  audit passes. Cost: a weaker claim. Gain: trust.
- **B. Pay for one external audit** with NVDA, JAWS, VoiceOver and TalkBack (V3-Y1), and publish
  the report. Cost: money. Gain: the strongest evidence a library can show.
- **C. Make the cheap fixes a release gate**: contrast allowlist empty, every family navigable.
  Cost: blocks releases on a11y work. Gain: no regressions.

**Recommendation:** A now; C for beta; B before 1.0.

## 10. The trust boundary assumes developers write every figure · Medium

**The case.** Today a figure and its config come from the developer's code, and the code trusts
them: a custom modebar icon's `svg` is inserted as markup ("trusted developer config",
`packages/components/src/modebar/modebar.ts:181`), and a strict CSP needs `blob:` workers and
`style-src 'unsafe-inline'`. The roadmap moves the other way: share links that carry the chart in
the URL (V4-L2), embeds, an MCP server that turns model output into charts, a hosted render service
(V4-R1). Once a figure comes from a URL or a model, any field that is trusted becomes an injection
point.

**What holds:** rich text is built from text nodes with links sanitized
(`packages/runtime/src/fx/richtext.ts`), and headless export aborts every request off its own
origin (`packages/export/src/browser.ts:56`).

**Options.**

- **A. Define what a shared figure may carry**: data and layout only, no config, no functions, no
  markup, enforced by the share payload's schema (V4-L1) and by the untrusted-input validator
  that Track AG is building. Cost: some shared charts lose custom buttons. Gain: one rule to audit.
- **B. A threat model and a fuzzer** for untrusted figures, run in CI, before any share link ships.
  Cost: a few days. Gain: finds what A misses.
- **C. A strict-CSP build** without `blob:` workers or inline styles, for hosts that need it.
  Cost: a build variant and its tests. Gain: enterprise and government embeds.

**Recommendation:** A and B are preconditions for V4-L2; C when someone asks.

## 11. Dependencies already out of range · Medium

**The case.** The peer range for `three` is `>=0.180.0 <0.187.0`, and `three` 0.187.0 shipped on
2026-10-30: `npm install three @mk7s/holochart` today gets a peer conflict. `three` breaks APIs
monthly. Text rendering depends on troika-three-text, maintained by one person, pinned at 0.52
while 0.54 is out. A user who meets a peer warning on install often doesn't try again.

**Options.**

- **A. Widen the range whenever the `three (latest)` CI job passes**, automatically, as a
  Dependabot-style PR. Cost: a workflow. Gain: the range follows `three` by default.
- **B. Own the text path**: the CPU SDF path already exists; make it the only one, or fork troika
  into the repository. Cost: weeks. Gain: no single-maintainer dependency at the core.
- **C. A monthly upgrade routine** for `three`, troika and pdfkit, with the visual suite as the
  gate. Cost: a few hours a month.

**Recommendation:** A now (and fix the range in PR #57), C as routine, B only if troika stalls.

## 12. Documents drift from the code, in both directions · Medium

**The case.** The archived plans left 287 open checkboxes, 190 of them untriaged: done, obsolete or
open is unknown. Drift runs both ways: `backlog.md` still listed `config.debug` as unread and the
CSP guide as missing `worker-src` after both were fixed, while `CONTRIBUTING.md` says a coverage
threshold "is still planned" that `vitest.config.ts` enforces and lists 8 of 18 packages. Every
document an agent reads as truth is a source of wrong work when it drifts, and this project now
writes documents faster than it ships.

**Options.**

- **A. Fewer documents, each with an exit metric**: a track ends when its metric is met, and its
  section shrinks to one line. Cost: rewrites. Gain: less to drift.
- **B. Generate status, don't write it**: a per-release status page built from the backlogs'
  checkboxes, test results and size reports. Cost: a script. Gain: status can't lie.
- **C. Expire untouched items**: anything not touched in 60 days moves to a "someday" list. Cost:
  some good ideas wait. Gain: the backlog shows what is actually planned.

**Recommendation:** C now (it is mechanical), B with the next release, A as each track closes.

## What holds up

A fair reader would also note:

- **At large data it beats the obvious competitor clearly**: about 10× and 18× faster first draw
  than plotly.js WebGL at 1M and 10M points, with a third of the memory.
- **The safety basics are right where they exist**: text nodes for rich text, sanitized links,
  headless export locked to its own origin.
- **The engineering discipline is unusual for an alpha**: about 9,400 unit tests, 866 visual
  baselines, a written bundle-size policy with a hard ceiling, API reports checked in CI, 33 ADRs,
  and an honest "Where Holochart is behind" section in its own benchmark.
- **The architecture keeps options open**: renderer-free core, worker-safe calc, lazy chunks per
  family, a shared renderer for dashboards.

## If you only do three things

1. **Ship.** Get PR #57 green and publish an alpha that contains it (findings 1, 4).
2. **Claim the names** on npm and PyPI and widen the `three` peer range (findings 6, 11).
3. **Say only what the numbers show**: large-data interactivity for Plotly users, with
   `scattergl` working and a published corpus rate (findings 2, 7).
