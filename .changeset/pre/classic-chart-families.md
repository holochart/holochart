---
'@mk7s/holochart': minor
'@mk7s/holochart-export': patch
'@mk7s/holochart-mcp': patch
---

BREAKING: `holochart.iife.min.js` now carries the basic traces only (scatter, bar, pie, table and
the other `traces-basic` types) and is about a quarter smaller. It loads the statistics,
scientific, hierarchy and financial traces from `holochart-stats`, `-sci`, `-hier` and
`-finance.iife.min.js` next to it the first time a figure uses one, and Express from
`holochart-express.iife.min.js`. If you host the script yourself, copy those files with it.
`Holochart.histogram`, `Holochart.express` and the other family members are set once their
script has loaded: call `await Holochart.preload(['histogram', 'express'])` before using them
directly, which also starts the download early. For one self-contained file (offline pages,
strict CSPs that block extra scripts), use `holochart-all.iife.min.js`, which has every trace,
the fonts, the geo data and the workers inside. The headless exporter, the MCP App and the
notebook widget include the family scripts themselves. The ESM build is unchanged.
