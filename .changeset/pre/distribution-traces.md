---
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart': minor
---

Three opt-in distribution traces, registered by importing `@mk7s/holochart/distributions` (they
are not in the default statistical set, so they cost nothing unless used):

- `ridgeline`: one kernel density per row, overlapping like a mountain range. `overlap`,
  `normalize` (`'all'` or `'row'`), `bandwidth`, `spanmode`, and `colorscale` with `colorby`
  (`'row'` or `'median'`). Rows above 4,000 samples are estimated from a binned pass.
- `horizon`: a `z` matrix of series folded into `bands` around `origin`, in `'mirror'` or
  `'offset'` mode. Each (sign, band) pair is one fill, so draw calls stay fixed as rows grow.
- `beeswarm`: markers pushed off the row's center so they do not overlap, with `side`, `gap` and
  the usual `marker` styling. Placement runs on the CPU: exact for rows of up to 5,000 markers,
  hexagonal slots above that (about 0.7 s for a million), cached until the x scale or row height
  changes.
