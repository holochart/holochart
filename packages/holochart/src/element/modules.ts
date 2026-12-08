import { record } from './controller.ts';

const threeD = new Set([
  'scatter3d',
  'surface',
  'mesh3d',
  'bar3d',
  'cone',
  'streamtube',
  'isosurface',
  'volume',
]);
const geo = new Set(['scattergeo', 'choropleth']);
const maps = new Set([
  'scattermap',
  'scattermapbox',
  'choroplethmap',
  'choroplethmapbox',
  'densitymap',
  'densitymapbox',
]);

export function neededModules(figure: Record<string, unknown>) {
  const types = new Set<string>();
  let tilted = false;
  let globe = false;
  const scanLayout = (value: unknown) => {
    for (let layout = value; record(layout);) {
      const view = layout['view3d'];
      if (view === true || (record(view) && view['enabled'] !== false)) tilted = true;
      for (const [name, subplot] of Object.entries(layout)) {
        if (
          /^geo\d*$/.test(name) &&
          record(subplot) &&
          record(subplot['projection']) &&
          subplot['projection']['type'] === 'globe3d'
        )
          globe = true;
      }
      const template = layout['template'];
      layout = record(template) ? template['layout'] : undefined;
    }
  };
  const scan = (data: unknown, layout: unknown) => {
    if (Array.isArray(data)) {
      for (const trace of data) {
        if (record(trace) && typeof trace['type'] === 'string') types.add(trace['type']);
      }
    }
    scanLayout(layout);
  };
  scan(figure['data'], figure['layout']);
  if (Array.isArray(figure['frames'])) {
    for (const frame of figure['frames']) if (record(frame)) scan(frame['data'], frame['layout']);
  }
  return {
    types,
    threeD: tilted || globe || [...types].some((kind) => threeD.has(kind)),
    geo: globe || [...types].some((kind) => geo.has(kind)),
    maps: [...types].some((kind) => maps.has(kind)),
    graph: ['graph', 'graph3d', 'chord'].some((kind) => types.has(kind)),
    decisiontree: types.has('decisiontree'),
    distributions: ['ridgeline', 'horizon', 'beeswarm'].some((kind) => types.has(kind)),
  };
}

type ChartAPI = Pick<typeof import('../index.ts'), 'createChart' | 'figureFromJSON' | 'registry'>;

export function mountFigure(
  api: ChartAPI,
  figure: Record<string, unknown>,
  types: ReadonlySet<string>,
) {
  for (const type of types)
    if (!api.registry.getTrace(type))
      throw new Error(`holo-chart: trace type "${type}" is not available in this build`);
  const input = api.figureFromJSON(figure) as Parameters<ChartAPI['createChart']>[1];
  return (host: HTMLElement) => api.createChart(host, input);
}
