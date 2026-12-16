/**
 * Figures that are valid but probably wrong (backlogv3 V3-AG5): issues of code `suspicious`,
 * severity `warning`. Unlike the rest of validation these read the data arrays, so
 * `validate` runs them only when asked (`{ suspicious: true }`).
 *
 * Each check is conservative: a figure that does what it says (a log axis of positive data, a
 * category axis of labels) is never flagged.
 */
import { resolveDataRefs } from '../data/datasets.ts';
import type { FigureInput } from '../defaults/types.ts';
import type { Registry } from '../registry/types.ts';
import { resolveChild } from '../schema/walk.ts';
import { isPlainObject } from '../util/objects.ts';
import type { Issue, IssueFix } from './issues.ts';

/** Values read per array, at most: a hallucinated huge array must not stall validation. */
const SCAN_LIMIT = 1_000_000;

/** Trace types drawn as slices of a whole, where a negative value has no meaning. */
const PART_OF_WHOLE = new Set(['pie', 'funnelarea', 'sunburst', 'treemap', 'icicle']);

function arrayOf(v: unknown): ArrayLike<unknown> | undefined {
  if (Array.isArray(v)) return v;
  if (ArrayBuffer.isView(v) && !(v instanceof DataView)) return v as unknown as ArrayLike<unknown>;
  return undefined;
}

/** A number, or a string that is one (`'12'`, `' 3.5 '`); NaN otherwise. */
function numeric(v: unknown): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'bigint') return Number(v);
  if (typeof v === 'string' && v.trim() !== '') return Number(v);
  return Number.NaN;
}

interface ArrayStats {
  length: number;
  /** Finite numbers, numeric strings included. */
  finite: number;
  /** Strings that are numbers. */
  numericStrings: number;
  /** Strings that are not numbers (labels, dates). */
  labels: number;
  /** Finite values at or below zero. */
  nonPositive: number;
  negative: number;
  /** Finite values inside `range` (log10 of the value on a log axis). */
  inRange: number;
}

function stats(values: ArrayLike<unknown>, range?: [number, number], log = false): ArrayStats {
  const s: ArrayStats = {
    length: values.length,
    finite: 0,
    numericStrings: 0,
    labels: 0,
    nonPositive: 0,
    negative: 0,
    inRange: 0,
  };
  const lo = range ? Math.min(range[0], range[1]) : 0;
  const hi = range ? Math.max(range[0], range[1]) : 0;
  const n = Math.min(values.length, SCAN_LIMIT);
  for (let i = 0; i < n; i++) {
    const v = values[i];
    const x = numeric(v);
    if (!Number.isFinite(x)) {
      if (typeof v === 'string' && v.trim() !== '') s.labels++;
      continue;
    }
    s.finite++;
    if (typeof v === 'string') s.numericStrings++;
    if (x <= 0) s.nonPositive++;
    if (x < 0) s.negative++;
    if (range) {
      const at = log ? Math.log10(x) : x;
      if (at >= lo && at <= hi) s.inRange++;
    }
  }
  return s;
}

function removeFix(path: string, message: string): IssueFix {
  return { patch: [{ op: 'remove', path }], description: message, safe: false };
}

/** A fixed numeric axis range, or undefined when the axis autoranges. */
function fixedRange(axis: Record<string, unknown>): [number, number] | undefined {
  const range = axis['range'];
  const auto = axis['autorange'];
  if (auto === true || auto === 'reversed' || auto === 'min' || auto === 'max') return undefined;
  if (!Array.isArray(range) || range.length !== 2) return undefined;
  const [a, b] = range.map(numeric) as [number, number];
  return Number.isFinite(a) && Number.isFinite(b) ? [a, b] : undefined;
}

function checkCartesian(
  trace: Record<string, unknown>,
  i: number,
  layout: Record<string, unknown>,
  issues: Issue[],
): void {
  for (const letter of ['x', 'y'] as const) {
    const values = arrayOf(trace[letter]);
    if (!values || values.length === 0) continue;
    const ref = trace[`${letter}axis`];
    const id = typeof ref === 'string' && /^[xy]\d*$/.test(ref) ? ref : letter;
    const axisKey = `${id[0] as string}axis${id.slice(1)}`;
    const axis = isPlainObject(layout[axisKey]) ? layout[axisKey] : {};
    const type = axis['type'];
    const path = `data[${i}].${letter}`;
    const isNumberAxis = type === undefined || type === '-' || type === 'linear' || type === 'log';
    const range = isNumberAxis ? fixedRange(axis) : undefined;
    const s = stats(values, range, type === 'log');

    if (s.finite === 0 && s.labels === 0) {
      issues.push({
        path,
        message: `has no points to draw: every one of its ${s.length} ${letter} values is empty or not a number`,
        value: trace[letter],
        code: 'suspicious',
        severity: 'warning',
      });
      continue;
    }
    if (type === 'log' && s.nonPositive > 0) {
      issues.push({
        path,
        message:
          `${s.nonPositive} of ${s.length} ${letter} values are zero or negative, which a log axis ` +
          `(layout.${axisKey}) cannot draw; ${s.nonPositive === s.finite ? 'no point is drawn' : 'those points are left out'}`,
        value: trace[letter],
        expected: 'values above zero on a log axis',
        code: 'suspicious',
        severity: 'warning',
        fix: removeFix(`/layout/${axisKey}/type`, `make layout.${axisKey} a linear axis`),
      });
    }
    if (type === 'category' && s.labels === 0 && s.numericStrings >= 3) {
      issues.push({
        path,
        message:
          `every ${letter} value is a number, but layout.${axisKey} is a category axis: the values ` +
          'are spaced evenly in the order they appear, not by size',
        value: trace[letter],
        code: 'suspicious',
        severity: 'warning',
        fix: removeFix(`/layout/${axisKey}/type`, `let layout.${axisKey} plot the numbers by size`),
      });
    }
    if (range && s.labels === 0 && s.finite > 0 && s.inRange === 0) {
      issues.push({
        path,
        message: `no ${letter} value falls inside layout.${axisKey}.range [${range.join(', ')}]${type === 'log' ? ' (log10 units)' : ''}: the trace draws nothing in view`,
        value: trace[letter],
        code: 'suspicious',
        severity: 'warning',
        fix: removeFix(`/layout/${axisKey}/range`, `let layout.${axisKey} fit the data`),
      });
    }
  }
}

/**
 * Issues of code `suspicious` for a figure: valid input that probably does not show what was
 * meant. See {@link validate} (`{ suspicious: true }`).
 */
export function findSuspicious(
  data: unknown,
  layout: unknown,
  registry: Registry,
  datasets?: FigureInput['datasets'],
): Issue[] {
  const issues: Issue[] = [];
  if (!Array.isArray(data)) return issues;
  const lay = isPlainObject(layout) ? layout : {};
  data.forEach((raw: unknown, i) => {
    if (!isPlainObject(raw) || raw['visible'] === false) return;
    const type = typeof raw['type'] === 'string' ? raw['type'] : 'scatter';
    const schema = registry.getTraceSchema(type);
    if (!schema) return;
    const trace = resolveDataRefs(raw, schema, datasets, `data[${i}]`, lay['datarevision']).trace;
    if (trace['opacity'] === 0) {
      issues.push({
        path: `data[${i}].opacity`,
        message: 'is 0: the trace is fully transparent and none of its points show',
        value: 0,
        code: 'suspicious',
        severity: 'warning',
        fix: removeFix(`/data/${i}/opacity`, 'make the trace opaque'),
      });
    }
    if (PART_OF_WHOLE.has(type)) {
      const values = arrayOf(trace['values']);
      const s = values ? stats(values) : undefined;
      if (s && s.negative > 0) {
        issues.push({
          path: `data[${i}].values`,
          message: `${s.negative} of ${s.length} values are negative: a ${type} draws parts of a whole and leaves them out`,
          value: trace['values'],
          expected: 'values of zero or more',
          code: 'suspicious',
          severity: 'warning',
        });
      }
      return;
    }
    if (resolveChild(schema, 'xaxis') !== undefined) checkCartesian(trace, i, lay, issues);
  });
  return issues;
}
