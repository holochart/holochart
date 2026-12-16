import type { AsyncDuckDBConnection } from '@duckdb/duckdb-wasm';
import {
  binAxis,
  DENSITY_BINS,
  HISTOGRAM_BINS,
  MAX_GROUPS,
  MAX_GROUP_LABEL,
  groupLimit,
  type AggregatePlan,
  type AggregateResult,
  type BinAxis,
  type Group,
} from './aggregate.ts';

export function quoteIdentifier(value: string): string {
  return '"' + value.replaceAll('"', '""') + '"';
}

/** Constants come only from validated finite numbers computed from the source columns. */
function constant(value: number): string {
  if (!Number.isFinite(value)) throw new Error('The numeric range is too wide to bin.');
  return value.toString();
}

function bucketSql(col: string, axis: BinAxis): string {
  if (axis.bins === 1) return '0::INTEGER';
  const [lo, hi] = axis.extent;
  return `least(${axis.bins - 1}, greatest(0, floor(((${col} - (${constant(lo)})) / ${constant(hi - lo)}) * ${axis.bins})))::INTEGER`;
}

function sqlCount(value: unknown): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid aggregate row count.');
  return n;
}

/** DuckDB reads only the selected columns. No full result set or source rows cross the worker. */
export async function queryAggregates(
  conn: Pick<AsyncDuckDBConnection, 'query'>,
  relation: string,
  plan: AggregatePlan,
  signal: AbortSignal,
): Promise<AggregateResult> {
  const schema = await conn.query(`SELECT * FROM ${relation} LIMIT 0`);
  const counts = await conn.query(`SELECT count(*) AS total_rows FROM ${relation}`);
  const rowCount = sqlCount(counts.getChild('total_rows')?.get(0));
  const field = (index: number) => {
    const out = schema.schema.fields[index];
    if (!out) throw new Error('The selected column is missing from this file.');
    return out;
  };
  const numeric = (index: number) => {
    const col = field(index);
    const identifier = quoteIdentifier(col.name);
    // Integers, floats and decimals from the physical Parquet schema take the fast cast.
    if ([2, 3, 7].includes(col.type.typeId)) return `TRY_CAST(${identifier} AS DOUBLE)`;
    const text = `trim(CAST(${identifier} AS VARCHAR))`;
    return `CASE WHEN regexp_full_match(${text}, '[+-]?([0-9]+([.][0-9]*)?|[.][0-9]+)([eE][+-]?[0-9]+)?') THEN TRY_CAST(${text} AS DOUBLE) END`;
  };
  signal.throwIfAborted();
  if (plan.kind === 'category') {
    const label = `CAST(${quoteIdentifier(field(plan.x).name)} AS VARCHAR)`;
    // The fixed-size cardinality sketch guards the exact group-by against huge label sets.
    // It only rejects clearly oversized input. The final group count is always checked exactly.
    const sketch = await conn.query(
      `SELECT approx_count_distinct(${label}) AS distinct_labels FROM ${relation}`,
    );
    if (sqlCount(sketch.getChild('distinct_labels')?.get(0)) > MAX_GROUPS * 2) throw groupLimit();
    signal.throwIfAborted();
    const value = plan.y === undefined ? 'NULL::DOUBLE' : numeric(plan.y);
    const data = await conn.query(`
      SELECT label, count(*) AS n,
        count(*) FILTER (WHERE isfinite(v)) AS valid,
        coalesce(fsum(v) FILTER (WHERE isfinite(v)), 0) AS total
      FROM (SELECT ${label} AS label, ${value} AS v FROM ${relation}) AS raw
      WHERE label IS NOT NULL AND trim(label) <> ''
      GROUP BY label LIMIT ${MAX_GROUPS + 1}`);
    if (data.numRows > MAX_GROUPS) throw groupLimit();
    const labels = data.getChild('label'),
      n = data.getChild('n');
    const valid = data.getChild('valid'),
      totals = data.getChild('total');
    let included = 0;
    const groups: Group[] = [];
    for (let i = 0; i < data.numRows; i++) {
      const label = String(labels?.get(i));
      if (label.length > MAX_GROUP_LABEL)
        throw new Error('Category labels must be at most 256 characters for full-file charts.');
      const total = Number(totals?.get(i));
      const count = sqlCount(n?.get(i));
      included += count;
      groups.push({
        label,
        count,
        numericCount: sqlCount(valid?.get(i)),
        total: Number.isFinite(total) ? total : null,
      });
    }
    return { kind: plan.kind, groups, included, rowCount, elapsedMs: 0 };
  }
  const pair = plan.kind === 'density';
  const values = `SELECT ${numeric(plan.x)} AS xv${pair ? `, ${numeric(plan.y)} AS yv` : ''} FROM ${relation}`;
  let bx = pair ? plan.bounds?.[0] : plan.bounds;
  let by = pair ? plan.bounds?.[1] : undefined;
  if (!bx || (pair && !by)) {
    const bounds = await conn.query(`
      SELECT min(xv) FILTER (WHERE isfinite(xv)) AS xl, max(xv) FILTER (WHERE isfinite(xv)) AS xh
      ${pair ? ', min(yv) FILTER (WHERE isfinite(yv)) AS yl, max(yv) FILTER (WHERE isfinite(yv)) AS yh' : ''}
      FROM (${values}) AS raw`);
    const get = (name: string) => Number(bounds.getChild(name)?.get(0) ?? NaN);
    bx = [get('xl'), get('xh')];
    if (pair) by = [get('yl'), get('yh')];
  }
  const x = binAxis(...bx, pair ? DENSITY_BINS : HISTOGRAM_BINS);
  const y = by ? binAxis(...by, DENSITY_BINS) : undefined;
  signal.throwIfAborted();
  const result = await conn.query(`
    SELECT bin_x${y ? ', bin_y' : ''}, count(*) AS n FROM (
      SELECT ${bucketSql('xv', x)} AS bin_x${y ? `, ${bucketSql('yv', y)} AS bin_y` : ''}
      FROM (${values}) AS raw WHERE isfinite(xv)${y ? ' AND isfinite(yv)' : ''}
    ) AS bins GROUP BY bin_x${y ? ', bin_y' : ''}`);
  const grid = new Float64Array(x.bins * (y?.bins ?? 1));
  const ix = result.getChild('bin_x'),
    iy = result.getChild('bin_y'),
    n = result.getChild('n');
  let included = 0;
  for (let i = 0; i < result.numRows; i++) {
    const count = sqlCount(n?.get(i));
    const bin = sqlCount(ix?.get(i)) + (y ? sqlCount(iy?.get(i)) * x.bins : 0);
    if (bin >= grid.length) throw new Error('Invalid aggregate bin index.');
    grid[bin] = count;
    included += count;
  }
  const summary = { x, rowCount, included, counts: grid, elapsedMs: 0 };
  return y ? { ...summary, kind: 'density', y } : { ...summary, kind: 'histogram' };
}
