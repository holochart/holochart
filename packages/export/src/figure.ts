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
const TILE_MAP_TRACES = new Set([
  'scattermap',
  'scattermapbox',
  'choroplethmap',
  'choroplethmapbox',
  'densitymap',
  'densitymapbox',
]);
const DATA_DESCRIPTION_TRACES = new Set([
  ...TILE_MAP_TRACES,
  'pie',
  'funnelarea',
  'indicator',
  'table',
  'treemap',
  'sunburst',
  'icicle',
  'sankey',
  'parcoords',
  'parcats',
  'chord',
  'decisiontree',
]);

function isTileMapTrace(type: unknown): boolean {
  return typeof type === 'string' && TILE_MAP_TRACES.has(type);
}

export function hasDataDescription(type: unknown): boolean {
  return typeof type === 'string' && DATA_DESCRIPTION_TRACES.has(type);
}

export interface BrowserFigure {
  readonly json: string;
  readonly optional: boolean;
  readonly tileMap: boolean;
  readonly dataDescription: boolean;
}

/** Choose the browser assets while preparing the validated input JSON. */
export function prepareBrowserFigure(input: FigureJson, untrusted: boolean): BrowserFigure {
  const figure = checkedFigure(input);
  const json = serialize(input, figure);
  const types = figure.data.map((trace) => (isPlainObject(trace) ? trace['type'] : undefined));
  return {
    json: untrusted ? guardJson(json) : json,
    optional: types.some((type) => typeof type === 'string' && OPTIONAL_TRACES.has(type)),
    tileMap: types.some(isTileMapTrace),
    dataDescription: types.length > 0 && types.every(hasDataDescription),
  };
}
