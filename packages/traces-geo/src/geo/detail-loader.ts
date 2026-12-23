/**
 * Loads `detail.ts`, what only maps at `resolution: 50` need, with their basemap, so other maps
 * don't carry its code. Without it (the load failed) they draw the same, only slower.
 */
type Detail = typeof import('./detail.ts');

/** The module once it has loaded. */
export let detail: Detail | undefined;

/** Loads {@link detail}. Never rejects. */
export function loadDetail(): Promise<void> {
  return import('./detail.ts').then(
    (m) => void (detail = m),
    () => undefined,
  );
}
