/**
 * `@mk7s/holochart/geo` (ADR-026): the full bundle's main entry does not register the geo
 * package; this entry does. Vitest isolates modules per file, so the shared registry here is
 * fresh, and the two entries are imported in the order an app imports them.
 */
import { tracePackage } from '@mk7s/holochart-core';
import { beforeAll, describe, expect, it } from 'vitest';

describe('@mk7s/holochart/geo', () => {
  let Holochart: typeof import('./index.ts');
  let geo: typeof import('./geo.ts');
  let pkg: typeof import('@mk7s/holochart-traces-geo');
  let mainTraces: { scatter: unknown; scattergeo: unknown };
  let traceKinds: string[];
  let missing: ReturnType<typeof Holochart.validate>[number] | undefined;

  // A cold source transform can outlast a normal test under parallel CI. Capture the registry
  // before the add-on mutates it so the assertions do not depend on test execution order.
  beforeAll(async () => {
    Holochart = await import('./index.ts');
    mainTraces = {
      scatter: Holochart.registry.getTrace('scatter'),
      scattergeo: Holochart.registry.getTrace('scattergeo'),
    };
    traceKinds = Holochart.registry.list().traces.map(({ type }) => type);
    [missing] = Holochart.validate([{ type: 'scattergeo' }], {}, Holochart.registry.core);
    geo = await import('./geo.ts');
    pkg = await import('@mk7s/holochart-traces-geo');
  }, 120_000);

  it('the main entry alone leaves the geo package out', () => {
    expect(mainTraces.scatter).toBeDefined();
    expect(mainTraces.scattergeo).toBeUndefined();
    expect(traceKinds).not.toContain('scattergeo');
    expect(Holochart).not.toHaveProperty('tracesGeo');
    expect(Holochart).not.toHaveProperty('scattergeo');
    expect(missing?.code).toBe('unknown-trace-type');
    expect(missing?.message).toContain("import '@mk7s/holochart/geo'");
  });

  it('registers every module of the geo package into the shared registry', () => {
    expect(geo.tracesGeo.length).toBeGreaterThan(0);
    const registered = new Set<unknown>([
      ...Holochart.registry.list().traces.map((t) => Holochart.registry.getTrace(t.type)),
      ...Holochart.registry.components(),
    ]);
    for (const module of geo.tracesGeo) expect(registered.has(module)).toBe(true);
    const scattergeo = Holochart.registry.getTrace('scattergeo');
    expect(scattergeo).toBeDefined();
    expect(scattergeo).toBe((geo as Record<string, unknown>)['scattergeo']);
    expect(Holochart.validate([{ type: 'scattergeo' }], {}, Holochart.registry.core)).toEqual([]);
    // The built-ins are still there, and still the full bundle's own.
    expect(Holochart.registry.getTrace('scatter')).toBe(Holochart.extrudedScatter);
  });

  it("re-exports the geo package, and core knows its trace types' package", () => {
    expect(Object.keys(geo).sort()).toEqual(Object.keys(pkg).sort());
    for (const [name, value] of Object.entries(pkg)) {
      expect((geo as Record<string, unknown>)[name], name).toBe(value);
    }
    const types: string[] = [];
    for (const module of geo.tracesGeo) {
      // The `geo` subplot component is registered alongside its traces.
      if (!('calc' in module) || typeof module.type !== 'string') continue;
      types.push(module.type);
      expect(tracePackage(module.type), module.type).toBe('@mk7s/holochart-traces-geo');
      // The module is exported under its type name, which is what the hint tells users to import.
      expect(geo).toHaveProperty(module.type);
    }
    expect(types).toContain('scattergeo');
  });
});
