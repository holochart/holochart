import { registry, type ChartRegistry, type Registrable } from '@mk7s/holochart-runtime';

export function registerMissing(target: ChartRegistry, modules: readonly Registrable[]): void {
  for (const module of modules) {
    if ('type' in module && target.getTrace(module.type)) continue;
    if ('name' in module && target.getComponent(module.name)) continue;
    target.register(module);
  }
}

export function installFamily(modules: readonly Registrable[], api: object): void {
  const { Holochart: hc } = globalThis as unknown as { Holochart: Record<string, unknown> };
  registerMissing(registry, modules);
  for (const [name, value] of Object.entries(api))
    if (!(name in hc)) Object.defineProperty(hc, name, { value, enumerable: true });
}
