/**
 * `repairFigure`: apply the fixes validation issues carry (backlogv3 V3-AG5).
 */
import type { Registry } from '../registry/types.ts';
import { isPlainObject } from '../util/objects.ts';
import type { Issue, PatchOp } from './issues.ts';
import { applyPatch, parsePointer } from './patch.ts';
import { validate } from './validate.ts';

/** A figure as `repairFigure` takes it: any of `data`, `layout`, `config`, `datasets`. */
export interface RepairableFigure {
  data?: unknown;
  layout?: unknown;
  config?: unknown;
  datasets?: unknown;
  [key: string]: unknown;
}

/** Options for {@link repairFigure}. */
export interface RepairOptions {
  /**
   * `'safe'` (default): only fixes that keep what the chart draws (drop what it ignores, write
   * the clamped value, fix the letter case of a name). `'all'`: also the guesses (the nearest
   * enum value, a misspelled attribute renamed), and fixes for `suspicious` issues.
   */
  fixes?: 'safe' | 'all';
}

/** What {@link repairFigure} returns. */
export interface RepairResult<F> {
  /** A repaired copy; the input is not changed. Data arrays are shared with the input. */
  figure: F;
  /** The issues that were fixed, in the order their fixes were applied. */
  fixed: Issue[];
  /** One JSON Patch with every change made, to apply to the original figure. */
  patch: PatchOp[];
  /** What validation still reports for the repaired figure. */
  remaining: Issue[];
}

/** Copy plain objects and arrays; share everything else (typed arrays, functions, dates). */
function cloneTree<T>(value: T): T {
  if (Array.isArray(value)) return value.map(cloneTree) as T;
  if (!isPlainObject(value)) return value;
  const out: Record<string, unknown> = {};
  for (const [key, v] of Object.entries(value)) {
    Object.defineProperty(out, key, {
      value: cloneTree(v),
      enumerable: true,
      writable: true,
      configurable: true,
    });
  }
  return out as T;
}

/** Does this operation remove an array element (and so shift the indices after it)? */
function removesElement(op: PatchOp): boolean {
  return op.op === 'remove' && /^\d+$/.test(parsePointer(op.path).at(-1) ?? '');
}

function compareIndexDescending(a: PatchOp, b: PatchOp): number {
  const ta = parsePointer(a.path);
  const tb = parsePointer(b.path);
  for (let i = 0; i < Math.min(ta.length, tb.length); i++) {
    if (ta[i] === tb[i]) continue;
    const na = Number(ta[i]);
    const nb = Number(tb[i]);
    if (Number.isInteger(na) && Number.isInteger(nb)) return nb - na;
    return (ta[i] as string) < (tb[i] as string) ? -1 : 1;
  }
  return tb.length - ta.length;
}

const MAX_PASSES = 3;

function check(figure: RepairableFigure, registry: Registry, suspicious: boolean): Issue[] {
  return validate(figure.data, figure.layout, registry, {
    config: figure.config,
    datasets: figure.datasets as never,
    suspicious,
  });
}

/**
 * Apply the fixes that validation issues carry, and return the repaired copy with what changed.
 * A fix that no longer applies (two typos renamed to the same key) is skipped and its issue stays
 * in `remaining`. Runs validation again after each pass, at most three passes, so a renamed key
 * whose value is invalid is fixed too.
 *
 * @example
 * ```ts
 * const { figure, fixed, remaining } = repairFigure(
 *   { data: [{ type: 'scatter', y: [1, 2], mode: 'Lines' }], layout: { titel: 'Sales' } },
 *   registry,
 * );
 * // figure.data[0].mode === 'lines' (a case fix is safe); layout.titel stays until
 * // `fixes: 'all'`, which renames it to `title` (a guess)
 * ```
 */
export function repairFigure<F extends RepairableFigure>(
  figure: F,
  registry: Registry,
  options: RepairOptions = {},
): RepairResult<F> {
  const all = options.fixes === 'all';
  const out = cloneTree(figure);
  const fixed: Issue[] = [];
  const patch: PatchOp[] = [];
  let remaining = check(out, registry, all);
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const chosen = remaining.filter((i) => i.fix && (all || i.fix.safe));
    if (chosen.length === 0) break;
    // Element removals last and from the highest index down, so earlier paths stay valid.
    const ordered = [
      ...chosen.filter((i) => !i.fix!.patch.some(removesElement)),
      ...chosen
        .filter((i) => i.fix!.patch.some(removesElement))
        .sort((a, b) => compareIndexDescending(a.fix!.patch[0]!, b.fix!.patch[0]!)),
    ];
    let applied = 0;
    for (const issue of ordered) {
      const ops = issue.fix!.patch;
      // A move onto a key a previous fix created would overwrite it: leave that issue.
      if (ops.some((op) => op.op === 'move' && pointerExists(out, op.path))) continue;
      try {
        applyPatch(out, ops);
      } catch {
        continue;
      }
      fixed.push(issue);
      patch.push(...ops);
      applied++;
    }
    remaining = check(out, registry, all);
    if (applied === 0) break;
  }
  return { figure: out, fixed, patch, remaining };
}

function pointerExists(doc: unknown, pointer: string): boolean {
  let node: unknown = doc;
  for (const token of parsePointer(pointer)) {
    if (Array.isArray(node)) node = node[Number(token)];
    else if (isPlainObject(node) && Object.prototype.hasOwnProperty.call(node, token)) {
      node = node[token];
    } else return false;
  }
  return node !== undefined;
}
