import { registry, type ChartRegistry, type Registrable } from '@mk7s/holochart-runtime';

export function registerMissing(target: ChartRegistry, modules: readonly Registrable[]): void {
  for (const module of modules) {
    if ('type' in module && target.getTrace(module.type)) continue;
    if ('name' in module && target.getComponent(module.name)) continue;
    target.register(module);
  }
}

/** The chart families the main script loads on demand (`family-loader.ts`). */
export type ClassicFamily =
  | 'stats'
  | 'sci'
  | 'carpet'
  | 'contourcarpet'
  | 'smith'
  | 'hier'
  | 'finance'
  | 'express'
  | 'graph'
  | 'graph3d'
  | 'map';

/**
 * Register a family script's traces, put its exports on the global and tell the main script's
 * loader it is here, so a page or notebook that inlines the script never fetches it again.
 */
export function installFamily(
  family: ClassicFamily,
  modules: readonly Registrable[],
  api: object,
): void {
  const { Holochart: hc } = globalThis as unknown as {
    Holochart: Record<string, unknown> & {
      __iife?: {
        provideFamily?: (family: ClassicFamily, pack: { modules: readonly Registrable[] }) => void;
      };
    };
  };
  registerMissing(registry, modules);
  for (const [name, value] of Object.entries(api))
    if (!(name in hc)) Object.defineProperty(hc, name, { value, enumerable: true });
  hc.__iife?.provideFamily?.(family, { modules });
}
