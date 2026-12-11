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
    loadMock(id: string): Promise<MockResult['issues']>;
    drawMock(compare: boolean): Promise<Pick<MockResult, 'error' | 'referenceError'>>;
  }
}

const holochart = document.querySelector<HTMLElement>('#holochart')!;
const plotly = document.querySelector<HTMLElement>('#plotly')!;
const reference = document.querySelector<HTMLElement>('#reference')!;
let loadedFigure: FigureInput | undefined;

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

window.loadMock = async (id) => {
  purge(holochart);
  holochart.textContent = '';
  window.Plotly?.purge(plotly);
  plotly.textContent = '';
  const response = await fetch(`/__mock/${encodeURIComponent(id)}`);
  if (!response.ok) throw new Error(`Could not read fixture ${id}: ${response.status}`);
  const figure = (await response.json()) as FigureInput;
  loadedFigure = figure;
  return validate(figure.data, figure.layout, registry.core, { config: figure.config }).map(
    ({ code, path, message }) => {
      const index = /^data\[(\d+)\]/.exec(path)?.[1];
      const trace = index === undefined ? undefined : figure.data?.[Number(index)];
      const traceType =
        trace && 'type' in trace && typeof trace.type === 'string' ? trace.type : 'scatter';
      return index === undefined ? { code, path, message } : { code, path, message, traceType };
    },
  );
};

window.drawMock = async (compare) => {
  const figure = loadedFigure;
  if (!figure) throw new Error('Load a fixture before drawing it');
  loadedFigure = undefined;
  reference.hidden = !compare;
  const result: Pick<MockResult, 'error' | 'referenceError'> = {};
  const renderHolochart = async () => {
    size(holochart, figure);
    try {
      await newPlot(holochart, structuredClone(figure));
    } catch (error) {
      result.error = describe(error);
      holochart.textContent = result.error;
    }
  };
  const renderReference = async () => {
    size(plotly, figure);
    try {
      await window.Plotly!.newPlot(plotly, structuredClone(figure));
    } catch (error) {
      result.referenceError = describe(error);
      plotly.textContent = result.referenceError;
    }
  };
  await Promise.all(compare ? [renderHolochart(), renderReference()] : [renderHolochart()]);
  return result;
};
