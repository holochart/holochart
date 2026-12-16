import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import type { FigureInput } from '@mk7s/holochart-core';
import ts from 'typescript';
import { aggregateScan } from '../.vitepress/theme/open-data/aggregate.ts';
import { aggregateFigure, planAggregate } from '../.vitepress/theme/open-data/aggregate-figure.ts';
import { figureFor } from '../.vitepress/theme/open-data/chart.ts';
import {
  aggregateJavaScript,
  aggregatePython,
  javascript,
  python,
} from '../.vitepress/theme/open-data/outputs.ts';
import {
  chartInput,
  suggest,
  type ChartKind,
  type Recipe,
} from '../.vitepress/theme/open-data/suggest.ts';
import { readText, scanText } from '../.vitepress/theme/open-data/text.ts';

const docsRoot = resolve(import.meta.dirname, '..');
const repoRoot = resolve(docsRoot, '../..');
const csv = new Blob([
  'date,region,site,reading,budget,capacity,centroid_lat,centroid_lon\n',
  '2026-02-01,North,River,12.5,18,200,45.47,-73.59\n',
  '2026-01-01,South,Lake,15.5,25,400,45.54,-73.56\n',
  '2026-03-01,North,Hill,19,31,600,45.49,-73.64\n',
]);

const traceFields = {
  line: ['mode', 'x', 'y'],
  scatter: ['x', 'y'],
  bar: ['x', 'y'],
  box: ['x', 'y'],
  histogram: ['x'],
  scatterGeo: ['lat', 'lon'],
  scatter3d: ['x', 'y', 'z'],
  treemap: ['ids', 'parents', 'values'],
} satisfies Record<ChartKind, string[]>;

interface Snippet {
  name: string;
  javascript: string;
  python: string;
  trace: Record<string, unknown>;
  density?: true;
}

function expectedTrace(figure: FigureInput, fields: readonly string[]): Record<string, unknown> {
  const trace = figure.data?.[0] as Record<string, unknown> | undefined;
  if (!trace) throw new Error('Expected a generated trace');
  return Object.fromEntries(
    ['type', ...fields].map((field) => {
      if (!Object.hasOwn(trace, field)) throw new Error(`Expected ${field} on ${trace['type']}`);
      return [field, trace[field]];
    }),
  );
}

async function snippets(): Promise<Snippet[]> {
  const data = await readText(csv, 'csv', () => {});
  const recipes = suggest(data.columns, data.rowCount);
  function sample(name: string, recipe: Recipe): Snippet {
    const input = chartInput(data, data.columns, recipe);
    return {
      name,
      javascript: javascript(input, recipe),
      python: python(input, recipe),
      trace: expectedTrace(figureFor(input, recipe), traceFields[recipe.kind]),
      ...(recipe.density ? { density: true } : {}),
    };
  }

  const cases = Object.keys(traceFields).map((kind) => {
    const recipe = recipes.find((entry) => entry.kind === kind);
    if (!recipe) throw new Error(`Fixture does not exercise ${kind}`);
    return sample(kind, recipe);
  });
  const scatter = recipes.find(({ kind }) => kind === 'scatter')!;
  cases.push(sample('density', { ...scatter, density: true }));
  cases.push(sample('facet', { ...scatter, axes: { ...scatter.axes, facetCol: 'c1' } }));

  const bar = recipes.find(({ kind }) => kind === 'bar')!;
  const plan = planAggregate(data, bar, {});
  if (!plan) throw new Error('Expected a whole-file category total');
  const result = await aggregateScan((visit) => scanText(csv, 'csv', () => {}, visit), plan);
  const figure = aggregateFigure(result, ['region', 'reading'], 'total');
  cases.push({
    name: 'whole-file totals',
    javascript: aggregateJavaScript(figure),
    python: aggregatePython(figure),
    trace: expectedTrace(figure, ['x', 'y']),
  });
  return cases;
}

async function checkJavaScript(cases: readonly Snippet[]) {
  const dir = await mkdtemp(join(docsRoot, 'node_modules', '.open-data-snippets-'));
  try {
    const files = await Promise.all(
      cases.map(async (snippet) => {
        const file = join(dir, `${snippet.name}.js`);
        await writeFile(file, snippet.javascript);
        return file;
      }),
    );
    const program = ts.createProgram(files, {
      ...ts.getParsedCommandLineOfConfigFile(
        join(repoRoot, 'tsconfig.base.json'),
        {},
        {
          ...ts.sys,
          onUnRecoverableConfigFileDiagnostic: (diagnostic) => {
            throw new Error(ts.flattenDiagnosticMessageText(diagnostic.messageText, '\n'));
          },
        },
      )?.options,
      customConditions: [],
      allowJs: true,
      checkJs: true,
      noEmit: true,
      noUncheckedSideEffectImports: true,
    });
    const diagnostics = ts.getPreEmitDiagnostics(program);
    if (diagnostics.length) {
      throw new Error(
        ts.formatDiagnosticsWithColorAndContext(diagnostics, {
          getCanonicalFileName: (file) => file,
          getCurrentDirectory: () => dir,
          getNewLine: () => '\n',
        }),
      );
    }
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

const output = process.argv[2];
if (!output) throw new Error('Pass the path for the generated notebook test cases.');
const cases = await snippets();
await checkJavaScript(cases);
console.log(
  `Typechecked ${cases.length} generated JavaScript snippets against built declarations.`,
);
await writeFile(output, JSON.stringify(cases.map(({ javascript: _, ...snippet }) => snippet)));
