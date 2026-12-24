---
'@mk7s/holochart-export': patch
'@mk7s/holochart-mcp': patch
---

Fix the MCP server and CLI: `convert_plotly_figure` and `validate_figure` return typed arrays as JSON that the other tools can read, `share_chart` and `holochart share` accept an Express spec, a request for `//` no longer ends `holochart-mcp --http`, and the server reports its package version.
