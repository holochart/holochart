/** Bounds shared by the JSON reader and binary fragment codec. */
import { isPlainObject } from '../util/objects.ts';

export const MAX_DEPTH = 96;
const MAX_ARRAY_DIMENSION = 2_000_000;

export function fail(message: string): never {
  throw new Error(`Holochart share: ${message}`);
}

export function checkShape(shape: string | number | readonly number[] | undefined): void {
  if (shape === undefined) return;
  const axes =
    typeof shape === 'string'
      ? shape.split(',').map(Number)
      : typeof shape === 'number'
        ? [shape]
        : shape;
  if (
    axes.length < 1 ||
    axes.length > 3 ||
    axes.some((n) => !Number.isInteger(n) || n < 0 || n > MAX_ARRAY_DIMENSION)
  )
    fail('invalid share array shape');
  // A shape with zero total elements can still allocate many empty row views.
  if (axes.length > 1 && axes.slice(0, -1).reduce((a, b) => a * b, 1) > MAX_ARRAY_DIMENSION)
    fail('share array has too many rows');
}

export type Path = (string | number)[];
type ValueVisitor = (record: Record<string, unknown>, path: Path) => unknown;

export function walk(value: unknown, path: Path, visit: ValueVisitor): unknown {
  if (path.length > MAX_DEPTH) fail('payload is nested too deeply');
  if (Array.isArray(value)) return value.map((v: unknown, i) => walk(v, [...path, i], visit));
  if (!isPlainObject(value)) return value;
  return (
    visit(value, path) ??
    Object.fromEntries(
      Object.entries(value).map(([key, v]) => [key, walk(v, [...path, key], visit)]),
    )
  );
}
