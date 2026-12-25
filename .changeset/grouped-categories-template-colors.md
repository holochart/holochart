---
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-finance': patch
'@mk7s/holochart-traces-stats': patch
---

- `box` and `violin` read samples on a multicategory axis (`x: [groups, items]`), and `waterfall`
  and `funnel` draw every bar of a multicategory position. Marks were missing before.
- `violin` takes numbers in `span` on a category axis as category indices.
- A `colorscale` from the template applies to `marker`, `line` and trace colors instead of the
  automatic colorscale.
- `parcats` repeats a `line.color` array that is shorter than the dimensions, instead of dropping the
  remaining samples.
