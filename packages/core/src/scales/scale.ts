/** Public scale factory resolves the registry before constructing mappings. */
import { scales } from './registry.ts';
import { buildScale } from './factory.ts';
import type { Scale, ScaleOptions } from './types.ts';
export { cleanNumber, dateToMs, isBuiltinScale, isTwoLevel } from './factory.ts';
/** Create a native or registered scale. @internal */
export function createScale(options: ScaleOptions): Scale {
  const definition = options.definition ?? scales.get(options.type);
  if (!scales.has(options.type) && !definition)
    throw new TypeError(`Unknown scale type: ${options.type}`);
  if (definition && definition.type !== options.type)
    throw new TypeError('Scale definition type mismatch');
  return buildScale(options, definition);
}
