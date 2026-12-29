/**
 * Builder functions for the attribute schema DSL (plan E1.1).
 *
 * Builders are thin: they tag an options object with its `valType` and carry inferred input/full
 * types as phantom parameters, so a declaration like
 *
 * ```ts
 * const marker = attr.object({
 *   size: attr.number({ dflt: 6, min: 0, arrayOk: true, editType: 'calc' }),
 *   symbol: attr.enumerated({ values: ['circle', 'square'], dflt: 'circle' }),
 * });
 * ```
 *
 * gives `InferInput<typeof marker>` = `{ size?: number | readonly number[] | TypedArray;
 * symbol?: 'circle' | 'square' }` without any hand-written types.
 */
import type {
  AnyFunction,
  AttrSpec,
  Children,
  ColorScale,
  DataArray,
  InferFull,
  InferInput,
  ItemsNode,
  NodeMeta,
  ObjectNode,
  PrimitiveValue,
  TypedArray,
} from './types.ts';
import type { StyleFunction } from '../style/types.ts';

type HasDflt<O> = O extends { dflt: infer D } ? (undefined extends D ? false : true) : false;
type Full<T, O> = HasDflt<O> extends true ? T : T | undefined;
type Extras<O> = O extends { extras: readonly (infer E)[] } ? E : never;
type NumArrayOk<T, O> = O extends { arrayOk: true } ? T | readonly T[] | TypedArray : T;
type ArrayOk<T, O> = O extends { arrayOk: true } ? T | readonly T[] : T;

/**
 * Per-point attributes also take a style function (E8.6), resolved to an array by the runtime.
 * `perPoint: false` marks arrays that are not per point, which take no function.
 */
type Accessor<T, O> = O extends { arrayOk: true }
  ? O extends { perPoint: false }
    ? never
    : StyleFunction<Exclude<T, readonly unknown[] | TypedArray>>
  : never;

/** Shorthand for an attribute whose input and full types are derived from options `O`. */
type Attr<T, O> = AttrSpec<T | Accessor<T, O>, Full<T, O>>;

/** Options for `number`, `integer` and `angle`. @experimental */
export interface NumberOptions extends NodeMeta {
  readonly dflt?: PrimitiveValue;
  readonly min?: number;
  readonly max?: number;
  /** Clamp out-of-range values instead of falling back to `dflt`. */
  readonly clamp?: boolean;
  readonly arrayOk?: boolean;
  /**
   * With `arrayOk`, whether the array holds one value per point of a trace, which also accepts a
   * style function. Default true; false for other arrays, such as an axis's label offsets.
   */
  readonly perPoint?: boolean;
  /** Non-numeric values accepted verbatim, e.g. `['auto']`. */
  readonly extras?: readonly PrimitiveValue[];
}

/** Options for `string`. @experimental */
export interface StringOptions extends NodeMeta {
  readonly dflt?: string;
  readonly arrayOk?: boolean;
  readonly noBlank?: boolean;
  /** Reject numbers instead of stringifying them. */
  readonly strict?: boolean;
  readonly values?: never;
}

/** Options for `boolean`. @experimental */
export interface BooleanOptions extends NodeMeta {
  readonly dflt?: boolean;
  readonly arrayOk?: boolean;
}

/** Options for `enumerated`. @experimental */
export interface EnumeratedOptions extends NodeMeta {
  readonly values: readonly PrimitiveValue[];
  readonly dflt?: PrimitiveValue;
  readonly arrayOk?: boolean;
  /** Also accept values this predicate approves (values registered at runtime). */
  readonly accepts?: (value: unknown) => boolean;
}

/** Options for `flaglist`. @experimental */
export interface FlaglistOptions extends NodeMeta {
  readonly flags: readonly string[];
  /** Values that stand alone and cannot be combined, e.g. `'none'`, `true`, `false`. */
  readonly extras?: readonly PrimitiveValue[];
  readonly dflt?: PrimitiveValue;
  readonly arrayOk?: boolean;
}

/** Options for `color`. @experimental */
export interface ColorOptions extends NodeMeta {
  readonly dflt?: string;
  readonly arrayOk?: boolean;
}

/** Options for `colorlist`. @experimental */
export interface ColorlistOptions extends NodeMeta {
  readonly dflt?: readonly string[];
}

/** Options for `colorscale`. @experimental */
export interface ColorscaleOptions extends NodeMeta {
  readonly dflt?: ColorScale;
}

/** Options for `subplotId`. @experimental */
export interface SubplotIdOptions extends NodeMeta {
  /** Base id such as `'x'`, `'y'`, `'scene'`. Ids match `/^base([2-9]|[1-9]\d+)?$/`. */
  readonly dflt: string;
  /** Whether a list of ids is accepted too, such as one per point. */
  readonly arrayOk?: boolean;
  /** Extra values accepted verbatim, e.g. `['free']` or `['paper']`. */
  readonly extras?: readonly PrimitiveValue[];
}

/** Options for `dataArray`. @experimental */
export type DataArrayOptions = NodeMeta;

/** Options for `infoArray`. @experimental */
export interface InfoArrayOptions extends NodeMeta {
  /** One spec applied to every item, or one spec per position. */
  readonly items: AttrSpec | readonly AttrSpec[];
  readonly dflt?: readonly unknown[];
  /** Allow a length different from `items` (a single `items` spec implies free length). */
  readonly freeLength?: boolean;
}

/** Options for `any`. @experimental */
export interface AnyOptions extends NodeMeta {
  readonly dflt?: unknown;
  readonly arrayOk?: boolean;
}

/** Options for `fn`. @experimental */
export type FunctionOptions = NodeMeta;

/** Options for `items`. @experimental */
export interface ItemsOptions extends NodeMeta {
  /** Singular item name; the template key `<itemName>defaults` applies to every item. */
  readonly itemName: string;
}

// Keep literal choices as ordered tuples in inferred declarations. TypeScript otherwise prints
// structurally identical unions in whichever order it first encountered their members.
type ChoiceOptions<A extends boolean> = A extends true ? { arrayOk: true } : { arrayOk?: false };
type Choice<T, A extends boolean, D extends boolean> = AttrSpec<
  ArrayOk<T, ChoiceOptions<A>> | Accessor<ArrayOk<T, ChoiceOptions<A>>, ChoiceOptions<A>>,
  ArrayOk<T, ChoiceOptions<A>> | (D extends true ? never : undefined)
>;
type HasArray<O> = O extends { arrayOk: true } ? true : false;
type AcceptsCustom<O> = O extends { accepts: (value: unknown) => boolean } ? true : false;
type EnumChoice<V extends readonly PrimitiveValue[], C extends boolean> =
  V[number] | (C extends true ? string & {} : never);
type FlagChoice<F extends readonly string[], E extends readonly PrimitiveValue[]> =
  F[number] | `${F[number]}+${string}` | E[number];
type ExtraChoices<O> = O extends { extras: infer E extends readonly PrimitiveValue[] } ? E : [];

/** An enumerated attribute whose declared values stay ordered in declarations. @internal */
export type EnumeratedAttrSpec<
  Values extends readonly PrimitiveValue[],
  PerPoint extends boolean,
  Defaulted extends boolean,
  Custom extends boolean,
> = Choice<EnumChoice<Values, Custom>, PerPoint, Defaulted>;

/** A flag-list attribute whose declared flags and extras stay ordered in declarations. @internal */
export type FlaglistAttrSpec<
  Flags extends readonly string[],
  Extra extends readonly PrimitiveValue[],
  PerPoint extends boolean,
  Defaulted extends boolean,
> = Choice<FlagChoice<Flags, Extra>, PerPoint, Defaulted>;

type SubplotValue<O> = O extends { dflt: infer D extends string } ? D | `${D}${number}` : string;
type InfoItems<O> = O extends { items: infer I }
  ? I extends readonly AttrSpec[]
    ? { -readonly [K in keyof I]: InferInput<I[K]> }
    : InferInput<I>[]
  : unknown[];
type InfoItemsFull<O> = O extends { items: infer I }
  ? I extends readonly AttrSpec[]
    ? { -readonly [K in keyof I]: Exclude<InferFull<I[K]>, undefined> }
    : Exclude<InferFull<I>, undefined>[]
  : unknown[];

/** Children added to every item of an `items` node so templates can target them. @experimental */
export interface TemplatedItemChildren extends Children {
  readonly name: AttrSpec<string, string | undefined>;
  readonly templateitemname: AttrSpec<string, string | undefined>;
}

function leaf<T>(valType: AttrSpec['valType'], opts: object | undefined): T {
  return { ...opts, kind: 'attr', valType } as T;
}

/**
 * A floating-point number.
 * Numeric strings are coerced to numbers. Out-of-range values fall back to `dflt` (or are clamped
 * with `clamp: true`).
 */
function number<const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<NumArrayOk<number, O> | Extras<O>, O> {
  return leaf('number', opts);
}

/** An integer. Non-integral numbers are rejected. */
function integer<const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<NumArrayOk<number, O> | Extras<O>, O> {
  return leaf('integer', opts);
}

/** A string. Numbers are stringified unless `strict: true`. */
function string<const O extends StringOptions = StringOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<ArrayOk<string, O>, O> {
  return leaf('string', opts);
}

/** A boolean. Only `true` and `false` are accepted. */
function boolean<const O extends BooleanOptions = BooleanOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<ArrayOk<boolean, O>, O> {
  return leaf('boolean', opts);
}

/** One of a fixed set of values. */
function enumerated<const O extends EnumeratedOptions>(
  opts: O,
): EnumeratedAttrSpec<O['values'], HasArray<O>, HasDflt<O>, AcceptsCustom<O>> {
  return leaf('enumerated', opts);
}

/** A `+`-joined combination of flags (`'lines+markers'`), or one of `extras` alone. */
function flaglist<const O extends FlaglistOptions>(
  opts: O,
): FlaglistAttrSpec<O['flags'], ExtraChoices<O>, HasArray<O>, HasDflt<O>> {
  return leaf('flaglist', opts);
}

/** Any CSS color. Stored in the full output as canonical `rgb()`/`rgba()`. */
function color<const O extends ColorOptions = ColorOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<ArrayOk<string, O>, O> {
  return leaf('color', opts);
}

/** A list of CSS colors (e.g. `colorway`). */
function colorlist<const O extends ColorlistOptions = ColorlistOptions & { dflt?: undefined }>(
  opts?: O,
): AttrSpec<readonly string[], Full<string[], O>> {
  return leaf('colorlist', opts);
}

/** A named colorscale or a list of `[position, color]` stops. */
function colorscale<const O extends ColorscaleOptions = ColorscaleOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<ColorScale, O> {
  return leaf('colorscale', opts);
}

/** An angle in degrees, normalized to [-180, 180). */
function angle<const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
  opts?: O,
): Attr<NumArrayOk<number, O> | Extras<O>, O> {
  return leaf('angle', opts);
}

/** A subplot reference such as `'x'`, `'x2'`, `'scene3'`. `'x1'` is normalized to `'x'`. */
function subplotId<const O extends SubplotIdOptions>(
  opts: O,
): Attr<ArrayOk<SubplotValue<O> | Extras<O>, O>, O> {
  return leaf('subplotid', opts);
}

/** A column of data (plain or typed array). Kept by reference, never copied. */
function dataArray<const O extends DataArrayOptions = DataArrayOptions>(
  opts?: O,
): AttrSpec<DataArray, DataArray | undefined> {
  return leaf('data_array', opts);
}

/** A fixed-shape array such as an axis `range` (`[min, max]`). */
function infoArray<const O extends InfoArrayOptions>(
  opts: O,
): AttrSpec<InfoItems<O>, Full<InfoItemsFull<O>, O>> {
  return leaf('info_array', opts);
}

/** Any value; only `undefined`/`null` mean unset. */
function any<const O extends AnyOptions = AnyOptions>(opts?: O): AttrSpec<unknown, unknown> {
  return leaf('any', opts);
}

/** A function (style accessor, callback). Non-serializable: dropped from `plot-schema.json` values. */
function fn<const O extends FunctionOptions = FunctionOptions>(
  opts?: O,
): AttrSpec<AnyFunction, AnyFunction | undefined> {
  return leaf('function', opts);
}

/** A nested container. */
function object<const C extends Children>(children: C, meta?: NodeMeta): ObjectNode<C> {
  return { ...meta, kind: 'object', children };
}

/**
 * A subplot container family: `xaxis` also matches `xaxis2`, `xaxis3`, … (plan E1.4).
 * @param subplot - Base subplot id for the family (`'x'` for `xaxis`).
 */
function subplotObject<const C extends Children>(
  subplot: string,
  children: C,
  meta?: NodeMeta,
): ObjectNode<C> {
  return { ...meta, kind: 'object', children, subplot };
}

/**
 * An array of objects (annotations, shapes, …). Every item automatically gets `name` and
 * `templateitemname` so it can be defined in, or linked to, a template (plan E1.5).
 */
function items<const C extends Children>(
  children: C,
  opts: ItemsOptions,
): ItemsNode<C & TemplatedItemChildren> {
  const { itemName, ...meta } = opts;
  const templated: TemplatedItemChildren = {
    name: string({
      editType: 'none',
      description: `Name of this ${itemName}, used to reference it from a template via \`templateitemname\`.`,
    }),
    templateitemname: string({
      editType: 'plot',
      description: `Name of a template ${itemName} to inherit from. If no template item matches, this ${itemName} is hidden (\`visible: false\`).`,
    }),
  };
  return {
    ...meta,
    kind: 'items',
    itemName,
    item: { kind: 'object', children: { ...children, ...templated } },
  };
}

/**
 * The builders of the schema DSL ({@link attr}), one per attribute type and container.
 * @experimental
 */
export interface AttrBuilders {
  /**
   * A floating-point number.
   * Numeric strings are coerced to numbers. Out-of-range values fall back to `dflt` (or are
   * clamped with `clamp: true`).
   */
  readonly number: <const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<NumArrayOk<number, O> | Extras<O>, O>;
  /** An integer. Non-integral numbers are rejected. */
  readonly integer: <const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<NumArrayOk<number, O> | Extras<O>, O>;
  /** A string. Numbers are stringified unless `strict: true`. */
  readonly string: <const O extends StringOptions = StringOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<ArrayOk<string, O>, O>;
  /** A boolean. Only `true` and `false` are accepted. */
  readonly boolean: <const O extends BooleanOptions = BooleanOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<ArrayOk<boolean, O>, O>;
  /** One of a fixed set of values. */
  readonly enumerated: <const O extends EnumeratedOptions>(
    opts: O,
  ) => EnumeratedAttrSpec<O['values'], HasArray<O>, HasDflt<O>, AcceptsCustom<O>>;
  /** A `+`-joined combination of flags (`'lines+markers'`), or one of `extras` alone. */
  readonly flaglist: <const O extends FlaglistOptions>(
    opts: O,
  ) => FlaglistAttrSpec<O['flags'], ExtraChoices<O>, HasArray<O>, HasDflt<O>>;
  /** Any CSS color. Stored in the full output as canonical `rgb()`/`rgba()`. */
  readonly color: <const O extends ColorOptions = ColorOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<ArrayOk<string, O>, O>;
  /** A list of CSS colors (e.g. `colorway`). */
  readonly colorlist: <const O extends ColorlistOptions = ColorlistOptions & { dflt?: undefined }>(
    opts?: O,
  ) => AttrSpec<readonly string[], Full<string[], O>>;
  /** A named colorscale or a list of `[position, color]` stops. */
  readonly colorscale: <
    const O extends ColorscaleOptions = ColorscaleOptions & { dflt?: undefined },
  >(
    opts?: O,
  ) => Attr<ColorScale, O>;
  /** An angle in degrees, normalized to [-180, 180). */
  readonly angle: <const O extends NumberOptions = NumberOptions & { dflt?: undefined }>(
    opts?: O,
  ) => Attr<NumArrayOk<number, O> | Extras<O>, O>;
  /** A subplot reference such as `'x'`, `'x2'`, `'scene3'`. `'x1'` is normalized to `'x'`. */
  readonly subplotId: <const O extends SubplotIdOptions>(
    opts: O,
  ) => Attr<ArrayOk<SubplotValue<O> | Extras<O>, O>, O>;
  /** A column of data (plain or typed array). Kept by reference, never copied. */
  readonly dataArray: <const O extends DataArrayOptions = DataArrayOptions>(
    opts?: O,
  ) => AttrSpec<DataArray, DataArray | undefined>;
  /** A fixed-shape array such as an axis `range` (`[min, max]`). */
  readonly infoArray: <const O extends InfoArrayOptions>(
    opts: O,
  ) => AttrSpec<InfoItems<O>, Full<InfoItemsFull<O>, O>>;
  /** Any value; only `undefined`/`null` mean unset. */
  readonly any: <const O extends AnyOptions = AnyOptions>(opts?: O) => AttrSpec<unknown, unknown>;
  /** A function (style accessor, callback). Dropped from `plot-schema.json` values. */
  readonly fn: <const O extends FunctionOptions = FunctionOptions>(
    opts?: O,
  ) => AttrSpec<AnyFunction, AnyFunction | undefined>;
  /** A nested container. */
  readonly object: <const C extends Children>(children: C, meta?: NodeMeta) => ObjectNode<C>;
  /**
   * A subplot container family: `xaxis` also matches `xaxis2`, `xaxis3`, … (plan E1.4).
   * `subplot` is the base subplot id of the family (`'x'` for `xaxis`).
   */
  readonly subplotObject: <const C extends Children>(
    subplot: string,
    children: C,
    meta?: NodeMeta,
  ) => ObjectNode<C>;
  /**
   * An array of objects (annotations, shapes, …). Every item automatically gets `name` and
   * `templateitemname` so it can be defined in, or linked to, a template (plan E1.5).
   */
  readonly items: <const C extends Children>(
    children: C,
    opts: ItemsOptions,
  ) => ItemsNode<C & TemplatedItemChildren>;
}

/**
 * The schema DSL. Each builder returns a plain, JSON-like object, so schemas can be inspected,
 * merged and serialized to `plot-schema.json`.
 * @experimental
 */
export const attr: AttrBuilders = {
  number,
  integer,
  string,
  boolean,
  enumerated,
  flaglist,
  color,
  colorlist,
  colorscale,
  angle,
  subplotId,
  dataArray,
  infoArray,
  any,
  fn,
  object,
  subplotObject,
  items,
};
