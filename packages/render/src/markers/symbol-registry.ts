import {
  customMarkersReady,
  customSymbolNames,
  defineCustomSymbol,
  isCustomSymbol,
  type CustomSymbolDefinition,
} from './custom.ts';
import { isBuiltinSymbolName } from './symbols.ts';

/**
 * Custom marker symbols (plan E8.11), exposed by the full bundle as `Holochart.symbols`.
 *
 * `register('pin', { path: 'M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z' })` makes
 * `'pin'`, `'pin-open'`, `'pin-dot'` and `'pin-open-dot'` valid `marker.symbol` values everywhere
 * markers are drawn (scatter, splom, box points, legends). Register before plotting: a figure
 * validated before the name existed has already fallen back to `circle`. Registering a name again
 * replaces its shape in every chart. The path is turned into a signed distance field
 * asynchronously (by lazily loaded code); charts wait for it before `ready` resolves.
 *
 * @example
 * ```ts
 * import { symbols } from '@mk7s/holochart';
 *
 * symbols.register('pin', { path: 'M12 2C8 2 5 5 5 9c0 5 7 13 7 13s7-8 7-13c0-4-3-7-7-7z' });
 * const trace = { type: 'scatter', y: [1, 2], marker: { symbol: 'pin-open', size: 18 } };
 * ```
 * @public
 */
export const symbols = {
  /**
   * Register (or replace) a custom symbol. Names are case-insensitive; built-in names, numbers,
   * names ending in a variant suffix (`-open`, `-dot`) and `text:` names are rejected (`TypeError`).
   */
  register(name: string, definition: CustomSymbolDefinition): void {
    const key = String(name).trim().toLowerCase();
    if (
      /^text:|-(?:open|dot)$/.test(key) ||
      isBuiltinSymbolName(key) ||
      Number.isFinite(Number(key)) ||
      !/\S/.test(String(definition?.path ?? ''))
    ) {
      throw new TypeError(`symbols.register: invalid or reserved symbol '${key}', or no path`);
    }
    defineCustomSymbol(key, definition);
  },
  /** Whether `symbol` is a registered custom symbol (with an optional variant suffix) or a `text:` glyph. */
  has: isCustomSymbol,
  /** Names of the registered custom symbols (lower case, in registration order). */
  names: customSymbolNames,
  /** Resolves once every registered symbol and requested marker image is ready to draw. */
  ready: customMarkersReady,
};
