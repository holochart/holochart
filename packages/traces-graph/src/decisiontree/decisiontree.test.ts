import { supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import { createChartRegistry, type DescribeContext } from '@mk7s/holochart-runtime';
import { describe, expect, it } from 'vitest';
import { normalizeStatus, statusLook, type DecisionTreeCalc } from './calc.ts';
import { describeDecisionTree } from './describe.ts';
import { decisiontree } from './index.ts';
import { edgeGeometry, layoutDecisionTree, TREE_MARGIN } from './layout.ts';
import { wrapLines } from './paint.ts';
import { cardStroke, edgeColor, mixColors, treeLook, withAlpha } from './theme.ts';

const registry = createChartRegistry().register(decisiontree);

function build(input: Record<string, unknown>, layout: Record<string, unknown> = {}) {
  const { fullData, fullLayout } = supplyDefaults(
    { data: [{ type: 'decisiontree', ...input }], layout: { template: 'none', ...layout } },
    registry.core,
  );
  const trace = fullData[0] as FullTrace;
  const calc = decisiontree.calc!(trace, {
    fullLayout,
    index: 0,
    xaxis: undefined,
    yaxis: undefined,
  }) as DecisionTreeCalc;
  return { trace, calc, fullLayout };
}

const TREE = {
  labels: ['A', 'B', 'C', 'Bc'],
  parents: ['', 'A', 'A', 'B'],
  status: ['finished', 'Not-Taken', 'in_progress', 'someday'],
  edgeLabel: ['', 'slower', 'faster', 'knob'],
  text: ['Is it <b>faster</b>?', 'Skip?', 'Hold?', 'Confirm?'],
};

describe('decisiontree defaults', () => {
  it('hides a trace without nodes', () => {
    expect(build({}).trace.visible).toBe(false);
    expect(build({ labels: ['A'] }).trace.visible).toBe(true);
  });

  it('takes the card font from the layout and colors from the background', () => {
    const dark = build(TREE, {
      paper_bgcolor: '#101010',
      font: { family: 'Inter', color: '#eee' },
    });
    const card = dark.trace['card'] as Record<string, Record<string, unknown>>;
    expect(card['font']!['family']).toBe('Inter');
    expect(card['font']!['size']).toBe(13);
    expect(card['width']).toBe(248);
    // A little lighter than the dark paper.
    expect(card['bgcolor']).not.toBe('rgb(16, 16, 16)');
    const light = build(TREE, { paper_bgcolor: '#fff', plot_bgcolor: '#fff' });
    const colors = light.trace['statusColors'] as Record<string, string>;
    expect(colors['waiting']).toBe('rgb(201, 207, 196)');
    expect(colors['notTaken']).toBe('rgb(202, 129, 119)');
  });
});

describe('decisiontree calc', () => {
  it('builds the tree and reads each card', () => {
    const { calc } = build(TREE);
    expect(calc.nodes.map((n) => [n.label, n.parent, n.depth])).toEqual([
      ['A', -1, 0],
      ['B', 0, 1],
      ['C', 0, 1],
      ['Bc', 1, 2],
    ]);
    expect(calc.nodes.map((n) => n.look)).toEqual([
      'finished',
      'not taken',
      'in progress',
      'other',
    ]);
    // The badge keeps the text as given.
    expect(calc.nodes[1]!.status).toBe('Not-Taken');
    expect(calc.nodes.map((n) => n.taken)).toEqual([true, false, true, true]);
  });

  it('adds implied parents, keeps empty labels and falls back to ids without labels', () => {
    const implied = build({ labels: ['a', ''], parents: ['root', 'a'] }).calc;
    expect(implied.nodes.map((n) => n.label)).toEqual(['a', '', 'root']);
    expect(implied.given).toBe(2);
    expect(implied.nodes[2]!.index).toBe(-1);
    const ids = build({ ids: ['x', 'y'], parents: ['', 'x'] }).calc;
    expect(ids.nodes.map((n) => n.label)).toEqual(['x', 'y']);
  });

  it('clamps progress, drops unsafe links and counts cut cycles', () => {
    const { calc } = build({
      labels: ['a', 'b', 'c'],
      parents: ['c', 'a', 'b'],
      progress: [1.5, -1, 'x'],
      href: ['https://example.com/run', 'javascript:alert(1)', ''],
    });
    expect(calc.nodes.map((n) => n.progress)).toEqual([1, 0, NaN]);
    expect(calc.nodes.map((n) => n.href)).toEqual(['https://example.com/run', '', '']);
    expect(calc.dropped).toBe(1);
  });

  it('normalizes statuses', () => {
    expect(normalizeStatus('  In-Progress ')).toBe('in progress');
    expect(statusLook('NOT_TAKEN')).toBe('not taken');
    expect(statusLook('queued')).toBe('queued');
    expect(statusLook('decided')).toBe('other');
  });
});

describe('decisiontree layout', () => {
  it('top-aligns levels, keeps siblings apart and centers parents over children', () => {
    const { calc } = build(TREE);
    const layout = layoutDecisionTree(calc.nodes, [100, 80, 120, 60], {
      cardWidth: 200,
      levelGap: 40,
      nodeGap: 20,
    });
    // Level 1 starts below the root card, level 2 below the tallest card of level 1.
    expect(layout.top[0]).toBe(TREE_MARGIN);
    expect(layout.top[1]).toBe(TREE_MARGIN + 140);
    expect(layout.top[2]).toBe(TREE_MARGIN + 140);
    expect(layout.top[3]).toBe(TREE_MARGIN + 140 + 160);
    expect(layout.left[2]! - layout.left[1]!).toBeGreaterThanOrEqual(220);
    expect(layout.left[0]).toBe((layout.left[1]! + layout.left[2]!) / 2);
    expect(layout.height).toBe(140 + 160 + 60 + 2 * TREE_MARGIN);
    const edges = edgeGeometry(calc.nodes, layout);
    expect(edges.map((e) => e.child)).toEqual([1, 2, 3]);
    const e = edges[0]!;
    expect(e.y0).toBe(layout.top[0]! + 100);
    expect(e.y1).toBe(layout.top[1]);
    expect(e.x1).toBe(layout.left[1]! + 100);
    expect(e.ym).toBe((e.y0 + e.y1) / 2);
  });

  it('lays out a forest side by side and an empty tree as nothing', () => {
    const { calc } = build({ labels: ['a', 'b'], parents: ['', ''] });
    const layout = layoutDecisionTree(calc.nodes, [50, 50], {
      cardWidth: 100,
      levelGap: 10,
      nodeGap: 10,
    });
    expect(layout.top[0]).toBe(layout.top[1]);
    expect(Math.abs(layout.left[1]! - layout.left[0]!)).toBe(110);
    const empty = layoutDecisionTree([], [], { cardWidth: 100, levelGap: 10, nodeGap: 10 });
    expect(empty.width).toBe(2 * TREE_MARGIN);
  });
});

describe('decisiontree look', () => {
  it('dashes and fades branches not taken, dims waiting ones, colors links by child', () => {
    const { trace, fullLayout, calc } = build(
      { ...TREE, status: ['finished', 'not taken', 'waiting', 'failed'] },
      { paper_bgcolor: '#000', plot_bgcolor: '#000' },
    );
    const { colors, metrics } = treeLook(trace, fullLayout);
    expect(metrics.width).toBe(248);
    expect(metrics.lineHeight).toBe(20.8);
    const [fin, not, wait, fail] = calc.nodes.map((n) => cardStroke(n, colors));
    expect(fin).toEqual({ color: colors.status.finished, dashed: false, opacity: 1 });
    expect(not!.dashed).toBe(true);
    expect(not!.opacity).toBe(0.6);
    expect(wait).toMatchObject({ dashed: true, opacity: 0.78 });
    expect(fail!.dashed).toBe(false);
    expect(edgeColor(calc.nodes[1]!, colors)).toBe(colors.status['not taken']);
    expect(edgeColor(calc.nodes[2]!, colors)).toBe(withAlpha(colors.muted, 0.7));
  });

  it('mixes colors', () => {
    expect(mixColors('#000', '#fff', 0.5)).toBe('rgb(128, 128, 128)');
    expect(withAlpha('rgba(255, 0, 0, 0.5)', 0.5)).toBe('rgba(255, 0, 0, 0.25)');
  });
});

describe('wrapLines', () => {
  const measure = (s: string): number => s.length;
  it('wraps words, breaks long words, keeps line breaks and clamps with an ellipsis', () => {
    expect(wrapLines(measure, 'aa bb cc', 5)).toEqual(['aa bb', 'cc']);
    expect(wrapLines(measure, 'abcdefgh', 3)).toEqual(['abc', 'def', 'gh']);
    expect(wrapLines(measure, 'a\nb', 10)).toEqual(['a', 'b']);
    expect(wrapLines(measure, 'aa bb cc dd', 5, 1)).toEqual(['aa b…']);
  });
});

describe('describeDecisionTree', () => {
  it('summarizes nodes, levels and statuses, with a row per node', () => {
    const { trace, calc } = build({ ...TREE, name: 'Plan' });
    const d = describeDecisionTree({
      trace,
      calc,
      index: 0,
      maxRows: 10,
    } as unknown as DescribeContext<DecisionTreeCalc>);
    expect(d.summary).toBe(
      'Decision tree "Plan": 4 nodes on 3 levels: 1 finished, 1 Not-Taken, 1 in_progress and 1 someday.',
    );
    expect(d.table?.columns).toEqual(['Node', 'Parent', 'Status', 'Condition', 'Text']);
    expect(d.table?.rows[1]).toEqual(['B', 'A', 'Not-Taken', 'slower', 'Skip?']);
    expect(d.table?.rows[0]![4]).toBe('Is it faster?');
  });
});
