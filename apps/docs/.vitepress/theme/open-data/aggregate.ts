/** Finite, bounded summaries of source rows. This module never needs the preview sample. */
export type Extent = readonly [number, number];
export type Row = (column: number) => unknown;
export type Scan = (visit: (row: Row) => void) => Promise<void>;

export type AggregatePlan =
  | { kind: 'category'; x: number; y?: number }
  | { kind: 'histogram'; x: number; bounds?: Extent }
  | { kind: 'density'; x: number; y: number; bounds?: readonly [Extent, Extent] };

export interface Group {
  label: string;
  count: number;
  numericCount: number;
  /** Null when accumulation overflowed. The row count is still usable. */
  total: number | null;
}

interface Summary {
  /** Every source row, including those that could not contribute to this chart. */
  rowCount: number;
  included: number;
  elapsedMs: number;
}

export type AggregateResult =
  | (Summary & { kind: 'category'; groups: Group[] })
  | (Summary & { kind: 'histogram'; x: BinAxis; counts: Float64Array })
  | (Summary & { kind: 'density'; x: BinAxis; y: BinAxis; counts: Float64Array });

export type BinAxis = { extent: Extent; bins: number };
export const HISTOGRAM_BINS = 40;
export const DENSITY_BINS = 80;
export const MAX_GROUPS = 256;
export const MAX_GROUP_LABEL = 256;
const NUMERIC = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/;

export function finiteNumber(value: unknown): number {
  if (typeof value === 'string') {
    const text = value.trim();
    return NUMERIC.test(text) ? Number(text) : NaN;
  }
  return typeof value === 'number' || typeof value === 'bigint' ? Number(value) : NaN;
}

function category(value: unknown): string | undefined {
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  if (
    typeof value !== 'string' &&
    typeof value !== 'number' &&
    typeof value !== 'boolean' &&
    typeof value !== 'bigint'
  )
    return undefined;
  if (typeof value === 'number' && !Number.isFinite(value)) return undefined;
  const label = String(value);
  if (label.trim() === '') return undefined;
  if (label.length > MAX_GROUP_LABEL)
    throw new Error('Category labels must be at most 256 characters for full-file charts.');
  return label;
}

export function groupLimit(): Error {
  return new Error(
    `There are more than ${MAX_GROUPS} categories. Choose another column or switch to a sample preview.`,
  );
}

export function binAxis(lo: number, hi: number, bins: number): BinAxis {
  if (!Number.isFinite(lo) || !Number.isFinite(hi) || lo > hi)
    throw new Error('No rows have valid numeric values for these axes.');
  if (!Number.isFinite(hi - lo))
    throw new Error('The numeric range is too wide to bin. Choose a different column.');
  const extent = [lo, hi] as const;
  // Adjacent edges must be distinct in float64, even if this is a tiny range around a large x.
  while (bins > 1) {
    const edges = binEdges({ extent, bins });
    if (lo !== hi && edges.slice(1).every((edge, i) => edge > edges[i]!)) break;
    bins = Math.floor(bins / 2);
  }
  return { extent, bins };
}

function bucket(value: number, axis: BinAxis): number {
  const [lo, hi] = axis.extent;
  return axis.bins === 1
    ? 0
    : Math.max(0, Math.min(axis.bins - 1, Math.floor(((value - lo) / (hi - lo)) * axis.bins)));
}

/** Centers and edges for drawing the same bounded grid whose indices were counted. */
export function binEdges(axis: BinAxis): number[] {
  const [lo, hi] = axis.extent;
  if (hi === lo) {
    const pad = Math.max(0.5, Math.abs(lo) * 0.01);
    return [Number.isFinite(lo - pad) ? lo - pad : lo, Number.isFinite(hi + pad) ? hi + pad : hi];
  }
  return Array.from({ length: axis.bins + 1 }, (_, i) =>
    i === axis.bins ? hi : lo + (hi - lo) * (i / axis.bins),
  );
}

type Sum = Omit<Group, 'total'> & { total: number; correction: number };
export async function aggregateScan(scan: Scan, plan: AggregatePlan): Promise<AggregateResult> {
  const started = performance.now();
  let rowCount = 0;
  let included = 0;
  if (plan.kind === 'category') {
    const groups = new Map<string, Sum>();
    await scan((row) => {
      rowCount++;
      const label = category(row(plan.x));
      if (label === undefined) return;
      let group = groups.get(label);
      if (!group) {
        if (groups.size >= MAX_GROUPS) throw groupLimit();
        group = { label, count: 0, numericCount: 0, total: 0, correction: 0 };
        groups.set(label, group);
      }
      included++;
      group.count++;
      if (plan.y === undefined) return;
      const n = finiteNumber(row(plan.y));
      if (!Number.isFinite(n)) return;
      group.numericCount++;
      // Neumaier summation retains small terms even when positive and negative values cancel.
      const sum = group.total + n;
      group.correction +=
        Math.abs(group.total) >= Math.abs(n) ? group.total - sum + n : n - sum + group.total;
      group.total = sum;
    });
    const values = Array.from(groups, ([label, state]) => {
      const total = state.total + state.correction;
      return {
        label,
        total: Number.isFinite(total) ? total : null,
        count: state.count,
        numericCount: state.numericCount,
      };
    });
    return {
      kind: plan.kind,
      rowCount,
      included,
      elapsedMs: performance.now() - started,
      groups: values,
    };
  }

  let xBounds = plan.kind === 'density' ? plan.bounds?.[0] : plan.bounds;
  let yBounds = plan.kind === 'density' ? plan.bounds?.[1] : undefined;
  if (!xBounds || (plan.kind === 'density' && !yBounds)) {
    let xl = Infinity,
      xh = -Infinity,
      yl = Infinity,
      yh = -Infinity;
    // For a corrected or sampled type, find the exact bin range in a first pass. Pairs with a
    // missing coordinate still contribute that axis' extent, as in the hinted (profiled) path.
    await scan((row) => {
      const x = finiteNumber(row(plan.x));
      if (Number.isFinite(x)) {
        xl = Math.min(xl, x);
        xh = Math.max(xh, x);
      }
      if (plan.kind === 'density') {
        const y = finiteNumber(row(plan.y));
        if (Number.isFinite(y)) {
          yl = Math.min(yl, y);
          yh = Math.max(yh, y);
        }
      }
    });
    xBounds = [xl, xh];
    yBounds = [yl, yh];
  }
  const x = binAxis(...xBounds, plan.kind === 'density' ? DENSITY_BINS : HISTOGRAM_BINS);
  const y = plan.kind === 'density' ? binAxis(...yBounds!, DENSITY_BINS) : undefined;
  const counts = new Float64Array(x.bins * (y?.bins ?? 1));
  await scan((row) => {
    rowCount++;
    const px = finiteNumber(row(plan.x));
    if (!Number.isFinite(px)) return;
    let i = bucket(px, x);
    if (plan.kind === 'density') {
      const py = finiteNumber(row(plan.y));
      if (!Number.isFinite(py)) return;
      i += bucket(py, y!) * x.bins;
    }
    counts[i]!++;
    included++;
  });
  const summary = { rowCount, included, elapsedMs: performance.now() - started, counts, x };
  return y ? { ...summary, kind: 'density', y } : { ...summary, kind: 'histogram' };
}
