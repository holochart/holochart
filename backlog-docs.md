# Holochart docs site backlog

Open work on the docs site (`apps/docs`, https://mk7s.dev/holochart/): bringing it up to date, and
keeping it that way. Everything else is in [backlog.md](backlog.md), whose
[rules and field meanings](backlog.md#how-to-use-this-file) (P0 to P2, S to L, who) apply here too.

Written 2026-12-22 against `17f81f44`. The generators, page lint and quality report were run on
that commit. The live site was only checked for its home page and `llms.txt`.

## Where things stand

- **The live site is behind `main`.** Its home page loads, but `llms.txt` doesn't. The docs deploy is
  skipped on every push until the owner switches it on (REL-7).
- **The docs on `main` are ahead of npm.** They describe `main`, while the install command gives
  readers the last release. Pages say so while they differ, and mark the features that version lacks.
- **The structure is sound.** 200 pages: 194 complete, 5 draft, 1 stub. Page lint and every hard quality
  gate pass: no dead internal links, every attribute described, and all 469 checked snippets
  compile.
- **What goes stale is what nothing checks:** claims in prose, version numbers, external links,
  dated demos, and compatibility tables that a build regenerates but nobody has to commit.

## Order of work

1. **Deploy:** REL-7 (in backlog.md).
2. The rest by priority.

## Docs work that stays in backlog.md

Listed so it isn't added here a second time.

| Story                                                                 | What it covers                                                                   |
| --------------------------------------------------------------------- | -------------------------------------------------------------------------------- |
| [REL-7](backlog.md#rel-7--deploy-the-docs-with-pull-request-previews) | Production deploy and pull request previews                                      |
| REL-3, REL-4                                                          | Publishing; docs edit: [releasing.md](docs/release/releasing.md#update-the-docs) |
| PROOF-2, PROOF-5                                                      | New benchmark numbers; the "Not verified" table rows                             |
| API-1                                                                 | `extending/component-plugin.md`, the only stub page                              |
| FRAME-1                                                               | `guides/frameworks.md`, a draft (deferred)                                       |

---

## Epic FRESH: bring the site up to date

### FRESH-5 — Trim the redesign evidence

**P2 · S · agent, owner approves the deletion**

`docs/site/` holds 17 MB of screenshots and measurements from the October redesign. Its content
audit is out of date (166 pages and 786 gallery entries, dated 2026-10-09). Keep the notebook
evidence, which the gallery manifest and `check:site` refer to, and the unfinished items of
`wave3/launch-checklist.md`. Remove the rest and the parts of `apps/docs/README.md` about it.

**Done when** everything left in `docs/site/` is either read by a check or still to be done.

### FRESH-6 — Watch people use the site

**P2 · M · owner** · From `docs/site/wave3/launch-checklist.md`

Five first-use sessions, none held so far: find a fitting example, then draw it. File what gets in
the way as stories here. Screen reader testing is PROOF-4.

### FRESH-7 — Say when the shared viewer can't draw a map

**P2 · S · agent**

A shared link with a tile map (`scattermap`, `choroplethmap`, `densitymap`) opens an empty chart. The
viewer's content policy allows only its own files, so MapLibre and the map tiles are blocked, which
keeps private figures private. Show a message instead of the empty area. The copied web component
works, because it runs under the policy of the page it is pasted into.

### DOCS-2 — Versioned docs

**P2 · M · agent, owner picks hosting** · Was: V2-I2. When there is a second version worth keeping.
Release criterion S8 asks for it by 1.0.

---

## Routine

What keeps the site current.

| When                | What                                                                | Who   | Automated by                |
| ------------------- | ------------------------------------------------------------------- | ----- | --------------------------- |
| Every pull request  | Update the pages the change affects; run `lint:pages` and `quality` | agent | CI checks                   |
| Every deploy        | Check the live site                                                 | CI    | `docs-live.yml`, `docs.yml` |
| Every week          | External links                                                      | CI    | `docs-links.yml`            |
| Every release       | Versions, install commands, CDN links, roadmap, "since" badges      | agent | `gen:release`               |
| Every minor release | The comparison table in `why-holochart.md`, which promises this     | agent | Quality report              |
| Twice a year        | Dated demos, notebook host versions, pages past their review date   | agent | Quality report              |
