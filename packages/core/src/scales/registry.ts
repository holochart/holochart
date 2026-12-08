import { numericBuiltins } from './numeric-builtins.ts';

/** Tick request for a registered numeric scale, in data units. @experimental */
export interface ScaleTickContext {
  readonly range: readonly [number, number];
  readonly length: number;
  readonly count: number;
}

/** Pure numeric mapping into the linear coordinates stored in GPU buffers. @experimental */
export interface NumericScaleModule {
  readonly type: string;
  /** Strictly increasing mapping; return NaN for values outside the domain. */
  forward(value: number): number;
  inverse(linear: number): number;
  /** Major tick values in data units. */
  ticks(context: ScaleTickContext): readonly number[];
  /** Optional bulk preparation of GPU coordinates; both buffers are private to the scale call. */
  linearize?(values: Float64Array, output: Float64Array): void;
}

/** Numeric axis plugins. Existing scales retain their mappings after a plugin is removed. @experimental */
export interface ScaleRegistry {
  has(type: unknown): type is string;
  get(type: string): Readonly<NumericScaleModule> | undefined;
  names(): readonly string[];
  /** Register a unique name; the returned function unregisters that definition. */
  register(module: NumericScaleModule): () => void;
}

const NATIVE = ['linear', 'log', 'date', 'category', 'multicategory'];
function createScaleRegistry(): ScaleRegistry {
  const modules = new Map<string, Readonly<NumericScaleModule>>();

  function add(module: NumericScaleModule): Readonly<NumericScaleModule> {
    if (!/^[a-z][a-z0-9_-]*$/.test(module.type) || NATIVE.includes(module.type)) {
      throw new TypeError(`Invalid or reserved scale type: ${module.type}`);
    }
    if (modules.has(module.type)) throw new Error(`Scale already registered: ${module.type}`);
    for (const key of ['forward', 'inverse', 'ticks'] as const) {
      if (typeof module[key] !== 'function')
        throw new TypeError(`Scale ${module.type} needs ${key}`);
    }
    if (module.linearize !== undefined && typeof module.linearize !== 'function') {
      throw new TypeError(`Scale ${module.type} linearize must be a function`);
    }
    const definition = Object.freeze({
      type: module.type,
      forward: module.forward.bind(module),
      inverse: module.inverse.bind(module),
      ticks: module.ticks.bind(module),
      ...(module.linearize ? { linearize: module.linearize.bind(module) } : {}),
    });
    modules.set(module.type, definition);
    return definition;
  }

  for (const definition of numericBuiltins) add(definition);

  return {
    has: (type): type is string =>
      typeof type === 'string' && (NATIVE.includes(type) || modules.has(type)),
    get: (type) => modules.get(type),
    names: () => [...NATIVE, ...modules.keys()],
    register(module) {
      const definition = add(module);
      return () => {
        if (modules.get(definition.type) === definition) modules.delete(definition.type);
      };
    },
  };
}
/** Shared axis-scale registry; register plugins before creating a figure. @experimental */
export const scales: ScaleRegistry = /* @__PURE__ */ createScaleRegistry();
