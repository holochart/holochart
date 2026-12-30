/** Pure grid-placement metadata for a subplot family. @experimental */
export interface SubplotModule {
  readonly type: string;
  readonly kind: 'cartesian' | 'domain' | 'container';
  /** Layout container prefix, e.g. scene, polar, geo or a plugin's name. */
  readonly layoutKey?: string;
  /** Trace reference attribute, e.g. scene, subplot or geo. */
  readonly traceKey?: string;
}

/** Subplot families available to makeSubplots. Rendering modules are registered separately. @experimental */
export interface SubplotRegistry {
  get(type: string): Readonly<SubplotModule> | undefined;
  names(): readonly string[];
  register(module: SubplotModule): () => void;
}

const modules = new Map<string, Readonly<SubplotModule>>();
function add(module: SubplotModule): Readonly<SubplotModule> {
  const name = /^[a-z][a-z0-9_-]*$/;
  const { type, kind, layoutKey = '', traceKey = '' } = module;
  if (!name.test(type)) throw new TypeError(`Invalid subplot type: ${type}`);
  if (modules.has(type)) throw new Error(`Subplot already registered: ${type}`);
  if (!['cartesian', 'domain', 'container'].includes(kind)) {
    throw new TypeError(`Invalid subplot kind: ${kind}`);
  }
  if (kind === 'container') {
    if (!name.test(layoutKey) || !name.test(traceKey)) {
      throw new TypeError(`Subplot ${type} needs layoutKey and traceKey`);
    }
    if (
      /^(?:[xy]axis\d*|annotations)$/.test(layoutKey) ||
      ['type', 'domain', 'xaxis', 'yaxis'].includes(traceKey)
    ) {
      throw new TypeError(`Subplot ${type} uses a reserved layout or trace key`);
    }
  }
  const definition = Object.freeze({ ...module });
  modules.set(definition.type, definition);
  return definition;
}
add({ type: 'xy', kind: 'cartesian' });
add({ type: 'domain', kind: 'domain' });
for (const type of ['scene', 'polar', 'ternary', 'smith', 'geo']) {
  const own = type === 'scene' || type === 'geo';
  add({ type, kind: 'container', layoutKey: type, traceKey: own ? type : 'subplot' });
}

/** Shared placement registry; plugins register their family before building a grid. @experimental */
export const subplots: SubplotRegistry = {
  get: (type) => modules.get(type),
  names: () => [...modules.keys()],
  register(module) {
    const definition = add(module);
    return () => {
      if (modules.get(definition.type) === definition) modules.delete(definition.type);
    };
  },
};
