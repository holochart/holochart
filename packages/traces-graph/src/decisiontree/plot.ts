/**
 * The `decisiontree` view (ADR-030): HTML cards in the trace's DOM layer, laid out as a tidy tree
 * once they are measured, with SVG links under them.
 *
 * - **Size**: cards keep their natural size. A tree narrower than the domain is centered; a larger
 *   one scrolls (the scroll container fills the layer), and the scroll position survives updates.
 * - **Measuring**: card heights are read from the DOM. A layer outside the document (the offscreen
 *   chart of an image export) is measured in a hidden sizer in the document. A `ResizeObserver`
 *   lays the tree out again when a card changes size by itself (a web font arriving).
 * - **Events**: a click on a card, or Enter on a focused one, emits the chart's `click`; pointing
 *   at a card emits `hover` and leaving it `unhover`, with the node as the event point.
 * - **Export**: `paintExport` paints the same drawing with Canvas2D (`paint.ts`).
 */
import { richTextToPlain } from '@mk7s/holochart-core';
import {
  getChart,
  type ChartPoint,
  type TracePlotContext,
  type TraceRenderer,
  type TraceUpdatePlan,
  type TraceView,
} from '@mk7s/holochart-runtime';
import type { DecisionNode, DecisionTreeCalc } from './calc.ts';
import { drawEdges, ensureTreeStyle, fillCard, treeVars } from './cards.ts';
import {
  edgeGeometry,
  layoutDecisionTree,
  type DecisionTreeLayout,
  type EdgeGeometry,
} from './layout.ts';
import { paintDecisionTree } from './paint.ts';
import { treeLook, type CardMetrics, type TreeColors } from './theme.ts';

const SVG_NS = 'http://www.w3.org/2000/svg';

/** Rich text → plain text, `<br>` as a line break. */
export function plainText(text: string): string {
  return richTextToPlain(text, { newlines: 'space' });
}

interface Drawn {
  readonly nodes: readonly DecisionNode[];
  readonly layout: DecisionTreeLayout;
  readonly edges: readonly EdgeGeometry[];
  readonly colors: TreeColors;
  readonly metrics: CardMetrics;
}

class DecisionTreeView implements TraceView<DecisionTreeCalc> {
  readonly #layer: HTMLElement | undefined;
  readonly #root: HTMLDivElement | undefined;
  readonly #tree: HTMLDivElement | undefined;
  readonly #svg: SVGSVGElement | undefined;
  readonly #labels: HTMLDivElement | undefined;
  #cards: HTMLElement[] = [];
  #ctx: TracePlotContext<DecisionTreeCalc>;
  #drawn: Drawn | undefined;
  #observer: ResizeObserver | undefined;
  #hovered = -1;
  #relayout = 0;
  /** Whether a tree wider than the layer has been scrolled to its root once. */
  #scrolled = false;

  constructor(ctx: TracePlotContext<DecisionTreeCalc>) {
    this.#ctx = ctx;
    const layer = ctx.domLayer?.();
    // A hand-built context without a DOM layer: nothing to draw into.
    if (!layer) return;
    this.#layer = layer;
    const doc = layer.ownerDocument;
    const root = doc.createElement('div');
    root.className = 'hcdt-root';
    const tree = doc.createElement('div');
    tree.className = 'hcdt-tree';
    tree.setAttribute('role', 'tree');
    const svg = doc.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('class', 'hcdt-edges');
    const labels = doc.createElement('div');
    tree.append(svg, labels);
    root.appendChild(tree);
    layer.appendChild(root);
    this.#root = root;
    this.#tree = tree;
    this.#svg = svg;
    this.#labels = labels;
    tree.addEventListener('click', this.#onClick);
    tree.addEventListener('keydown', this.#onKey);
    tree.addEventListener('pointerover', this.#onOver);
    tree.addEventListener('pointerleave', this.#onLeave);
    const RO = doc.defaultView?.ResizeObserver;
    if (RO) {
      this.#observer = new RO(() => {
        // Coalesce: one layout per batch of resizes, however many cards changed.
        if (this.#relayout !== 0) return;
        this.#relayout = 1;
        queueMicrotask(() => {
          this.#relayout = 0;
          if (this.#drawn) this.#place(this.#measure());
        });
      });
    }
    this.#render();
  }

  update(ctx: TracePlotContext<DecisionTreeCalc>, plan: TraceUpdatePlan): void {
    this.#ctx = ctx;
    if (plan.calc || plan.plot || plan.style) this.#render();
    else this.#center();
  }

  /** Build the cards from the calc, measure them and place everything. */
  #render(): void {
    const tree = this.#tree;
    if (!tree || !this.#root) return;
    const { trace, fullLayout, calc } = this.#ctx;
    ensureTreeStyle(this.#root);
    const { colors, metrics, levelGap, nodeGap } = treeLook(trace, fullLayout);
    treeVars(this.#root, colors, metrics);
    const doc = tree.ownerDocument;
    const nodes = calc.nodes;
    this.#observer?.disconnect();
    while (this.#cards.length > nodes.length) this.#cards.pop()?.remove();
    while (this.#cards.length < nodes.length) {
      const card = doc.createElement('article');
      card.dataset['index'] = String(this.#cards.length);
      tree.appendChild(card);
      this.#cards.push(card);
    }
    nodes.forEach((node, i) => fillCard(this.#cards[i]!, node, colors, plainText));
    this.#drawn = {
      nodes,
      colors,
      metrics,
      layout: layoutDecisionTree(nodes, new Float64Array(nodes.length), {
        cardWidth: metrics.width,
        levelGap,
        nodeGap,
      }),
      edges: [],
    };
    this.#place(this.#measure());
    for (const card of this.#cards) this.#observer?.observe(card);
  }

  /** Card heights in CSS px, measured in the document. */
  #measure(): Float64Array {
    const heights = new Float64Array(this.#cards.length);
    const tree = this.#tree;
    if (!tree) return heights;
    const read = (): void => {
      this.#cards.forEach((card, i) => {
        heights[i] = card.offsetHeight;
      });
    };
    if (tree.isConnected) {
      read();
      return heights;
    }
    // Outside the document (an export's offscreen chart): measure in a hidden sizer.
    const doc = tree.ownerDocument;
    const home = tree.parentNode;
    const next = tree.nextSibling;
    const sizer = doc.createElement('div');
    sizer.className = 'hcdt-root';
    sizer.style.cssText =
      'position:absolute;left:-100000px;top:0;width:100000px;height:10px;visibility:hidden;';
    if (this.#root)
      for (const p of this.#root.style)
        sizer.style.setProperty(p, this.#root.style.getPropertyValue(p));
    sizer.style.overflow = 'visible';
    ensureTreeStyle(doc.body ?? doc.documentElement);
    (doc.body ?? doc.documentElement).appendChild(sizer);
    sizer.appendChild(tree);
    try {
      read();
    } finally {
      home?.insertBefore(tree, next);
      sizer.remove();
    }
    return heights;
  }

  /** Lay the tree out with `heights` and place the cards, links and labels. */
  #place(heights: Float64Array): void {
    const drawn = this.#drawn;
    if (!drawn || !this.#tree || !this.#svg || !this.#labels) return;
    const { trace } = this.#ctx;
    const levelGap = typeof trace['levelGap'] === 'number' ? trace['levelGap'] : 56;
    const nodeGap = typeof trace['nodeGap'] === 'number' ? trace['nodeGap'] : 20;
    const layout = layoutDecisionTree(drawn.nodes, heights, {
      cardWidth: drawn.metrics.width,
      levelGap,
      nodeGap,
    });
    const edges = edgeGeometry(drawn.nodes, layout);
    this.#drawn = { ...drawn, layout, edges };
    this.#cards.forEach((card, i) => {
      card.style.transform = `translate(${layout.left[i]}px, ${layout.top[i]}px)`;
    });
    this.#tree.style.width = `${layout.width}px`;
    this.#tree.style.height = `${layout.height}px`;
    drawEdges(this.#svg, this.#labels, drawn.nodes, edges, layout, drawn.colors);
    this.#center();
  }

  /** The layer's width in CSS px. */
  #width(): number {
    return this.#ctx.domain?.rect.width ?? this.#layer?.clientWidth ?? 0;
  }

  /**
   * Center a tree narrower than the layer. A wider one scrolls, and starts with its first root in
   * the middle (once: later updates keep the reader's scroll position).
   */
  #center(): void {
    const drawn = this.#drawn;
    const root = this.#root;
    if (!drawn || !this.#tree || !root) return;
    const width = this.#width();
    const offset = Math.max(0, Math.floor((width - drawn.layout.width) / 2));
    this.#tree.style.marginLeft = `${offset}px`;
    if (!this.#scrolled && root.isConnected && drawn.layout.width > width && width > 0) {
      root.scrollLeft = startScroll(drawn, width);
      this.#scrolled = true;
    }
  }

  /** Where the drawing's origin is in container px: the layer, the centering and the scroll. */
  #origin(rect: { x: number; y: number }): { x: number; y: number } {
    const root = this.#root;
    const drawn = this.#drawn;
    const offset = Number.parseFloat(this.#tree?.style.marginLeft ?? '') || 0;
    // A layer outside the document (an export's offscreen chart) cannot scroll: show what a reader
    // first sees.
    const width = this.#width();
    const scrollLeft = root?.isConnected
      ? root.scrollLeft
      : drawn && drawn.layout.width > width
        ? startScroll(drawn, width)
        : 0;
    return { x: rect.x + offset - scrollLeft, y: rect.y - (root?.scrollTop ?? 0) };
  }

  paintExport(g: CanvasRenderingContext2D, rect: { x: number; y: number }): void {
    const drawn = this.#drawn;
    if (!drawn) return;
    paintDecisionTree(g, { ...drawn, ...this.#origin(rect), plain: plainText });
  }

  #indexOf(target: EventTarget | null): number {
    const el = target instanceof Element ? target.closest<HTMLElement>('.hcdt-card') : null;
    const i = el ? Number(el.dataset['index']) : -1;
    return Number.isInteger(i) && i >= 0 && i < this.#cards.length ? i : -1;
  }

  #point(i: number): ChartPoint | undefined {
    const node = this.#drawn?.nodes[i];
    const chart = this.#layer?.parentElement ? getChart(this.#layer.parentElement) : undefined;
    if (!node || !chart) return undefined;
    const { trace, index } = this.#ctx;
    const box = this.#cards[i]!.getBoundingClientRect();
    const host = chart.element.getBoundingClientRect();
    return {
      data: chart.data[index],
      fullData: trace,
      curveNumber: index,
      pointNumber: node.index,
      pointIndex: node.index,
      id: node.label,
      label: node.label,
      kind: node.kind,
      status: node.status,
      text: node.text,
      customdata: node.customdata,
      bbox: {
        x0: box.left - host.left,
        x1: box.right - host.left,
        y0: box.top - host.top,
        y1: box.bottom - host.top,
      },
    };
  }

  #emit(type: 'click' | 'hover' | 'unhover', i: number, event: Event): void {
    const point = this.#point(i);
    const chart = this.#layer?.parentElement ? getChart(this.#layer.parentElement) : undefined;
    if (point && chart) chart.emit(type, { points: [point], event });
  }

  readonly #onClick = (event: MouseEvent): void => {
    const i = this.#indexOf(event.target);
    if (i >= 0) this.#emit('click', i, event);
  };

  readonly #onKey = (event: KeyboardEvent): void => {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    if (event.target instanceof HTMLAnchorElement) return;
    const i = this.#indexOf(event.target);
    if (i < 0) return;
    event.preventDefault();
    this.#emit('click', i, event);
  };

  readonly #onOver = (event: PointerEvent): void => {
    const i = this.#indexOf(event.target);
    if (i === this.#hovered) return;
    if (this.#hovered >= 0) this.#emit('unhover', this.#hovered, event);
    this.#hovered = i;
    if (i >= 0) this.#emit('hover', i, event);
  };

  readonly #onLeave = (event: PointerEvent): void => {
    if (this.#hovered >= 0) this.#emit('unhover', this.#hovered, event);
    this.#hovered = -1;
  };

  dispose(): void {
    this.#observer?.disconnect();
    const tree = this.#tree;
    if (tree) {
      tree.removeEventListener('click', this.#onClick);
      tree.removeEventListener('keydown', this.#onKey);
      tree.removeEventListener('pointerover', this.#onOver);
      tree.removeEventListener('pointerleave', this.#onLeave);
    }
    this.#root?.remove();
    this.#cards = [];
    this.#drawn = undefined;
  }
}

/** The scroll that puts the first root of a tree wider than `width` in the middle. */
function startScroll(drawn: Drawn, width: number): number {
  const first = drawn.nodes.findIndex((n) => n.parent < 0);
  if (first < 0) return 0;
  const center = drawn.layout.left[first]! + drawn.layout.cardWidth / 2;
  return Math.max(0, Math.min(drawn.layout.width - width, Math.round(center - width / 2)));
}

export const decisionTreeRenderer: TraceRenderer<DecisionTreeCalc> = {
  create: (ctx) => new DecisionTreeView(ctx),
};
