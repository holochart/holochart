---
'@mk7s/holochart-runtime': minor
'@mk7s/holochart-components': minor
'@mk7s/holochart': minor
---

Listen for chart mounting, automatic resizing, figure replacement, combined trace and layout updates, and image export through their Plotly event aliases. Editable shapes emit `clickshape`, and pointer clicks on shapes and annotations carry the underlying DOM event. Add the hover toggles or reset all views from the modebar, and reset Sankey node positions and groups.

The script-tag build loads Sankey drawing on first use. When self-hosting, serve `holochart-sankey.iife.min.js` beside the main script.
