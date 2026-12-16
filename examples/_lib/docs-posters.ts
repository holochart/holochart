/** Live docs examples that get a preview without entering the gallery or visual baseline suite. */
export const docsPosterIds: ReadonlySet<string> = new Set([
  'demos/bar-race-3d/app',
  'demos/dashboard-200',
  'demos/market-wall/app',
  'demos/taxi-trips/app',
  'line/stream-writer',
  'locales/japanese',
  'locales/rtl-labels',
  'scatter/parquet-duckdb',
]);

export function docsPosterPath(id: string): string | undefined {
  return docsPosterIds.has(id) ? `gallery/posters/${id}.webp` : undefined;
}
