import type { ChartInput, Recipe } from './suggest.ts';

function literal(value: unknown): string {
  return JSON.stringify(value).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
}

export function javascript(input: ChartInput, recipe: Recipe): string {
  return [
    "import { createChart } from '@mk7s/holochart';",
    ...(recipe.kind === 'scatterGeo' ? ["import '@mk7s/holochart/geo';"] : []),
    "import hx from '@mk7s/holochart-express';",
    '',
    `const rows = ${literal(input.rows)};`,
    `const figure = hx.${recipe.kind}(rows, ${literal(input.options)});`,
    ...(recipe.density
      ? [
          'for (const trace of figure.data) {',
          "  trace.marker = { ...Object(trace.marker), aggregate: 'density', colorscale: 'Viridis' };",
          '}',
        ]
      : []),
    '',
    "const target = document.getElementById('chart');",
    "if (!target) throw new Error('Add an element with id=chart.');",
    'createChart(target, figure);',
  ].join('\n');
}

const PY_NAMES = { scatter3d: 'scatter_3d', scatterGeo: 'scatter_geo' } as const;

export function python(input: ChartInput, recipe: Recipe): string {
  const kind =
    recipe.kind === 'scatter3d' || recipe.kind === 'scatterGeo'
      ? PY_NAMES[recipe.kind]
      : recipe.kind;
  const options = Object.fromEntries(
    Object.entries(input.options).map(([key, value]) => [
      key === 'facetCol' ? 'facet_col' : key,
      value,
    ]),
  );
  return [
    'import json',
    'import plotly.express as px',
    ...(recipe.density
      ? ['from IPython.display import display', 'from holochart import HolochartWidget']
      : ['from holochart import register_renderer', '', 'register_renderer()']),
    '',
    `columns = json.loads(${literal(JSON.stringify(input.rows))})`,
    `options = json.loads(${literal(JSON.stringify(options))})`,
    `fig = px.${kind}(columns, **options)`,
    ...(recipe.density
      ? [
          '',
          '# GPU density is a Holochart extension. Add it after Plotly validates the figure.',
          'figure = fig.to_dict()',
          'for trace in figure["data"]:',
          '    trace.setdefault("marker", {}).update(aggregate="density", colorscale="Viridis")',
          'display(HolochartWidget(figure))',
        ]
      : ['fig.show(renderer="holochart")']),
  ].join('\n');
}

export function embedCode(url: string): string {
  return `<iframe src="${url.replaceAll('&', '&amp;').replaceAll('"', '&quot;')}" title="Holochart chart" width="800" height="500" loading="lazy" referrerpolicy="no-referrer" style="border:0;width:100%"></iframe>`;
}

/** Export the already-computed aggregate, never the preview rows or the original file. */
export function aggregateJavaScript(figure: unknown): string {
  return [
    "import { createChart, figureFromJSON } from '@mk7s/holochart';",
    '',
    `const figure = ${literal(figure)};`,
    "const target = document.getElementById('chart');",
    "if (!target) throw new Error('Add an element with id=chart.');",
    'createChart(target, figureFromJSON(figure));',
  ].join('\n');
}

export function aggregatePython(figure: unknown): string {
  return [
    'import json',
    'from IPython.display import display',
    'from holochart import HolochartWidget',
    '',
    `figure = json.loads(${literal(JSON.stringify(figure))})`,
    'display(HolochartWidget(figure))',
  ].join('\n');
}
