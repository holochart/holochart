---
'@mk7s/holochart': minor
'@mk7s/holochart-core': minor
'@mk7s/holochart-traces-basic': patch
'@mk7s/holochart-runtime': patch
---

Use Apache Arrow tables as figure `datasets`, including query results from DuckDB-Wasm. `@column` references share compatible single-chunk numeric buffers without adding an Arrow runtime dependency. Untouched `Float64Array` coordinates also skip a copy in scatter calc. JSON export writes portable columns and keeps the references.

Scatter density traces over 16,777,216 points page their positions through a bounded set of GPU buffers. `'auto'` keeps those traces in density mode to preserve that memory bound.
