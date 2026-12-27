/**
 * Supply defaults (plan E1.4): turn user input into complete `fullData` / `fullLayout` /
 * `fullConfig`, so later stages never check for `undefined`.
 *
 * Order matters and mirrors Plotly:
 * 1. config, then validation (strict mode throws here);
 * 2. template resolution;
 * 3. base layout (font first, because other fonts inherit from it; colorway before traces);
 * 4. traces — common attributes, then each module's conditional defaults, with template traces
 *    cycled per type and colorway colors cycled per trace index;
 * 5. trace-module and component layout attributes;
 * 6. cartesian axis discovery (`fullLayout._subplots`), after the grid the axes of splom traces
 *    make;
 * 7. `showlegend`, whose default depends on the traces.
 *
 * The result is a fixed point: feeding the (underscore-stripped) output back in produces the same
 * output (property-tested).
 */
import { configSchema } from '../config/schema.ts';
import { resolveDataRefs } from '../data/datasets.ts';
import { scaledFontSize } from '../layout/font-attributes.ts';
import { layoutSchema } from '../layout/schema.ts';
import { localize, resolveLocale, type LocaleDefinitions } from '../locale/locale.ts';
import { timeZone } from '../scales/zone.ts';
import { getIn, setIn } from '../path/path.ts';
import type { LayoutDefaultsContext, Registry, TraceDefaultsContext } from '../registry/types.ts';
import { getNodeAtPath } from '../schema/walk.ts';
import { withA11yPattern } from './a11y.ts';
import type { ObjectNode } from '../schema/types.ts';
import { resolveTemplate, templateTraceFor, type Template } from '../templates/templates.ts';
import { ValidationError, type Issue } from '../validate/issues.ts';
import { validateSchema } from '../validate/validate.ts';
import { isPlainObject } from '../util/objects.ts';
import { supplyCartesianAxes } from './axes.ts';
import { coerceAtPath, coerceContainer } from './container.ts';
import { supplyDomainDefaults } from './domain.ts';
import { gridAxisOverrides, supplyGridSizing } from './grid.ts';
import { supplySelectionDefaults } from './selections.ts';
import { splomAxisOverrides, splomGridFallback } from './splom-axes.ts';
import type { AnyFigure, FigureInput, FullConfig, FullLayout, FullTrace } from './types.ts';
import { supplyTexts } from './text.ts';

/** Options for {@link supplyDefaults}. */
export interface SupplyDefaultsOptions {
  /**
   * Receives each validation issue (non-strict mode). By default, dropped attributes and hidden
   * traces are grouped into one warning, and other issues are logged once per path.
   */
  onIssue?: (issue: Issue) => void;
  /** Skip validation (e.g. on hot update paths where input was already validated). */
  validate?: boolean;
  /** A template the caller has already resolved. @internal */
  resolvedTemplate?: Template | null;
}

/** Output of {@link supplyDefaults}. */
export interface SupplyDefaultsResult {
  fullData: FullTrace[];
  fullLayout: FullLayout;
  fullConfig: FullConfig;
  /** Validation issues found in the input (empty when `validate: false`). */
  issues: Issue[];
}

const BASE_LAYOUT_KEYS = new Set(Object.keys(layoutSchema.children));
const LATE_LAYOUT_KEYS = new Set([
  'font',
  'showlegend',
  'template',
  'grid',
  'separators',
  'timezone',
]);
const AXIS_KEY = /^[xy]axis\d*$/;
const EARLY_LAYOUT_KEYS = new Set([...BASE_LAYOUT_KEYS].filter((k) => !LATE_LAYOUT_KEYS.has(k)));

/**
 * Plotly's `coerceRef` for shapes and annotations: a reference to an axis the figure doesn't have
 * becomes one to the first axis of that letter, or to the paper when there is none (a figure of
 * indicators or pies).
 */
function supplyAxisRefs(fullLayout: FullLayout): void {
  for (const item of [fullLayout['shapes'], fullLayout['annotations']].flat()) {
    if (!isPlainObject(item)) continue;
    for (const letter of ['x', 'y'] as const) {
      const axes = fullLayout._subplots[`${letter}axis`];
      const ref = item[`${letter}ref`];
      if (typeof ref !== 'string') continue; // hidden, or its component isn't registered
      const id = ref.replace(/ domain$/, '').replace(/^([xy])1$/, '$1');
      if (ref !== 'paper' && !axes.includes(id)) item[`${letter}ref`] = axes[0] ?? 'paper';
    }
  }
}

/** Per-axis overrides of two sources, key by key (the second wins on the same key). */
function mergeOverrides(
  a: Map<string, Record<string, unknown>>,
  b: Map<string, Record<string, unknown>>,
): Map<string, Record<string, unknown>> {
  if (a.size === 0) return b;
  for (const [id, o] of b) a.set(id, { ...a.get(id), ...o });
  return a;
}

function reportIssues(
  issues: readonly Issue[],
  strict: boolean,
  registry: Registry,
  onIssue: SupplyDefaultsOptions['onIssue'],
): void {
  if (strict) {
    const first = issues.find((i) => i.code !== 'deprecated');
    if (first) throw new ValidationError(first);
  }
  let losses = '';
  for (const issue of issues) {
    if (onIssue) onIssue(issue);
    else if (issue.code === 'unknown-trace-type' || issue.code === 'unknown-attribute')
      losses += `\n${issue.path}: ${issue.message}`;
    else registry.warnOnce(issue);
  }
  if (losses) console.warn(`[holochart] Ignored input:${losses}`);
}

function coerceContainerAt(
  schema: ObjectNode,
  input: unknown,
  output: Record<string, unknown>,
  template: unknown,
  path: string,
  overrides?: Readonly<Record<string, unknown>>,
): void {
  const node = getNodeAtPath(schema, path);
  if (node?.kind !== 'object') throw new Error(`coerceContainer('${path}'): not a container`);
  let container = getIn(output, path);
  if (!isPlainObject(container)) {
    container = {};
    setIn(output, path, container);
  }
  coerceContainer(node, getIn(input, path), container as Record<string, unknown>, {
    template: getIn(template, path),
    ...(overrides ? { overrides } : {}),
  });
}

function supplyTrace(
  userTrace: Record<string, unknown>,
  index: number,
  typeIndex: (type: string) => number,
  registry: Registry,
  template: Template | null,
  fullLayout: FullLayout,
  datasets: FigureInput['datasets'],
  revision: unknown,
  nextPattern: (() => number) | undefined,
): FullTrace {
  const input = userTrace;
  const rawType = input['type'];
  const requested = typeof rawType === 'string' && rawType !== '' ? rawType : 'scatter';
  const mod = registry.getModule(requested);
  const type = mod?.type ?? requested;
  const schema = registry.getTraceSchema(type);
  if (!mod || !schema) {
    return { type, visible: false, _index: index, _input: input, _module: undefined };
  }
  // Column references ('@date') are swapped for dataset columns before coercion; issues were
  // already reported by validation. `_input` keeps the user's original object.
  const traceIn = resolveDataRefs(input, schema, datasets, `data[${index}]`, revision).trace;

  let tmpl = templateTraceFor(template, type, typeIndex(type));
  // `config.a11y.patterns` (E17.5): a pattern per trace (per slice for pie-like traces), not for
  // other domain traces (hierarchies, sankey), whose sectors one shape per trace would not tell apart.
  const pieLike = mod.categories.includes('pie-like');
  if (nextPattern && (pieLike || !mod.categories.includes('domain'))) {
    tmpl = withA11yPattern(tmpl, schema, traceIn, pieLike, nextPattern);
  }
  const out = { type } as FullTrace;
  const colorway = fullLayout.colorway;
  const ctx: TraceDefaultsContext = {
    coerce: <T>(path: string, dflt?: unknown) =>
      coerceAtPath(schema, traceIn, out, tmpl, path, dflt) as T,
    coerceContainer: (path, overrides) =>
      coerceContainerAt(schema, traceIn, out, tmpl, path, overrides),
    template: tmpl,
    fullLayout,
    defaultColor: colorway[index % colorway.length] as string,
    index,
  };

  const visible = ctx.coerce<FullTrace['visible']>('visible');
  ctx.coerce('name', `${localize(fullLayout, 'trace')} ${index}`);
  for (const key of [
    'uid',
    'showlegend',
    'legend',
    'legendgroup',
    'legendrank',
    'legendwidth',
    'opacity',
    'meta',
    'customdata',
    'ids',
  ]) {
    ctx.coerce(key);
  }
  ctx.coerceContainer('legendgrouptitle');
  for (const key of [
    'hovertext',
    'hoverinfo',
    'hovertemplate',
    'hovertemplatefallback',
    'selectedpoints',
  ])
    ctx.coerce(key);
  ctx.coerceContainer('hoverlabel');
  ctx.coerce('uirevision');
  if (mod.categories.includes('cartesian')) {
    ctx.coerce('xaxis');
    ctx.coerce('yaxis');
    ctx.coerce('xhoverformat');
    ctx.coerce('yhoverformat');
  }
  if (mod.categories.includes('domain')) supplyDomainDefaults(out, ctx, fullLayout);
  if (visible !== false) mod.supplyDefaults(traceIn, out, ctx);

  out._index = index;
  out._input = input;
  out._module = mod;
  return out;
}

/**
 * Compute `fullData`, `fullLayout` and `fullConfig` for a figure.
 *
 * @throws {ValidationError} In `config.strict` mode, on the first validation issue that is not a
 * deprecation notice. Otherwise issues are passed to `options.onIssue` (default: warn once per path).
 */
export function supplyDefaults(
  figure: AnyFigure,
  registry: Registry,
  options: SupplyDefaultsOptions = {},
): SupplyDefaultsResult {
  const dataIn = Array.isArray(figure.data) ? figure.data : [];
  const layoutIn: Record<string, unknown> = isPlainObject(figure.layout) ? figure.layout : {};

  const fullConfig = coerceContainer(configSchema, figure.config) as FullConfig;
  const issues =
    options.validate === false
      ? []
      : validateSchema(figure.data, figure.layout, registry, {
          config: figure.config,
          datasets: figure.datasets,
        });
  reportIssues(issues, fullConfig.strict, registry, options.onIssue);

  const template =
    options.resolvedTemplate === undefined
      ? resolveTemplate(layoutIn['template'], registry).template
      : options.resolvedTemplate;
  const tLayout = isPlainObject(template?.layout) ? template.layout : undefined;
  const schema = registry.getLayoutSchema();

  // Base layout. `font` goes first so `title.font` can inherit from it.
  const fullLayout = {} as FullLayout;
  coerceContainer(schema, layoutIn, fullLayout, { template: tLayout, only: new Set(['font']) });
  const font = fullLayout.font;
  coerceContainer(schema, layoutIn, fullLayout, {
    template: tLayout,
    only: EARLY_LAYOUT_KEYS,
    overrides: {
      'title.font.family': font.family,
      'title.font.size': scaledFontSize(font.size, 1.4),
      'title.font.color': font.color,
      'title.font.weight': font.weight,
      'title.font.style': font.style,
      'title.font.variant': font.variant,
      'title.font.textcase': font.textcase,
      'title.font.lineposition': font.lineposition,
      'title.font.shadow': font.shadow,
    },
  });
  fullLayout.template = template;
  // Locale (plan E17.6): `separators` default to the locale's; the resolved locale formats numbers
  // and dates and translates UI strings for every later stage (`_locale`, also on each axis).
  const defs = fullConfig.locales as LocaleDefinitions | undefined;
  let locale = resolveLocale(fullConfig.locale, registry.locales, { defs });
  const separators = coerceAtPath(
    schema,
    layoutIn,
    fullLayout,
    tLayout,
    'separators',
    locale.separators,
  ) as string;
  if (separators !== locale.separators) {
    locale = resolveLocale(fullConfig.locale, registry.locales, { defs, separators });
  }
  const zone = timeZone(coerceAtPath(schema, layoutIn, fullLayout, tLayout, 'timezone'));
  if (zone) locale = { ...locale, zone };
  fullLayout._locale = locale;
  fullLayout._reducedMotion = fullConfig.a11y.reducedMotion;
  fullLayout._staticPlot = fullConfig.staticPlot === true;
  // Keep omission distinct from an explicit opt-out so a trace can choose its own default.
  const worker = isPlainObject(figure.config) ? figure.config['worker'] : undefined;
  fullLayout._worker =
    worker === true || worker === false || worker === 'auto' ? worker : undefined;
  supplySelectionDefaults(fullLayout);
  // Grid cells first: domain traces are placed in them (`domain.row` / `domain.column`).
  supplyGridSizing(layoutIn, fullLayout, tLayout, schema);

  // Traces.
  const typeCounts = new Map<string, number>();
  const nextTypeIndex = (type: string): number => {
    const n = typeCounts.get(type) ?? 0;
    typeCounts.set(type, n + 1);
    return n;
  };
  let patterns = 0;
  const nextPattern = fullConfig.a11y.patterns ? () => patterns++ : undefined;
  // `Array.from` visits holes of a sparse `data` array (as `undefined` → a default trace);
  // `map` would keep them as holes, which later stages cannot read.
  const fullData = Array.from(dataIn, (raw: unknown, i) =>
    supplyTrace(
      isPlainObject(raw) ? raw : {},
      i,
      nextTypeIndex,
      registry,
      template,
      fullLayout,
      figure.datasets,
      layoutIn['datarevision'],
      nextPattern,
    ),
  );

  // Layout attributes owned by trace modules (only when that trace type is shown) and components.
  const layoutCtx: LayoutDefaultsContext = {
    coerce: <T>(path: string, dflt?: unknown) =>
      coerceAtPath(schema, layoutIn, fullLayout, tLayout, path, dflt) as T,
    fullData,
    template,
  };
  const activeModules = new Set(
    fullData.filter((t) => t.visible !== false && t._module).map((t) => t._module),
  );
  for (const owner of [...activeModules, ...registry.components()]) {
    if (!owner) continue;
    if (owner.layoutSchema) {
      const only = new Set(Object.keys(owner.layoutSchema).filter((k) => !BASE_LAYOUT_KEYS.has(k)));
      coerceContainer(schema, layoutIn, fullLayout, { template: tLayout, only });
    }
    owner.supplyLayoutDefaults?.(layoutIn, fullLayout, layoutCtx);
  }

  // Splom traces (E10.9) lay their axes out as a grid, unless the user's grid names the cells.
  const splomGrid = splomGridFallback(fullLayout);
  if (splomGrid) supplyGridSizing(layoutIn, fullLayout, tLayout, schema, splomGrid);

  fullLayout._subplots = supplyCartesianAxes(layoutIn, fullLayout, fullData, tLayout, schema, (s) =>
    mergeOverrides(splomAxisOverrides(fullLayout), gridAxisOverrides(fullLayout, s)),
  );
  supplyAxisRefs(fullLayout);
  for (const key of Object.keys(fullLayout)) {
    const axis = fullLayout[key];
    if (AXIS_KEY.test(key) && isPlainObject(axis)) axis['_locale'] = locale;
  }

  // Pie-like traces and those that ask for an entry count twice (Plotly): one shows its legend. Counted
  // per legend (`trace.legend`): the main legend needs two entries, `legend2`, … one.
  const legendEntries = new Map<unknown, number>();
  for (const t of fullData) {
    if (t.visible === false || t['showlegend'] === false) continue;
    if (t._module?.categories.includes('showLegend') !== true) continue;
    const twice = t._module.categories.includes('pie-like') || t._input['showlegend'] === true;
    const n = twice ? 2 : 1;
    legendEntries.set(t['legend'], (legendEntries.get(t['legend']) ?? 0) + n);
  }
  const showlegend =
    fullLayout.showlegend || [...legendEntries].some(([id, n]) => n > (id === 'legend' ? 1 : 0));
  coerceContainer(schema, layoutIn, fullLayout, {
    template: tLayout,
    only: new Set(['showlegend']),
    overrides: { showlegend },
  });

  supplyTexts(fullLayout, fullData);
  return { fullData, fullLayout, fullConfig, issues };
}
