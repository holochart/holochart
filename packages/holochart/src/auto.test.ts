import { supplyDefaults, type AnyFigure } from '@mk7s/holochart-core';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/** A page of its own: the entry registers with the shared registry. */
async function page() {
  vi.resetModules();
  const auto = await import('./auto.ts');
  const { registry } = auto;
  return {
    auto,
    registry,
    types: () => registry.list().traces.map((t) => t.type),
    load: (figure: AnyFigure) => registry.onDemand!.forFigure(registry, figure),
  };
}

const line = { type: 'scatter', y: [1, 3, 2] };

describe('@mk7s/holochart/auto', () => {
  let app: Awaited<ReturnType<typeof page>>;
  beforeEach(async () => {
    app = await page();
  });

  it('starts with no trace type and loads the ones of the figure', async () => {
    expect(app.types()).toEqual([]);
    await app.load({ data: [line, { type: 'bar', y: [1] }] });
    expect(app.types().sort()).toEqual(['bar', 'scatter']);
    // Nothing left to fetch: the next figure draws without a wait.
    expect(app.load({ data: [line] })).toBeUndefined();
  });

  it('reads a trace without a type and a GL alias as scatter, and ignores unknown types', async () => {
    await app.load({ data: [{ y: [1] }, { type: 'scattergl', y: [1] }, { type: 'nope' }] });
    expect(app.types()).toEqual(['scatter']);
    expect(app.load({ data: [{ type: 'toString' }] })).toBeUndefined();
  });

  it('brings a layout attribute’s trace type, so the attribute is known', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const figure = { data: [line], layout: { barmode: 'stack', scene2: {} } };
    await app.load(figure);
    expect(app.types().sort()).toEqual(['bar', 'scatter', 'scatter3d']);
    expect(supplyDefaults(figure, app.registry.core).issues).toEqual([]);
    expect(warn).not.toHaveBeenCalled();
  });

  it('doesn’t fetch another type for an attribute the figure’s own types have', async () => {
    await app.load({
      data: [{ type: 'histogram', x: [1, 2] }],
      layout: { barmode: 'overlay', coloraxis: {} },
    });
    expect(app.types()).toEqual(['histogram']);
  });

  it('preloads types and parts by name', async () => {
    await app.auto.preload(['pie', 'legend']);
    expect(app.types()).toEqual(['pie']);
    expect(app.registry.getComponent('legend')).toBeDefined();
    expect(app.registry.getComponent('shapes')).toBeUndefined();
  });
});

it('knows every trace type and layout attribute but the tile maps’', async () => {
  const { auto, registry, types } = await page();
  await auto.preload();
  const [full] = await Promise.all([
    import('./index.ts'),
    import('./geo.ts'),
    import('./graph.ts'),
    import('./decisiontree.ts'),
    import('./distributions.ts'),
  ]);
  const { AUTO_TRACES, LAYOUT_OWNERS } = await import('./on-demand/traces.ts');
  // Same registry, so importing everything else adds nothing.
  expect(full.registry).toBe(registry);
  expect(types().sort()).toEqual([...AUTO_TRACES].sort());

  const { core } = registry;
  const keys = types().flatMap((t) => Object.keys(core.getModule(t)?.layoutSchema ?? {}));
  expect(Object.keys(LAYOUT_OWNERS).sort()).toEqual([...new Set([...keys, 'scene'])].sort());
  for (const [key, type] of Object.entries(LAYOUT_OWNERS)) {
    if (key !== 'scene') expect(core.getModule(type)?.layoutSchema, key).toHaveProperty(key);
  }
});
