import {
  newPlot,
  purge,
  registry,
  validate,
  type FigureInput,
} from '../../packages/holochart/src/index.ts';
import '../../packages/holochart/src/geo.ts';
import '../../packages/holochart/src/map.ts';
import { setWorkerUrl } from 'maplibre-gl';
import '../../packages/traces-map/node_modules/maplibre-gl/dist/maplibre-gl.css';
import mapWorker from '../../packages/traces-map/node_modules/maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';
import type { MockResult } from './report.ts';

setWorkerUrl(mapWorker);

interface ReferencePlotly {
  newPlot(el: HTMLElement, figure: FigureInput): Promise<HTMLElement>;
  purge(el: HTMLElement): void;
}

declare global {
  interface Window {
    Plotly?: ReferencePlotly;
    loadMock(
      id: string,
      compare: boolean,
    ): Promise<Pick<MockResult, 'issues' | 'traceTypes'> | undefined>;
    drawMock(
      compare: boolean,
      plotlyLook: boolean,
    ): Promise<Pick<MockResult, 'error' | 'referenceError'>>;
  }
}

const holochart = document.querySelector<HTMLElement>('#holochart')!;
const plotly = document.querySelector<HTMLElement>('#plotly')!;
const reference = document.querySelector<HTMLElement>('#reference')!;
const actual = document.querySelector<HTMLElement>('#actual')!;
let loadedFigure: FigureInput | undefined;

/**
 * The figure with Plotly's look: Holochart's own default template is a design choice, not a
 * compatibility result. A template in the figure stays.
 */
function withPlotlyLook(figure: FigureInput): FigureInput {
  const copy = structuredClone(figure);
  return copy.layout?.template === undefined
    ? { ...copy, layout: { ...copy.layout, template: 'none' } }
    : copy;
}

function size(container: HTMLElement, figure: FigureInput): void {
  // Leave explicit sizes for the engines to validate. Use the same host size on both sides.
  const width = figure.layout?.width;
  const height = figure.layout?.height;
  container.style.width = `${typeof width === 'number' && Number.isFinite(width) && width > 0 ? width : 700}px`;
  container.style.height = `${typeof height === 'number' && Number.isFinite(height) && height > 0 ? height : 450}px`;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

window.loadMock = async (id, compare) => {
  const container = compare ? plotly : holochart;
  if (compare) window.Plotly!.purge(container);
  else purge(container);
  container.textContent = '';
  const response = await fetch(`/__mock/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error(`Could not read fixture ${id}: ${response.status}`);
  const figure = (await response.json()) as FigureInput;
  loadedFigure = figure;
  if (compare) return;
  const issues = validate(figure.data, figure.layout, registry.core, { config: figure.config }).map(
    ({ code, path, message }) => {
      const index = /^data\[(\d+)\]/.exec(path)?.[1];
      const trace = index === undefined ? undefined : figure.data?.[Number(index)];
      const traceType =
        trace && 'type' in trace && typeof trace.type === 'string' ? trace.type : 'scatter';
      return index === undefined ? { code, path, message } : { code, path, message, traceType };
    },
  );
  const traceTypes = Array.isArray(figure.data)
    ? figure.data.map((trace) => (typeof trace?.type === 'string' ? trace.type : 'scatter'))
    : [];
  return { issues, traceTypes: [...new Set(traceTypes)] };
};

window.drawMock = async (compare, plotlyLook) => {
  const figure = loadedFigure;
  if (!figure) throw new Error('Load a fixture before drawing it');
  reference.hidden = !compare;
  actual.hidden = compare;
  const container = compare ? plotly : holochart;
  size(container, figure);
  try {
    if (compare) await window.Plotly!.newPlot(container, structuredClone(figure));
    else await newPlot(container, plotlyLook ? withPlotlyLook(figure) : structuredClone(figure));
    return {};
  } catch (error) {
    const message = describe(error);
    container.textContent = message;
    return compare ? { referenceError: message } : { error: message };
  }
};
