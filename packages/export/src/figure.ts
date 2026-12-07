import {
  encodeFigure,
  isPlainObject,
  type EncodedFigure,
  type FigureInput,
} from '@mk7s/holochart-core';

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
