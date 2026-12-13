/**
 * Grading an answer (backlogv3 V3-AG9). Every check uses what Holochart ships for agents:
 * `validateFigure` and `expandFigure` from the export package, and `describe` with its
 * `insights` (V3-AG8). An Express spec counts as a figure.
 */
import {
  decodeFigure,
  expandFigure,
  validateFigure,
  type FigureObject,
} from '../../../packages/export/src/agent.ts';
import type { FigureDescription } from '../../../packages/export/src/browser.ts';
import type { FigureJson } from '../../../packages/export/src/figure.ts';
import type { Column, EvalTask, InsightExpectation } from './tasks.ts';

/** Draws a figure and returns `chart.describe()` with its insights; throws if it cannot. */
export type Describer = (figure: FigureJson) => Promise<FigureDescription>;

export type CheckName =
  'answer' | 'valid' | 'types' | 'columns' | 'properties' | 'renders' | 'insight';

export interface CheckResult {
  readonly name: CheckName;
  readonly pass: boolean;
  readonly detail: string;
}

// --- Finding the answer ------------------------------------------------------------------------

/**
 * The figure in a model's final message: the last fenced code block that parses as a JSON
 * object, or the whole message when it is one.
 */
export function extractAnswer(text: string): unknown {
  const blocks = [...text.matchAll(/```[a-zA-Z]*\s*\n([\s\S]*?)```/g)].map((m) => m[1] ?? '');
  for (const candidate of [...blocks.reverse(), text]) {
    try {
      const value: unknown = JSON.parse(candidate.trim());
      if (typeof value === 'object' && value !== null && !Array.isArray(value)) return value;
    } catch {
      // Not JSON; try the next block.
    }
  }
  return undefined;
}

/** The final fenced JavaScript block in a D3 answer. */
export function extractScript(text: string): string | undefined {
  return [...text.matchAll(/```(?:javascript|js)[^\S\n]*\n([\s\S]*?)```/gi)].at(-1)?.[1]?.trim();
}

// --- Reading a figure --------------------------------------------------------------------------

type Trace = Record<string, unknown>;

function traces(figure: FigureObject): Trace[] {
  return figure.data.filter(
    (t): t is Trace => typeof t === 'object' && t !== null && !Array.isArray(t),
  );
}

function shownTraces(figure: FigureObject): Trace[] {
  return traces(figure).filter(
    (trace) => trace.visible !== false && trace.visible !== 'legendonly',
  );
}

function valueAt(value: unknown, path: string): unknown {
  const parts = path.split('.');
  for (const [index, part] of parts.entries()) {
    if (typeof value !== 'object' || value === null) return;
    const object = value as Trace;
    if (!Object.hasOwn(object, part)) {
      // Style-rule actions contain literal attribute paths such as `marker.size`.
      const remainder = parts.slice(index).join('.');
      return Object.hasOwn(object, remainder) ? object[remainder] : undefined;
    }
    value = object[part];
  }
  return value;
}

/** A trace attribute's values, with `'@column'` references read from the figure's datasets. */
function valuesOf(figure: FigureObject, trace: Trace, attr: string): unknown[] | undefined {
  let value = valueAt(trace, attr);
  if (typeof value === 'string' && value.startsWith('@') && typeof trace['dataset'] === 'string') {
    const datasets = figure['datasets'] as Record<string, Record<string, unknown>> | undefined;
    value = datasets?.[trace['dataset']]?.[value.slice(1)];
  }
  if (Array.isArray(value)) return value;
  if (ArrayBuffer.isView(value) && !(value instanceof DataView)) {
    return Array.from(value as unknown as ArrayLike<unknown>);
  }
  return undefined;
}

/** A value as it reads, so `3`, `'3'` and `3.0000000001` match and dates match their text. */
function norm(v: unknown): string {
  if (v instanceof Date) return v.toISOString().replace(/T00:00:00\.000Z$/, '');
  if (typeof v === 'number') return String(Number(v.toPrecision(10)));
  if (typeof v === 'string' && v.trim() !== '' && Number.isFinite(Number(v))) {
    return String(Number(Number(v).toPrecision(10)));
  }
  return String(v ?? '');
}

function sameValues(a: readonly string[], b: readonly string[]): boolean {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}

function typeOf(trace: Trace): string {
  return typeof trace['type'] === 'string' ? trace['type'] : 'scatter';
}

// --- The checks --------------------------------------------------------------------------------

function typesCheck(task: EvalTask, figure: FigureObject): CheckResult {
  const found = [...new Set(shownTraces(figure).map(typeOf))];
  const missing = task.expect.types.filter(
    (want) => !want.split('|').some((t) => found.includes(t)),
  );
  return {
    name: 'types',
    pass: missing.length === 0,
    detail: missing.length
      ? `want ${missing.join(', ')}; got ${found.join(', ') || 'none'}`
      : found.join(', '),
  };
}

function expectedColumns(task: EvalTask, columns: Readonly<Record<string, string>>) {
  return Object.entries(columns).map(([attribute, column]) => ({
    attribute,
    values: (task.dataset.columns[column] as Column).map(norm),
  }));
}

function matchesColumns(
  figure: FigureObject,
  trace: Trace,
  expected: ReturnType<typeof expectedColumns>,
  rows?: readonly number[],
): boolean {
  return expected.every(({ attribute, values }) => {
    const actual = valuesOf(figure, trace, attribute)?.map(norm);
    return actual !== undefined && sameValues(actual, rows ? rows.map((i) => values[i]!) : values);
  });
}

function columnsCheck(task: EvalTask, figure: FigureObject): CheckResult | undefined {
  const { columns, groupBy, types } = task.expect;
  if (!columns) return undefined;
  const expected = expectedColumns(task, columns);
  const acceptedTypes = new Set(types.flatMap((type) => type.split('|')));
  const candidates = shownTraces(figure).filter((trace) => acceptedTypes.has(typeOf(trace)));
  const matches = (trace: Trace, rows?: readonly number[]) =>
    matchesColumns(figure, trace, expected, rows);
  const mapping = Object.entries(columns).map(([attribute, column]) => `${attribute} ← ${column}`);
  if (!groupBy) {
    const pass = candidates.some((trace) => matches(trace));
    return {
      name: 'columns',
      pass,
      detail: pass ? mapping.join(', ') : `expected one matching trace with ${mapping.join(', ')}`,
    };
  }

  // Match a distinct trace to each group so duplicated or independently sorted columns cannot
  // stand in for the missing data. Trace order in the figure is independent of group order.
  const groups = new Map<Column[number], number[]>();
  (task.dataset.columns[groupBy] as Column).forEach((value, index) => {
    const rows = groups.get(value) ?? [];
    rows.push(index);
    groups.set(value, rows);
  });
  const unmatched = [...candidates];
  const missing: string[] = [];
  for (const [label, rows] of groups) {
    const index = unmatched.findIndex((trace) => matches(trace, rows));
    if (index === -1) missing.push(String(label));
    else unmatched.splice(index, 1);
  }
  return {
    name: 'columns',
    pass: missing.length === 0,
    detail: missing.length
      ? `expected traces with ${mapping.join(', ')} for ${groupBy} ${missing.join(', ')}`
      : `${mapping.join(', ')} grouped by ${groupBy}`,
  };
}

function columnsByTypeCheck(task: EvalTask, figure: FigureObject): CheckResult | undefined {
  const requested = task.expect.columnsByType;
  if (!requested) return undefined;
  const visible = shownTraces(figure);
  const missing: string[] = [];
  for (const [type, columns] of Object.entries(requested)) {
    const expected = expectedColumns(task, columns);
    if (
      !visible.some((trace) => typeOf(trace) === type && matchesColumns(figure, trace, expected))
    ) {
      const mapping = Object.entries(columns)
        .map(([attr, column]) => `${attr} ← ${column}`)
        .join(', ');
      missing.push(`${type}: ${mapping}`);
    }
  }
  return {
    name: 'columns',
    pass: missing.length === 0,
    detail: missing.length
      ? `missing ${missing.join('; ')}`
      : `matched ${Object.keys(requested).join(', ')}`,
  };
}

type Facts = NonNullable<FigureDescription['insights']>['traces'][number];

const lower = (s: string): string => s.trim().toLowerCase();

/** What the facts say, for the report when the expectation is not met. */
function factSummary(facts: readonly Facts[]): string {
  return facts
    .map((f) => {
      switch (f.kind) {
        case 'series':
          return `series ${f.trend?.direction ?? ''}${f.correlation === undefined ? '' : ` r=${f.correlation.toFixed(2)}`} max@${f.max?.xText ?? '?'}`;
        case 'shares':
          return `shares largest ${f.parts[0]?.label ?? '?'}`;
        case 'boxes':
          return `boxes ${f.boxes.map((b) => `${b.label}:${b.median.text}`).join(' ')}`;
        case 'grid':
          return `grid max ${f.max?.column ?? '?'}/${f.max?.row ?? '?'}`;
        case 'prices':
          return `prices change ${f.change ?? '?'}`;
        case 'value':
          return `value change ${f.change ?? '?'}`;
        default:
          return f.kind;
      }
    })
    .join('; ');
}

/** Does any trace's facts meet the expectation? */
function factsMeet(want: InsightExpectation, facts: readonly Facts[]): boolean {
  return facts.some((f) => {
    if ('trend' in want) return f.kind === 'series' && f.trend?.direction === want.trend;
    if ('correlation' in want) {
      if (f.kind !== 'series') return false;
      // Markers sorted by x read as a trend rather than a cloud.
      if (f.correlation === undefined) {
        return f.trend?.direction === (want.correlation === 'positive' ? 'rises' : 'falls');
      }
      return want.correlation === 'positive' ? f.correlation > 0.3 : f.correlation < -0.3;
    }
    if ('largest' in want) {
      const names = want.largest.map(lower);
      const label =
        f.kind === 'shares'
          ? f.parts[0]?.label
          : f.kind === 'series'
            ? (f.max?.xText ?? undefined)
            : undefined;
      return label !== undefined && names.includes(lower(label));
    }
    if ('highest' in want) {
      const name = lower(want.highest);
      switch (f.kind) {
        case 'series':
          return lower(f.max?.xText ?? '') === name;
        case 'grid':
          return lower(f.max?.column ?? '') === name || lower(f.max?.row ?? '') === name;
        case 'shares':
          return lower(f.parts[0]?.label ?? '') === name;
        case 'boxes': {
          const top = [...f.boxes].sort((a, b) => b.median.value - a.median.value)[0];
          return lower(top?.label ?? '') === name;
        }
        default:
          return false;
      }
    }
    // change
    const change =
      f.kind === 'prices' || f.kind === 'value'
        ? f.change
        : f.kind === 'series'
          ? f.trend?.change
          : undefined;
    return change !== undefined && (want.change === 'up' ? change > 0 : change < 0);
  });
}

/**
 * The expectation as words in the description, for charts whose facts do not carry it: the
 * label of the largest or highest part, or "rises" / "falls".
 */
function textMeets(want: InsightExpectation, d: FigureDescription): boolean {
  const text = lower(`${d.summary} ${d.overview} ${d.traces.join(' ')}`);
  if ('largest' in want) return want.largest.some((l) => text.includes(lower(l)));
  if ('highest' in want) return text.includes(lower(want.highest));
  if ('trend' in want) return text.includes(want.trend === 'rises' ? 'rise' : 'fall');
  return false;
}

function insightCheck(task: EvalTask, d: FigureDescription): CheckResult | undefined {
  const want = task.expect.insight;
  if (!want) return undefined;
  const facts = d.insights?.traces ?? [];
  if (factsMeet(want, facts)) return { name: 'insight', pass: true, detail: factSummary(facts) };
  const viaText = textMeets(want, d);
  return {
    name: 'insight',
    pass: viaText,
    detail: viaText
      ? 'named in the description'
      : `want ${JSON.stringify(want)}; facts: ${factSummary(facts) || 'none'}`,
  };
}

function message(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Compare the visible trace types, column mappings, and requested figure properties. */
export function checkFigureStructure(task: EvalTask, figure: FigureObject): CheckResult[] {
  const out = [typesCheck(task, figure)];
  const columns = columnsCheck(task, figure);
  if (columns) out.push(columns);
  const byType = columnsByTypeCheck(task, figure);
  if (byType) out.push(byType);
  if (task.expect.properties) {
    const expected = Object.entries(task.expect.properties);
    const mismatches = expected
      .filter(([path, value]) => valueAt(figure, path) !== value)
      .map(([path, value]) => `${path} must be ${JSON.stringify(value)}`);
    out.push({
      name: 'properties',
      pass: mismatches.length === 0,
      detail: mismatches.length ? mismatches.join(', ') : expected.map(([path]) => path).join(', '),
    });
  }
  return out;
}

/**
 * Grade one answer. Checks after a failed one still run where they can, so a report shows every
 * problem; a figure that does not decode stops the figure checks.
 */
export async function checkAnswer(
  task: EvalTask,
  answer: unknown,
  describe: Describer,
): Promise<CheckResult[]> {
  if (answer === undefined) {
    return [{ name: 'answer', pass: false, detail: 'no JSON figure in the final message' }];
  }
  const out: CheckResult[] = [];
  const input = answer as FigureJson;
  try {
    const report = await validateFigure(input);
    const errors = report.issues.filter((i) => i.severity === 'error');
    out.push({
      name: 'valid',
      pass: report.valid,
      detail: report.valid
        ? `${report.warnings} warnings`
        : errors
            .slice(0, 3)
            .map((i) => `${i.code}: ${i.message}`)
            .join(' | '),
    });
  } catch (error) {
    out.push({ name: 'valid', pass: false, detail: message(error) });
    return out;
  }

  let figure: FigureObject;
  try {
    figure = await decodeFigure(await expandFigure(input));
  } catch (error) {
    out.push({ name: 'types', pass: false, detail: `does not decode: ${message(error)}` });
    return out;
  }
  out.push(...checkFigureStructure(task, figure));

  let description: FigureDescription | undefined;
  try {
    description = await describe(input);
  } catch (error) {
    description = undefined;
    out.push({ name: 'renders', pass: false, detail: message(error) });
  }
  // A chart that cannot draw a trace type (not in the bundle) describes itself as empty.
  const drew =
    description !== undefined && (traces(figure).length === 0 || description.traces.length > 0);
  if (description && !drew) {
    out.push({ name: 'renders', pass: false, detail: `drew no traces: ${description.summary}` });
  } else if (description) {
    out.push({ name: 'renders', pass: true, detail: description.summary });
  }
  if (!description || !drew) {
    if (task.expect.insight) out.push({ name: 'insight', pass: false, detail: 'did not render' });
    return out;
  }
  const insight = insightCheck(task, description);
  if (insight) out.push(insight);
  return out;
}
