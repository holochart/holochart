---
'@mk7s/holochart-core': patch
'@mk7s/holochart-runtime': patch
'@mk7s/holochart-render': patch
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-express': patch
---

Text parsers no longer take quadratic time on crafted strings. Hover and bar text templates,
`<extra>` tags, rich-text tags, link removal under `config.untrusted`, number cleaning and
separators, subplot keys, dash and shadow lengths, `rgb()` shadow colors and pandas offsets
each run in linear time, so a hostile figure string can no longer stall the page. Results are
unchanged, except that a stray `<` inside a tick label's tag is now kept as text, as rich text
already drew it.
