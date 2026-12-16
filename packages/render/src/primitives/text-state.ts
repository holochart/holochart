/** The text state observed by the chart and exporter even when they draw no text. */
import { reportUserError } from '../core/report.ts';

const listeners = new Set<() => void>();
let measurements = 0;

export const appDefaultFont: { face: { url: string; cssFace: FontFace | null } | null } = {
  face: null,
};

/**
 * The app's default font URL, or `undefined` when the built-in default font applies.
 *
 * @example
 * ```ts
 * const url = getDefaultFontURL() ?? 'built-in';
 * ```
 */
export function getDefaultFontURL(): string | undefined {
  return appDefaultFont.face?.url;
}

/**
 * Observe registrations and font loads so cached measurements and chart layout can be refreshed.
 *
 * @example
 * ```ts
 * const unsubscribe = subscribeFontChanges(() => measureCache.clear());
 * // When the chart goes away:
 * unsubscribe();
 * ```
 */
export function subscribeFontChanges(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function notifyFontChangeListeners(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch (error) {
      reportUserError(error);
    }
  }
}

export function recordTextMeasurement(): void {
  measurements++;
}

/**
 * How many measurements the text metrics oracles have answered, including ones from cache.
 * The runtime compares this before and after a trace stage to track its dependency on fonts.
 *
 * @example
 * ```ts
 * const before = textMeasurementCount();
 * runStage();
 * const measuresText = textMeasurementCount() !== before;
 * ```
 */
export function textMeasurementCount(): number {
  return measurements;
}
