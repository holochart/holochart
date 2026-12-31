---
'@mk7s/holochart-traces-stats': minor
'@mk7s/holochart-traces-sci': minor
---

BREAKING: constraint contours (`contours.type: 'constraint'`) shade where the constraint does not
hold, as Plotly does, so the feasible region of several constraints stays clear. They used to shade
where it holds. To keep a chart's look, use the opposite operation: `'>='` for `'<'`, `']['` for
`'[]'`.
