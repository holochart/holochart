import { createScale, supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createChartRegistry, type AxisInfo, type CalcContext } from '@mk7s/holochart-runtime';
import { afterEach, describe, expect, it } from 'vitest';
import { registerGraphLayout } from '../layout/index.ts';
import type { GraphCalc } from './calc.ts';
import { graph } from './index.ts';
import { clearPending } from './pending.ts';
import { forceRun, shownPart } from './shown.ts';

const registry = createChartRegistry().register(graph);

function build(input: Record<string, unknown>, hiddenlabels: readonly string[] = []): GraphCalc {
  const { fullData, fullLayout } = supplyDefaults(
    { data: [{ type: 'graph', ...input }], layout: { template: 'none', hiddenlabels } },
    registry.core,
    { onIssue: () => {} },
  );
  const type = 'linear';
  const axis = { scale: createScale({ type }), type, full: {} } as unknown as AxisInfo;
  const ctx: CalcContext = { fullLayout, index: 0, xaxis: axis, yaxis: axis };
  return graph.calc!(fullData[0] as FullTrace, ctx) as GraphCalc;
}

afterEach(clearPending);

// Groups p (0, 2, 5) and q (1, 4), and a node without a group (3).
const NODE = {
  label: ['a', 'b', 'c', 'd', 'e', 'f'],
  group: ['p', 'q', 'p', '', 'q', 'p'],
  value: [6, 5, 4, 3, 2, 1],
};
const LINK = { source: [0, 0, 2, 1, 2, 5], target: [1, 2, 5, 4, 3, 0] };
/** The same figure without group q. */
const ALONE = {
  node: { label: ['a', 'c', 'd', 'f'], group: ['p', 'p', '', 'p'], value: [6, 4, 3, 1] },
  link: { source: [0, 1, 1, 3], target: [1, 3, 2, 0] },
};
const KEPT = [0, 2, 3, 5];
const KEPT_LINKS = [1, 2, 4, 5];

describe('a hidden group and the layout', () => {
  it.each(['force', 'circular', 'grid', 'layered', 'arc', 'hive', 'tree', 'radial', 'dendrogram'])(
    '%s places the others as if the figure did not have it',
    (arrangement) => {
      const more = { arrangement, layered: { clusters: true }, worker: false };
      const some = build({ node: NODE, link: LINK, ...more }, ['q']);
      const alone = build({ ...ALONE, ...more });
      expect(Array.from(some.hidden)).toEqual([0, 1, 0, 0, 1, 0]);
      for (const c of ['x', 'y'] as const) {
        expect(KEPT.map((i) => some[c][i])).toEqual(Array.from(alone[c]));
        expect([some[c][1], some[c][4]]).toEqual([NaN, NaN]);
      }
      expect(KEPT_LINKS.map((k) => some.routes?.[k])).toEqual(
        alone.routes ? Array.from(alone.routes) : KEPT_LINKS.map(() => undefined),
      );
      expect([some.routes?.[0], some.routes?.[3]]).toEqual([undefined, undefined]);
      if (alone.secondary) {
        expect(KEPT_LINKS.map((k) => some.secondary![k])).toEqual(Array.from(alone.secondary));
      }
      if (alone.tree) {
        expect(KEPT.map((i) => some.tree!.children[i])).toEqual(Array.from(alone.tree.children));
      }
      expect(some.guides?.titles.map((t) => [t.text, t.x, t.y])).toEqual(
        alone.guides?.titles.map((t) => [t.text, t.x, t.y]),
      );
    },
  );

  it('frames keep the number of their group', () => {
    const more = { arrangement: 'layered', layered: { clusters: true } };
    const some = build({ node: NODE, link: LINK, ...more }, ['p']);
    expect(some.clusters!.map((c) => c.group)).toEqual([1]);
  });

  it('a hive of nodes without a group alone has them on an axis without a name', () => {
    const some = build({ node: NODE, link: LINK, arrangement: 'hive' }, ['p', 'q']);
    expect(Array.from(some.hidden)).toEqual([1, 1, 1, 0, 1, 1]);
    expect(Number.isFinite(some.x[3])).toBe(true);
    expect(some.guides!.titles).toEqual([]);
  });

  it('the children of a hidden node are roots, and it keeps its own parent', () => {
    const input = {
      arrangement: 'tree',
      labels: ['r', 'm', 's', 'l', 'k'],
      parents: ['', 'r', 'r', 'm', 'm'],
      node: { group: ['g', 'h', 'g', 'g', 'g'] },
      tree: { collapsed: [1] },
    };
    // `m` was folded: without it, its children show again.
    expect(Array.from(build(input).hidden)).toEqual([0, 0, 0, 1, 1]);
    const { tree, hidden, x, y } = build(input, ['h']);
    expect(Array.from(hidden)).toEqual([0, 1, 0, 0, 0]);
    expect(Array.from(tree!.parent)).toEqual([-1, 0, 0, -1, -1]);
    expect(Array.from(tree!.children)).toEqual([1, 0, 0, 0, 0]);
    // Where it unfolds from: its nearest ancestor that shows.
    expect([tree!.x[1], tree!.y[1]]).toEqual([x[0], y[0]]);
  });

  it('a custom layout is given every node, for options that name nodes by index', () => {
    let nodes = 0;
    const remove = registerGraphLayout('test-all-nodes', (g) => {
      nodes = g.nodes;
      return { x: new Float64Array(g.nodes), y: new Float64Array(g.nodes) };
    });
    const input = { node: NODE, link: LINK, arrangement: 'custom' };
    build({ ...input, custom: { name: 'test-all-nodes' } }, ['q']);
    remove();
    expect(nodes).toBe(6);
  });

  it('a timeline spans the nodes that show', () => {
    const node = { ...NODE, x: [1, 100, 2, 3, 200, 4] };
    const some = build({ node, link: LINK, arrangement: 'force' }, ['q']);
    expect(Array.from(some.x)).toEqual([1, NaN, 2, 3, NaN, 4]);
    const alone = build({ ...ALONE, node: { ...ALONE.node, x: [1, 2, 3, 4] } });
    expect(KEPT.map((i) => some.y[i])).toEqual(Array.from(alone.y));
  });

  it('hiding every group leaves nothing to draw', () => {
    const node = { group: ['p', 'q'] };
    const { calc } = { calc: build({ node, arrangement: 'force' }, ['p', 'q']) };
    expect(Array.from(calc.hidden)).toEqual([1, 1]);
    expect(shownPart(calc.model, calc.hiddenGroups)).toBeUndefined();
  });

  it('is waited for and stepped under the numbers of all nodes', () => {
    const input = { node: NODE, link: LINK, arrangement: 'force' };
    const { pending } = build({ ...input, worker: true }, ['q']);
    expect(pending!.graph.nodes).toBe(4);
    expect(Array.from(pending!.part!.nodes)).toEqual(KEPT);

    const calc = build(input, ['q']);
    const run = forceRun(calc.force!);
    const x = new Float64Array(6);
    const y = new Float64Array(6);
    run.simulation.pin(1, 9, 9);
    run.simulation.tick(run.ticks);
    const end = run.finish();
    expect(Array.from(end.x)).toEqual(Array.from(calc.x));
    run.simulation.pin(5, 40, 50);
    run.simulation.tick();
    expect([run.simulation.x[5], run.simulation.y[5]]).toEqual([40, 50]);
    run.simulation.unpin(5);
    run.simulation.reheat(0.5);
    expect(run.simulation.alpha).toBe(0.5);
    run.frame(x, y);
    expect([x[1], y[4]]).toEqual([NaN, NaN]);
    expect(Number.isFinite(x[5])).toBe(true);
  });

  it('a group shown again after a drag starts beside its neighbours, and the layout warms up', () => {
    const at = (values: (number | null)[]) => values;
    const start = {
      x: at([0, null, 30, 60, null, 0]),
      y: at([0, null, 0, 0, null, 30]),
      alpha: 0,
    };
    const input = { node: NODE, link: LINK, arrangement: 'force', force: { start } };
    // Still hidden: the picture is at rest.
    const rest = build(input, ['q']);
    expect(rest.force!.start!.alpha).toBe(0);
    expect(KEPT.map((i) => rest.x[i])).toEqual([0, 30, 60, 0]);
    const again = build(input).force!.start!;
    expect(again.alpha).toBe(0.3);
    // Node 1 is linked to node 0, and node 4 to node 1.
    expect(Math.hypot(again.x[1]!, again.y[1]!)).toBeCloseTo(10, 6);
    expect(Math.hypot(again.x[4]! - again.x[1]!, again.y[4]! - again.y[1]!)).toBeCloseTo(10, 6);
  });
});
