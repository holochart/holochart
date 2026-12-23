---
'@mk7s/holochart-core': patch
'@mk7s/holochart-runtime': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart-components': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-traces-stats': patch
'@mk7s/holochart-mcp': patch
---

Close several ways past `config.untrusted`:

- No link in an untrusted chart opens, including one put together from parts after the guard ran
  (`<a` in a `hovertemplate` and `href=…>` in the data it shows). Pointer events carry a new
  optional `openLinks`, `false` in an untrusted chart. Link removal can no longer be undone by
  splitting a tag around another (`<<a>a href=…>`), and decision-tree card links are removed.
- A template's `imagedefaults.source` and a style rule's `marker.image` are checked against
  `config.allowedOrigins`, and style rules with a `regex` condition are removed.
- Hover labels use only colors that parse as colors: a per-point `url(…)` no longer reaches their
  CSS, in any chart.
- Stripping tags from legend titles, accessible text and parcats labels, and naming sliders and
  table cells, no longer take time that grows with the square of the text's length.
- The MCP App draws a model's figure with no allowed origins of the model's own.
