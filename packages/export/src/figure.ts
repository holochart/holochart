import {
  encodeFigure,
  isPlainObject,
  type EncodedFigure,
  type FigureInput,
} from '@mk7s/holochart-core';
import { guardUntrusted } from '@mk7s/holochart-core/untrusted';

/** JSON text, a decoded figure, or the object returned by the figure serializer. */
export type FigureJson = string | FigureInput | EncodedFigure;

/** Use the shared serializer for Node objects so typed arrays survive the browser boundary. */
export function figureJson(input: FigureJson): string {
  const value: unknown = typeof input === 'string' ? JSON.parse(input) : input;
  if (!isPlainObject(value) || !Array.isArray(value['data'])) {
    throw new TypeError('Expected a figure object with a data array (use [] for an empty chart)');
  }
  if (typeof input === 'string') return input;
  return JSON.stringify(
    encodeFigure(value, {
      onWarning: (entry) => {
        throw new TypeError(`Cannot serialize figure at ${entry.path}: ${entry.message}`);
      },
    }),
  );
}

/**
 * The figure's JSON with `config.untrusted` on (backlogv3 V3-AG12), guarded in Node first, so the
 * limits and the allowlist hold whichever browser bundle draws it. Throws a `ValidationError`
 * (code `limit-exceeded`) past a limit.
 */
export function untrustedJson(input: FigureJson): string {
  const value = JSON.parse(figureJson(input)) as Record<string, unknown>;
  const { figure } = guardUntrusted(value);
  const config = isPlainObject(figure['config']) ? figure['config'] : {};
  return JSON.stringify({ ...figure, config: { ...config, untrusted: true } });
}
