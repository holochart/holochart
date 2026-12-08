/** App-level gzip archive. The unpacked engine is above the Pages per-asset ceiling. */
// Avoid a .gz suffix: some static servers treat it as transparent HTTP compression.
export const PARQUET_ENGINE = 'open-data-assets/duckdb-mvp.wasm-gzip';
