/**
 * `@mk7s/holochart/graph` (ADR-029): the full bundle's main entry does not register the graph
 * package; this entry does. Vitest isolates modules per file, so the shared registry here is
 * fresh, and the two entries are imported in the order an app imports them.
 */
import { tracePackage } from '@mk7s/holochart-core';
import { beforeAll, describe, expect, it } from 'vitest';

describe('@mk7s/holochart/graph', () => {
  let Holochart: typeof import('./index.ts');
  let graph: typeof import('./graph.ts');
  let pkg: typeof import('@mk7s/holochart-traces-graph');
  let mainTraces: { scatter: unknown; graph: unknown; graph3d: unknown };
  let traceKinds: string[];
  let missing: ReturnType<typeof Holochart.validate>[number] | undefined;

  // Bound the expensive source imports here, not in the individual assertions. Capture the
  // main-only registry before the add-on mutates it so shuffled runs retain the same coverage.
  beforeAll(async () => {
    Holochart = await import('./index.ts');
    mainTraces = {
      scatter: Holochart.registry.getTrace('scatter'),
      graph: Holochart.registry.getTrace('graph'),
      graph3d: Holochart.registry.getTrace('graph3d'),
    };
    traceKinds = Holochart.registry.list().traces.map(({ type }) => type);
    [missing] = Holochart.validate([{ type: 'graph' }], {}, Holochart.registry.core);
    graph = await import('./graph.ts');
    pkg = await import('@mk7s/holochart-traces-graph');
  }, 120_000);

  it('the main entry alone leaves the graph package out', () => {
    expect(mainTraces.scatter).toBeDefined();
    expect(mainTraces.graph).toBeUndefined();
    expect(mainTraces.graph3d).toBeUndefined();
    expect(traceKinds).not.toContain('graph');
    expect(traceKinds).not.toContain('graph3d');
    expect(Holochart).not.toHaveProperty('tracesGraph');
    expect(Holochart).not.toHaveProperty('graph');
    expect(missing?.code).toBe('unknown-trace-type');
    expect(missing?.message).toContain("import '@mk7s/holochart/graph'");
  });

  it('registers every module of the graph package into the shared registry', () => {
    expect(graph.tracesGraph.length).toBeGreaterThan(0);
    const registered = new Set<unknown>([
      ...Holochart.registry.list().traces.map((t) => Holochart.registry.getTrace(t.type)),
      ...Holochart.registry.components(),
    ]);
    for (const module of [...graph.tracesGraph, ...graph.tracesGraph3d]) {
      expect(registered.has(module)).toBe(true);
    }
    expect(Holochart.registry.getTrace('graph')).toBe(graph.graph);
    // `graph3d` is drawn in the full bundle's own 3D scene.
    expect(Holochart.registry.getTrace('graph3d')).toBe(graph.graph3d);
    expect(graph.tracesGraph).not.toContain(graph.graph3d);
    expect(graph.tracesGraph3d).toContain(Holochart.sceneComponent);
    expect(Holochart.validate([{ type: 'graph3d' }], {}, Holochart.registry.core)).toEqual([]);
    expect(Holochart.validate([{ type: 'graph' }], {}, Holochart.registry.core)).toEqual([]);
    // The built-ins are still there, and still the full bundle's own.
    expect(Holochart.registry.getTrace('scatter')).toBe(Holochart.extrudedScatter);
  });

  it("re-exports the graph package, and core knows its trace types' package", () => {
    expect(Object.keys(graph).sort()).toEqual(Object.keys(pkg).sort());
    for (const [name, value] of Object.entries(pkg)) {
      expect((graph as Record<string, unknown>)[name], name).toBe(value);
    }
    const types: string[] = [];
    for (const module of [...graph.tracesGraph, ...graph.tracesGraph3d]) {
      // `Registrable` covers components too; only trace modules have a type in core's table.
      if (!('calc' in module) || typeof module.type !== 'string') continue;
      types.push(module.type);
      expect(tracePackage(module.type), module.type).toBe('@mk7s/holochart-traces-graph');
      // The module is exported under its type name, which is what the hint tells users to import.
      expect(graph).toHaveProperty(module.type);
    }
    expect(types).toContain('graph');
    expect(types).toContain('graph3d');
  });
});
