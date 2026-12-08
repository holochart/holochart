/** Private transferable copies are separate from the original input retained for fallback. */
export interface StatsEnvelope {
  readonly kind: 'prepared-stats';
  readonly source: unknown;
  readonly prepared: unknown;
}
export function statsEnvelope(value: unknown): value is StatsEnvelope {
  return (
    typeof value === 'object' &&
    value !== null &&
    (value as { kind?: unknown }).kind === 'prepared-stats'
  );
}
export function statsSource(value: unknown): unknown {
  return statsEnvelope(value) ? value.source : value;
}
