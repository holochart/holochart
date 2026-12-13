/**
 * The checks an agent, a CI job or a server runs on a figure without writing browser code
 * (backlogv3 V3-AG3): validate, repair, convert a Plotly figure. Everything here runs in Node
 * with no browser. The export entry uses headless Chromium for rendering and for descriptions
 * that need a rendered chart.
 *
 * Figures are untrusted by default (V3-AG12): limits apply, and links, outside URLs and custom
 * modebar markup are reported and removed. Pass `{ untrusted: false }` for a figure you wrote.
 */
import {
  isPlainObject,
  ValidationError,
  type Issue,
  type PatchOp,
  type Registry,
} from '@mk7s/holochart-core';
import { repairFigure as repair, validate } from '@mk7s/holochart-core/diagnostics';
import { guardUntrusted } from '@mk7s/holochart-core/untrusted';
import { figureJson, type FigureJson } from './figure.ts';

type Holochart = typeof import('@mk7s/holochart');

let loading: Promise<{ h: Holochart; registry: Registry }> | undefined;

/**
 * The full bundle's registry with its optional geographic, tile map, graph, decision tree and
 * distribution traces registered too. Loaded once.
 */
export function loadRegistry(): Promise<{ h: Holochart; registry: Registry }> {
  return (loading ??= (async () => {
    const h = await import('@mk7s/holochart');
    // Each add-on registers itself on import; one that fails to load leaves its types unknown.
    await Promise.allSettled([
      import('@mk7s/holochart/geo'),
      import('@mk7s/holochart/map'),
      import('@mk7s/holochart/graph'),
      import('@mk7s/holochart/decisiontree'),
      import('@mk7s/holochart/distributions'),
    ]);
    // Interaction layout attributes (`hovermode`, `clickmode`, …): a chart registers them when it
    // is created; validation in Node needs them too.
    if (!h.registry.getComponent('fx')) h.registry.register(h.fxComponent);
    return { h, registry: h.registry.core };
  })());
}

/** A figure as plain JSON-shaped data: `{ data, layout, config, datasets, frames }`. */
export type FigureObject = Record<string, unknown> & { data: unknown[] };

/**
 * The figure an input stands for: an Express spec (`{ "express": "bar", "dataset": …, "x": … }`,
 * V3-AG6) becomes the figure it describes; anything else is returned as given.
 */
export async function expandFigure(input: FigureJson): Promise<FigureJson> {
  let value: unknown = input;
  if (typeof input === 'string') {
    // Only a spec is parsed here; other text goes on to `figureJson` as it is.
    if (!/"express"\s*:/.test(input)) return input;
    value = JSON.parse(input);
  }
  if (
    typeof value !== 'object' ||
    value === null ||
    typeof (value as { express?: unknown }).express !== 'string'
  ) {
    return input;
  }
  const { h } = await loadRegistry();
  return h.express.fromSpec(value as Parameters<typeof h.express.fromSpec>[0]) as FigureJson;
}

/** Parse and decode a figure: JSON text, an object, the serializer's output, or an Express spec. */
export async function decodeFigure(input: FigureJson): Promise<FigureObject> {
  const { h } = await loadRegistry();
  return h.figureFromJSON(figureJson(await expandFigure(input))) as unknown as FigureObject;
}

/** Options shared by the checks. */
export interface CheckOptions {
  /** Treat the figure as untrusted (`config.untrusted`). Default `true`. */
  untrusted?: boolean;
}

/** What {@link validateFigure} returns. */
export interface ValidationReport {
  /** No issue of severity `error`. */
  valid: boolean;
  errors: number;
  warnings: number;
  /** Every issue, with its `fix` and docs `url` where there is one. */
  issues: Issue[];
}

export interface ValidateFigureOptions extends CheckOptions {
  /** Also report valid figures that are probably wrong (code `suspicious`). Default `true`. */
  suspicious?: boolean;
}

function report(issues: Issue[]): ValidationReport {
  const errors = issues.filter((i) => i.severity === 'error').length;
  return { valid: errors === 0, errors, warnings: issues.length - errors, issues };
}

/** Guard an untrusted figure; a limit becomes the only issue instead of a throw. */
function guarded(
  figure: FigureObject,
  untrusted: boolean,
): { figure: FigureObject; issues: Issue[] } | { limit: Issue } {
  if (!untrusted) return { figure, issues: [] };
  try {
    return guardUntrusted(figure);
  } catch (error) {
    if (error instanceof ValidationError) return { limit: error.issue };
    throw error;
  }
}

/**
 * Validate a figure against every registered trace type, geo and graph included.
 *
 * @example
 * ```ts
 * const { valid, issues } = await validateFigure('{"data":[{"type":"scater","y":[1,2]}]}');
 * // valid === false; issues[0].fix.patch: [{ op: 'replace', path: '/data/0/type', value: 'scatter' }]
 * ```
 */
export async function validateFigure(
  input: FigureJson,
  options: ValidateFigureOptions = {},
): Promise<ValidationReport> {
  const { registry } = await loadRegistry();
  const g = guarded(await decodeFigure(input), options.untrusted !== false);
  if ('limit' in g) return report([g.limit]);
  const { figure } = g;
  const issues = validate(figure.data, figure['layout'] ?? {}, registry, {
    config: figure['config'],
    datasets: figure['datasets'] as never,
    suspicious: options.suspicious !== false,
  });
  return report([...g.issues, ...issues]);
}

/** What {@link repairFigure} returns. */
export interface RepairReport {
  figure: FigureObject;
  /** Every change, as one JSON Patch on the decoded input. */
  patch: PatchOp[];
  fixed: Issue[];
  remaining: Issue[];
}

/**
 * Apply the fixes validation issues carry (only the safe ones unless `fixes: 'all'`). The result
 * is the decoded figure: typed arrays stay typed arrays. With `untrusted` (the default) blocked
 * content is removed first.
 */
export async function repairFigure(
  input: FigureJson,
  options: CheckOptions & { fixes?: 'safe' | 'all' } = {},
): Promise<RepairReport> {
  const { registry } = await loadRegistry();
  const g = guarded(await decodeFigure(input), options.untrusted !== false);
  if ('limit' in g) throw new ValidationError(g.limit);
  const out = repair(g.figure, registry, { fixes: options.fixes ?? 'safe' });
  return {
    figure: out.figure,
    patch: out.patch,
    fixed: [...g.issues, ...out.fixed],
    remaining: out.remaining,
  };
}

/** What a Plotly figure lost on the way in, from {@link convertPlotlyFigure}. */
export interface ConversionReport {
  /** Traces whose type was renamed to the Holochart module that draws it. */
  renamed: { path: string; from: string; to: string }[];
  /** Traces Holochart does not draw: hidden, with the reason. */
  hiddenTraces: { path: string; type: string; message: string }[];
  /** Older Plotly forms written the current way (`title: 'T'` → `{ text: 'T' }`): no loss. */
  rewritten: { path: string; description: string }[];
  /** Attributes Holochart does not know, removed. */
  droppedAttributes: { path: string; message: string }[];
  /** Values Holochart rejects or adjusts: the default (or the adjusted value) is used. */
  changedValues: { path: string; message: string }[];
  /** True when nothing was lost: every trace draws and every attribute is understood. */
  lossless: boolean;
}

/**
 * A Plotly figure in, a Holochart figure and a loss report out (V2-E2's loss-aware import).
 * Renames the trace types Holochart draws under another name, removes unknown attributes and
 * invalid values (the chart would ignore them anyway), and reports every change and every trace
 * that will not draw.
 */
export async function convertPlotlyFigure(
  input: FigureJson,
  options: CheckOptions = {},
): Promise<{ figure: FigureObject; report: ConversionReport }> {
  const { registry } = await loadRegistry();
  const decoded = await decodeFigure(input);
  const renamed: ConversionReport['renamed'] = [];
  const data = decoded.data.map((trace, i) => {
    if (!isPlainObject(trace) || typeof trace['type'] !== 'string') return trace;
    const to = registry.getModule(trace['type'])?.type;
    if (to === undefined || to === trace['type']) return trace;
    renamed.push({ path: `data[${i}].type`, from: trace['type'], to });
    return { ...trace, type: to };
  });
  const out = await repairFigure({ ...decoded, data } as unknown as FigureJson, {
    ...options,
    fixes: 'safe',
  });
  const issues = [...out.fixed, ...out.remaining];
  const hiddenTraces = issues
    .filter((i) => i.code === 'unknown-trace-type')
    .map((i) => ({ path: i.path, type: String(i.value), message: i.message }));
  const removes = (i: Issue): boolean => i.fix?.patch.every((op) => op.op === 'remove') === true;
  const rewritten = out.fixed
    .filter((i) => i.code === 'invalid-container' && !removes(i))
    .map((i) => ({ path: i.path, description: i.fix!.description }));
  const droppedAttributes = out.fixed
    .filter((i) => (i.code === 'unknown-attribute' || i.code === 'invalid-container') && removes(i))
    .map((i) => ({ path: i.path, message: i.message }));
  const changedValues = issues
    .filter((i) => i.code === 'invalid-value' || i.code === 'out-of-range')
    .map((i) => ({ path: i.path, message: i.message }));
  return {
    figure: out.figure,
    report: {
      renamed,
      rewritten,
      hiddenTraces,
      droppedAttributes,
      changedValues,
      lossless: hiddenTraces.length + droppedAttributes.length + changedValues.length === 0,
    },
  };
}
