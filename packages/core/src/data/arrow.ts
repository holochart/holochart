/** The public subset of an Apache Arrow vector used by figure datasets. */
export interface ArrowDatasetVector {
  readonly length: number;
  readonly nullCount: number;
  readonly type: { readonly typeId: number; readonly precision?: number };
  get(index: number): unknown;
  toArray(): ArrayLike<unknown>;
}

/** A decoded Apache Arrow JS table, including query results from DuckDB-Wasm. */
export interface ArrowDataset {
  readonly numRows: number;
  readonly schema: { readonly fields: readonly { readonly name: string }[] };
  getChild(name: string): ArrowDatasetVector | null | undefined;
}

export function isArrowDataset(value: unknown): value is ArrowDataset {
  if (typeof value !== 'object' || value === null) return false;
  const { numRows, schema, getChild } = value as Partial<ArrowDataset>;
  return (
    Number.isSafeInteger(numRows) && typeof getChild === 'function' && Array.isArray(schema?.fields)
  );
}

type Column = ArrayLike<unknown>;
const columns = new WeakMap<ArrowDataset, { revision: unknown; byName: Map<string, Column> }>();

/** Read only the requested column. Share the projection across traces, validation and defaults. */
export function arrowColumn(
  table: ArrowDataset,
  name: string,
  revision: unknown,
): Column | undefined {
  let cache = columns.get(table);
  if (!cache || !Object.is(cache.revision, revision)) {
    cache = { revision, byName: new Map() };
    columns.set(table, cache);
  }
  const cached = cache.byName.get(name);
  if (cached) return cached;

  let result: Column;
  try {
    const vector = table.getChild(name);
    if (!vector || vector.length !== table.numRows) return undefined;
    const { typeId, precision } = vector.type;
    // Arrow's Type.Int = 2, Type.Float = 3 and Precision.HALF = 0. Vector.toArray() is a
    // zero-copy slice for a single primitive chunk and a typed concatenation for multiple chunks.
    // Do not use it for nullable vectors or encoded values (e.g. Float16's Uint16 bit patterns).
    if (vector.nullCount === 0 && (typeId === 2 || (typeId === 3 && precision !== 0))) {
      const values = vector.toArray();
      if (
        values.length === vector.length &&
        ArrayBuffer.isView(values) &&
        !(values instanceof DataView)
      ) {
        // The chart's numeric arrays cannot mix Number and BigInt (e.g. in TypedArray#set).
        const numeric =
          values instanceof BigInt64Array || values instanceof BigUint64Array
            ? Float64Array.from(values as ArrayLike<bigint>, Number)
            : values;
        cache.byName.set(name, numeric);
        return numeric;
      }
    }
    // `get` observes the validity bitmap and decodes dictionary, bit-packed and temporal values.
    result = Array.from({ length: vector.length }, (_, i) => {
      const value = vector.get(i);
      return typeof value === 'bigint' ? Number(value) : value;
    });
  } catch {
    return undefined;
  }
  cache.byName.set(name, result);
  return result;
}

/** Project live Arrow tables to ordinary columns only when saving a portable JSON figure. */
export function arrowColumns(table: ArrowDataset, revision: unknown): Record<string, unknown> {
  return Object.fromEntries(
    table.schema.fields.map(({ name }) => [name, arrowColumn(table, name, revision)]),
  );
}
