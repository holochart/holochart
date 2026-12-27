/**
 * Value-based category orders (plan E3.6): `categoryorder: '<aggregate> ascending|descending'`
 * with `total`, `sum`, `min`, `max`, `mean`, `median` or `geometric mean`. The runtime sorts by
 * them (`pipeline/axis-sort.ts`), once calc has run.
 */
/** The aggregates of the value-based `categoryorder`s. @internal */
export type CategoryAggregate =
  'total' | 'sum' | 'min' | 'max' | 'mean' | 'median' | 'geometric mean';

const AGGREGATES: ReadonlySet<string> = new Set([
  'total',
  'sum',
  'min',
  'max',
  'mean',
  'median',
  'geometric mean',
]);

/** A value-based `categoryorder`, split into its aggregate and direction. @internal */
export interface ValueCategoryOrder {
  readonly aggregate: CategoryAggregate;
  readonly descending: boolean;
}

/**
 * Parse a value-based `categoryorder` (`'total descending'`, `'median ascending'`, …); `undefined`
 * for every other order (`trace`, `array`, `category …`) or a missing one.
 * @internal
 */
export function valueCategoryOrder(order: string | undefined): ValueCategoryOrder | undefined {
  if (order === undefined) return undefined;
  const separator = order.lastIndexOf(' ');
  const aggregate = order.slice(0, separator);
  const direction = order.slice(separator + 1);
  if (!AGGREGATES.has(aggregate)) return undefined;
  if (direction !== 'ascending' && direction !== 'descending') return undefined;
  return { aggregate: aggregate as CategoryAggregate, descending: direction === 'descending' };
}

/**
 * One trace's contribution to a value-based order: per point, the index of its category in the
 * axis' category list and the value to aggregate (index-aligned). Points whose index is not a
 * valid category (NaN, negative, fractional or past the end) or whose value is not finite are
 * skipped.
 * @internal
 */
export interface CategorySamples {
  readonly index: ArrayLike<number>;
  readonly value: ArrayLike<number>;
}
