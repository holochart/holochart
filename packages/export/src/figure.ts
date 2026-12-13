import {
  encodeFigure,
  isPlainObject,
  type EncodedFigure,
  type FigureInput,
} from '@mk7s/holochart-core';
import { guardUntrusted } from '@mk7s/holochart-core/untrusted';

/** JSON text, a decoded figure, or the object returned by the figure serializer. */
export type FigureJson = string | FigureInput | EncodedFigure;

type FigureWithData = Record<string, unknown> & { data: unknown[] };

function checkedFigure(input: FigureJson): FigureWithData {
  const value: unknown = typeof input === 'string' ? JSON.parse(input) : input;
  if (!isPlainObject(value) || !Array.isArray(value['data'])) {
    throw new TypeError('Expected a figure object with a data array (use [] for an empty chart)');
  }
  return value as FigureWithData;
}

function serialize(input: FigureJson, value: FigureWithData): string {
  if (typeof input === 'string') return input;
  return JSON.stringify(
    encodeFigure(value, {
      onWarning: (entry) => {
        throw new TypeError(`Cannot serialize figure at ${entry.path}: ${entry.message}`);
      },
    }),
  );
}

/** Use the shared serializer for Node objects so typed arrays survive the browser boundary. */
export function figureJson(input: FigureJson): string {
  return serialize(input, checkedFigure(input));
}

/** Apply the same limits and allowlist in Node whichever browser bundle draws the figure. */
function guardJson(json: string): string {
  const value = JSON.parse(json) as Record<string, unknown>;
  const { figure } = guardUntrusted(value);
  const config = isPlainObject(figure['config']) ? figure['config'] : {};
  return JSON.stringify({ ...figure, config: { ...config, untrusted: true } });
}

const OPTIONAL_TRACES = new Set([
  'graph',
  'graph3d',
  'chord',
  'decisiontree',
  'ridgeline',
  'horizon',
  'beeswarm',
]);

export interface BrowserFigure {
  readonly json: string;
  readonly optional: boolean;
}

/** Choose the browser assets while preparing the validated input JSON. */
export function prepareBrowserFigure(input: FigureJson, untrusted: boolean): BrowserFigure {
  const figure = checkedFigure(input);
  const json = serialize(input, figure);
  const optional = figure.data.some((trace) => {
    const type = isPlainObject(trace) ? trace['type'] : undefined;
    return typeof type === 'string' && OPTIONAL_TRACES.has(type);
  });
  return { json: untrusted ? guardJson(json) : json, optional };
}
