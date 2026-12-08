// @vitest-environment jsdom
import { supplyDefaults, type FullTrace } from '@mk7s/holochart-core';
import {
  createChartRegistry,
  type TracePlotContext,
  type TraceUpdatePlan,
} from '@mk7s/holochart-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { DecisionTreeCalc } from './calc.ts';
import { arrowPath, edgePath } from './cards.ts';
import { decisiontree } from './index.ts';
import { decisionTreeRenderer } from './plot.ts';

const registry = createChartRegistry().register(decisiontree);

const TREE = {
  labels: ['A', 'B', 'C', ''],
  parents: ['', 'A', 'A', 'C'],
  kind: ['start', '', '', ''],
  status: ['finished', 'not taken', 'in progress', 'waiting'],
  text: ['Is it <b>faster</b>?', 'Skip?', 'Hold?', 'End.'],
  detail: ['MA4 · ~10 min', '', '', ''],
  note: ['moved on', '', '', ''],
  href: ['#run/A', '', 'javascript:void(0)', ''],
  hrefText: ['explore the run', '', '', ''],
  progress: [null, null, 0.25, null],
  progressText: ['', '', 'sample 5 of 20', ''],
  edgeLabel: ['', 'slower', 'faster', 'later'],
};

const PLAN: TraceUpdatePlan = { calc: true, plot: true, style: true, transform: false };

let hosts: HTMLElement[] = [];

afterEach(() => {
  for (const h of hosts) h.remove();
  hosts = [];
  vi.restoreAllMocks();
});

function context(input: Record<string, unknown> = TREE, attached = true) {
  const { fullData, fullLayout } = supplyDefaults(
    { data: [{ type: 'decisiontree', ...input }], layout: { template: 'none' } },
    registry.core,
  );
  const trace = fullData[0] as FullTrace;
  const calc = decisiontree.calc!(trace, {
    fullLayout,
    index: 0,
    xaxis: undefined,
    yaxis: undefined,
  }) as DecisionTreeCalc;
  const host = document.createElement('div');
  const layer = document.createElement('div');
  host.appendChild(layer);
  if (attached) document.body.appendChild(host);
  hosts.push(host);
  const ctx = {
    trace,
    calc,
    index: 0,
    fullLayout,
    domain: { x: [0, 1], y: [0, 1], rect: { x: 10, y: 20, width: 2000, height: 600 } },
    domLayer: () => layer,
  } as unknown as TracePlotContext<DecisionTreeCalc>;
  return { ctx, layer, host };
}

describe('decisiontree view', () => {
  it('draws one card per node with its content, status and tree semantics', () => {
    const { ctx, layer } = context();
    decisionTreeRenderer.create(ctx);
    const tree = layer.querySelector('.hcdt-tree')!;
    expect(tree.getAttribute('role')).toBe('tree');
    const cards = [...layer.querySelectorAll<HTMLElement>('.hcdt-card')];
    expect(cards).toHaveLength(4);
    expect(cards.map((c) => c.dataset['status'])).toEqual([
      'finished',
      'not taken',
      'in progress',
      'waiting',
    ]);
    const [a, b, c, end] = cards as [HTMLElement, HTMLElement, HTMLElement, HTMLElement];
    expect(a.getAttribute('role')).toBe('treeitem');
    expect(a.getAttribute('aria-level')).toBe('1');
    expect(a.getAttribute('aria-label')).toBe('A, start, finished, Is it faster?');
    expect(a.querySelector('.hcdt-text b')?.textContent).toBe('faster');
    expect(a.querySelector('.hcdt-kind')?.textContent).toBe('start');
    expect(a.querySelector('.hcdt-badge')?.textContent).toBe('finished');
    expect(a.querySelector('.hcdt-detail')?.textContent).toBe('MA4 · ~10 min');
    expect(a.querySelector('.hcdt-note')?.getAttribute('title')).toBe('moved on');
    const link = a.querySelector('a')!;
    expect(link.getAttribute('href')).toBe('#run/A');
    expect(link.rel).toBe('noopener noreferrer');
    // Not taken and waiting cards are dashed and faded; an unsafe link is dropped.
    expect(b.dataset['dashed']).toBe('');
    expect(b.style.opacity).toBe('0.6');
    expect(end.style.opacity).toBe('0.78');
    expect(a.dataset['dashed']).toBeUndefined();
    expect(c.querySelector('a')).toBeNull();
    expect(c.querySelector('.hcdt-row')?.textContent).toBe('sample 5 of 20');
    expect(c.querySelector('[role="progressbar"]')?.getAttribute('aria-valuenow')).toBe('25');
    expect(end.querySelector('.hcdt-id')?.textContent).toBe('');
    // One stylesheet for the document.
    expect(document.querySelectorAll('#holochart-decisiontree-style')).toHaveLength(1);
  });

  it('draws a link and a label into every child, dashed where the branch was not taken', () => {
    const { ctx, layer } = context();
    decisionTreeRenderer.create(ctx);
    const links = [...layer.querySelectorAll('.hcdt-edges g')];
    expect(links.map((g) => g.getAttribute('data-child'))).toEqual(['1', '2', '3']);
    const dash = links.map((g) => g.querySelector('path')?.getAttribute('stroke-dasharray'));
    expect(dash).toEqual(['5 4', null, '5 4']);
    const labels = [...layer.querySelectorAll<HTMLElement>('.hcdt-label')];
    expect(labels.map((l) => l.textContent)).toEqual(['slower', 'faster', 'later']);
    expect(labels.map((l) => 'notTaken' in l.dataset)).toEqual([true, false, false]);
  });

  it('centers a narrow tree in the domain', () => {
    const { ctx, layer } = context({ labels: ['A'], parents: [''] });
    decisionTreeRenderer.create(ctx);
    const tree = layer.querySelector<HTMLElement>('.hcdt-tree')!;
    const width = Number.parseFloat(tree.style.width);
    expect(Number.parseFloat(tree.style.marginLeft)).toBe(Math.floor((2000 - width) / 2));
  });

  it('measures a detached layer in a hidden sizer and puts it back', () => {
    const { ctx, layer } = context(TREE, false);
    decisionTreeRenderer.create(ctx);
    const tree = layer.querySelector('.hcdt-tree');
    expect(tree?.parentElement?.className).toBe('hcdt-root');
    expect(document.body.querySelector('.hcdt-root')).toBeNull();
  });

  it('updates in place and frees everything on dispose', () => {
    const { ctx, layer } = context();
    const view = decisionTreeRenderer.create(ctx);
    const next = context({ labels: ['A', 'B'], parents: ['', 'A'] }).ctx;
    view.update({ ...next, domLayer: ctx.domLayer } as TracePlotContext<DecisionTreeCalc>, PLAN);
    expect(layer.querySelectorAll('.hcdt-card')).toHaveLength(2);
    view.dispose?.();
    expect(layer.childElementCount).toBe(0);
  });

  it('paints the tree for an export, offset by the layer, under a clip', async () => {
    const { ctx } = context();
    const view = decisionTreeRenderer.create(ctx);
    const calls: string[] = [];
    const g = new Proxy(
      {},
      {
        get: (_t, key) =>
          key === 'measureText'
            ? (s: string) => ({ width: s.length * 6 })
            : (...args: unknown[]) => {
                calls.push(`${String(key)}(${args.map(String).join(',')})`);
              },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    await view.paintExport?.(g, { x: 10, y: 20, width: 2000, height: 600 });
    expect(calls.filter((c) => c.startsWith('bezierCurveTo'))).toHaveLength(3);
    expect(calls.filter((c) => c.startsWith('strokeRect'))).toHaveLength(4);
    expect(calls.some((c) => c.startsWith('fillText(sample 5 of 20'))).toBe(true);
    expect(calls).toContain('setLineDash(5,4)');
  });
});

describe('decisiontree export of a wide tree', () => {
  it('paints what a reader first sees: the first root in the middle of the layer', async () => {
    const { ctx } = context(TREE, false);
    const narrow = {
      ...ctx,
      domain: { x: [0, 1], y: [0, 1], rect: { x: 10, y: 20, width: 300, height: 600 } },
    } as unknown as TracePlotContext<DecisionTreeCalc>;
    const view = decisionTreeRenderer.create(narrow);
    const rects: number[][] = [];
    const g = new Proxy(
      {},
      {
        get: (_t, key) =>
          key === 'measureText'
            ? (s: string) => ({ width: s.length * 6 })
            : (...args: number[]) => {
                if (key === 'strokeRect') rects.push(args);
              },
        set: () => true,
      },
    ) as unknown as CanvasRenderingContext2D;
    await view.paintExport?.(g, { x: 10, y: 20, width: 300, height: 600 });
    // The root card's outline (x + 0.5, width − 1) is centered on the layer.
    const [x, , w] = rects[0]!;
    expect(x! - 0.5 + (w! + 1) / 2).toBe(10 + 150);
  });
});

describe('link paths', () => {
  it('leave the parent and enter the child vertically, the arrow tip on the card', () => {
    const e = { child: 1, x0: 10, y0: 20, x1: 50, y1: 80, ym: 50 };
    expect(edgePath(e)).toBe('M 10 20 C 10 50, 50 50, 50 74');
    expect(arrowPath(e)).toBe('M 50 80 L 46 73 L 54 73 Z');
  });
});
