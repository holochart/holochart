/**
 * Ternary charts (CHART-3): `scatterTernary` and `lineTernary`, px's `scatter_ternary` and
 * `line_ternary`: one `scatterternary` trace per group on one `ternary` subplot, whose axes are
 * titled with the columns' labels.
 */
import { prepare, type Args } from '../core/args.ts';
import { expressFunction } from '../core/render.ts';
import type { DataInput } from '../data/table.ts';
import type {
  AnimationFrameOptions,
  ColumnRef,
  CommonOptions,
  ContinuousColorOptions,
  DiscreteColorOptions,
  ExpressFigure,
  HoverOptions,
  LineDashOptions,
  SymbolOptions,
} from '../options.ts';
import { buildSubplotLine, buildSubplotScatter } from './polar.ts';

/**
 * Options every ternary function takes.
 *
 * @example
 * ```ts
 * const columns: TernaryOptions = { a: 'clay', b: 'sand', c: 'silt', color: 'texture' };
 * ```
 */
export interface TernaryOptions
  extends CommonOptions, DiscreteColorOptions, HoverOptions, AnimationFrameOptions, SymbolOptions {
  /** Column of the component at the top corner. */
  readonly a?: ColumnRef;
  /** Column of the component at the bottom left corner. */
  readonly b?: ColumnRef;
  /** Column of the component at the bottom right corner. */
  readonly c?: ColumnRef;
  /** Column of text drawn at the points. */
  readonly text?: ColumnRef;
}

/**
 * Options of {@link scatterTernary}: px.scatter_ternary's arguments in camelCase.
 *
 * @example
 * ```ts
 * const options: ScatterTernaryOptions = { a: 'clay', b: 'sand', c: 'silt', size: 'depth' };
 * ```
 */
export interface ScatterTernaryOptions extends TernaryOptions, ContinuousColorOptions {
  /** Column of marker sizes (area-proportional, the largest `sizeMax` px across). */
  readonly size?: ColumnRef;
  /** Diameter of the largest marker with `size`, in px. Default 20. */
  readonly sizeMax?: number;
  /** Marker opacity, 0–1. */
  readonly opacity?: number;
}

/**
 * Options of {@link lineTernary}: px.line_ternary's arguments in camelCase.
 *
 * @example
 * ```ts
 * const options: LineTernaryOptions = { a: 'SiO2', b: 'MgO', c: 'FeO', markers: true };
 * ```
 */
export interface LineTernaryOptions extends TernaryOptions, LineDashOptions {
  /** Column splitting lines within a color group. */
  readonly lineGroup?: ColumnRef;
  /** Show markers at the points. */
  readonly markers?: boolean;
  /** `line.shape`: `'linear'` (default) or `'spline'`. */
  readonly lineShape?: 'linear' | 'spline';
}

/** Title the axes with the labels of their columns (px's `configure_ternary_axes`). */
function titleAxes(args: Args, figure: ExpressFigure): ExpressFigure {
  const ternary = figure.layout['ternary'] as Record<string, unknown>;
  for (const k of ['a', 'b', 'c'] as const) {
    const column = args.cols[k];
    if (column !== undefined) ternary[`${k}axis`] = { title: { text: args.label(column) } };
  }
  return figure;
}

/**
 * A ternary scatter plot (`px.scatter_ternary`): one `scatterternary` trace (`mode: 'markers'`) per
 * group of `color` / `symbol` values and per frame, for three components with a constant sum.
 *
 * @example
 * ```ts
 * const figure = scatterTernary(soils, { a: 'clay', b: 'sand', c: 'silt', color: 'texture' });
 * ```
 */
export const scatterTernary = expressFunction<ScatterTernaryOptions>(
  (data: DataInput | null | undefined, options: ScatterTernaryOptions) => {
    const args = prepare('scatterTernary', data, options as Record<string, unknown>);
    return titleAxes(args, buildSubplotScatter(args, 'ternary', ['a', 'b', 'c']));
  },
);

/**
 * A ternary line chart (`px.line_ternary`): one `scatterternary` line per group of `color` /
 * `lineDash` / `symbol` / `lineGroup` values, in data order.
 *
 * @example
 * ```ts
 * const figure = lineTernary(melts, { a: 'SiO2', b: 'MgO', c: 'FeO', color: 'series' });
 * ```
 */
export const lineTernary = expressFunction<LineTernaryOptions>(
  (data: DataInput | null | undefined, options: LineTernaryOptions) => {
    const args = prepare('lineTernary', data, options as Record<string, unknown>);
    return titleAxes(args, buildSubplotLine(args, 'ternary', ['a', 'b', 'c']));
  },
);
