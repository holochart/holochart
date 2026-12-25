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
  if (!name.test(module.type)) throw new TypeError(`Invalid subplot type: ${module.type}`);
  if (modules.has(module.type)) throw new Error(`Subplot already registered: ${module.type}`);
  if (!['cartesian', 'domain', 'container'].includes(module.kind)) {
    throw new TypeError(`Invalid subplot kind: ${module.kind}`);
  }
  if (
    module.kind === 'container' &&
    (!name.test(module.layoutKey ?? '') || !name.test(module.traceKey ?? ''))
  ) {
    throw new TypeError(`Subplot ${module.type} needs layoutKey and traceKey`);
  }
  if (
    module.kind === 'container' &&
    (/^(?:[xy]axis\d*|annotations)$/.test(module.layoutKey!) ||
      ['type', 'domain', 'xaxis', 'yaxis'].includes(module.traceKey!))
  ) {
    throw new TypeError(`Subplot ${module.type} uses a reserved layout or trace key`);
  }
  const definition = Object.freeze({ ...module });
  modules.set(definition.type, definition);
  return definition;
}
add({ type: 'xy', kind: 'cartesian' });
add({ type: 'domain', kind: 'domain' });
add({ type: 'scene', kind: 'container', layoutKey: 'scene', traceKey: 'scene' });
add({ type: 'polar', kind: 'container', layoutKey: 'polar', traceKey: 'subplot' });
add({ type: 'ternary', kind: 'container', layoutKey: 'ternary', traceKey: 'subplot' });
add({ type: 'geo', kind: 'container', layoutKey: 'geo', traceKey: 'geo' });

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
