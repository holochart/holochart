---
'@mk7s/holochart-core': minor
'@mk7s/holochart-runtime': minor
'@mk7s/holochart': minor
'@mk7s/holochart-express': patch
'@mk7s/holochart-export': patch
---

A dataset can name a file instead of holding columns: `datasets: { sales: { url: '/sales.csv' } }`.
The chart loads it before it draws, from CSV, TSV, JSON, Arrow or Parquet, and the readers are
downloaded only when a figure needs them. The figure keeps the URL when it is saved. For a figure
with `config.untrusted`, files load only from the origins in `config.allowedOrigins`.
