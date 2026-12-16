// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attr } from '@mk7s/holochart-core';
import { createChart, type Chart } from './chart.ts';
import type { SyncTraceModule } from './contracts.ts';
import { setup, type TestSetup } from './__testing__/fakes.ts';

/** A domain trace that draws one DOM element per label into its layer (ADR-030). */
function cardsModule(painted: { rect: unknown; transform: unknown }[]): SyncTraceModule<string[]> {
  return {
    type: 'cards',
    categories: ['domain'],
    schema: attr.object({ labels: attr.dataArray({ editType: 'calc' }) }),
    meta: { description: 'Test cards.' },
    supplyDefaults(_in, _out, ctx) {
      ctx.coerce('labels');
    },
    calc: (trace) => Array.from((trace['labels'] as ArrayLike<unknown>) ?? [], String),
    plot: {
      create(ctx) {
        const layer = ctx.domLayer?.();
        const draw = (labels: readonly string[]): void => {
          layer?.replaceChildren(
            ...labels.map((label) =>
              Object.assign(document.createElement('p'), { textContent: label }),
            ),
          );
        };
        draw(ctx.calc);
        return {
          update: (next) => draw(next.calc),
          paintExport(g, rect) {
            painted.push({ rect, transform: g.getTransform() });
          },
        };
      },
    },
  };
}

let t: TestSetup;
let charts: Chart[] = [];
let painted: { rect: unknown; transform: unknown }[];

beforeEach(() => {
  t = setup({ width: 640, height: 400 });
  painted = [];
  t.registry.register(cardsModule(painted));
});

afterEach(() => {
  for (const c of charts) c.destroy();
  charts = [];
  t.container.remove();
  vi.restoreAllMocks();
});

function chart(figure: Parameters<typeof createChart>[1]): Chart {
  const c = createChart(t.container, figure, t.options);
  charts.push(c);
  return c;
}

function layers(): HTMLElement[] {
  return [...t.container.querySelectorAll<HTMLElement>('[data-holochart-layer="trace"]')];
}

const MARGIN = { l: 40, r: 40, t: 20, b: 20 };

describe('TracePlotContext.domLayer', () => {
  it('creates one layer over the trace domain, above the canvas, with the view content', async () => {
    const c = chart({
      data: [{ type: 'cards', labels: ['a', 'b'], domain: { x: [0.5, 1] } }],
      layout: { margin: MARGIN },
    });
    await c.ready;
    const [layer] = layers();
    expect(layers()).toHaveLength(1);
    expect(layer?.textContent).toBe('ab');
    expect(layer?.style.position).toBe('absolute');
    expect(layer?.style.zIndex).toBe('1');
    // The right half of the 560 px wide plot area, below the 20 px top margin.
    expect(layer?.style.left).toBe('320px');
    expect(layer?.style.top).toBe('20px');
    expect(layer?.style.width).toBe('280px');
    expect(layer?.style.height).toBe('360px');
    expect(t.container.style.position).toBe('relative');
  });

  it('follows the domain on relayout and keeps the same element', async () => {
    const c = chart({ data: [{ type: 'cards', labels: ['a'] }], layout: { margin: MARGIN } });
    await c.ready;
    const [before] = layers();
    await c.restyle({ 'domain.x': [[0, 0.5]] });
    const [after] = layers();
    expect(after).toBe(before);
    expect(after?.style.left).toBe('40px');
    expect(after?.style.width).toBe('280px');
  });

  it('keeps presses and wheel events on the layer from reaching the chart', async () => {
    const c = chart({ data: [{ type: 'cards', labels: ['a'] }] });
    await c.ready;
    const seen: string[] = [];
    for (const type of ['pointerdown', 'wheel', 'dblclick', 'click']) {
      t.container.addEventListener(type, () => seen.push(type));
    }
    const p = layers()[0]?.firstElementChild as HTMLElement;
    for (const type of ['pointerdown', 'wheel', 'dblclick', 'click']) {
      p.dispatchEvent(new Event(type, { bubbles: true }));
    }
    // A click is the view's own business and still bubbles.
    expect(seen).toEqual(['click']);
  });

  it('removes the layer with the view', async () => {
    const c = chart({ data: [{ type: 'cards', labels: ['a'] }] });
    await c.ready;
    await c.restyle({ visible: false });
    expect(layers()).toHaveLength(0);
    await c.restyle({ visible: true });
    expect(layers()).toHaveLength(1);
    c.destroy();
    expect(layers()).toHaveLength(0);
  });
});

describe('TraceView.paintExport', () => {
  it('paints over a 2D copy of the frame, scaled and clipped to the layer, and encodes that copy', async () => {
    // One fake 2D context per canvas (the shared renderer presents into the chart canvases too).
    const calls = new Map<HTMLCanvasElement, string[]>();
    const contexts = new Map<HTMLCanvasElement, unknown>();
    const fake2d = (canvas: HTMLCanvasElement): unknown => {
      const log: string[] = [];
      calls.set(canvas, log);
      let transform = { a: 1, d: 1 };
      const noop = (): void => undefined;
      return {
        canvas,
        globalCompositeOperation: 'source-over',
        drawImage: () => log.push('drawImage'),
        clearRect: noop,
        save: () => log.push('save'),
        restore: () => log.push('restore'),
        setTransform: (a: number, _b: number, _c: number, d: number) => {
          transform = { a, d };
        },
        getTransform: () => transform,
        beginPath: noop,
        rect: (...r: number[]) => log.push(`clip ${r.join(',')}`),
        clip: noop,
      };
    };
    const encoded: HTMLCanvasElement[] = [];
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(function (
      this: HTMLCanvasElement,
      type: string,
    ) {
      if (type !== '2d') return null;
      if (!contexts.has(this)) contexts.set(this, fake2d(this));
      return contexts.get(this) as never;
    });
    vi.spyOn(HTMLCanvasElement.prototype, 'toDataURL').mockImplementation(function (
      this: HTMLCanvasElement,
    ) {
      encoded.push(this);
      return 'data:image/png;base64,QUJD';
    });
    const c = chart({
      data: [{ type: 'cards', labels: ['a'], domain: { x: [0.5, 1] } }],
      layout: { margin: MARGIN },
    });
    await c.ready;
    await c.toImage({ scale: 2 });
    // The encoded canvas is the 2D copy, at the export's pixel size, painted over in a clip.
    const out = encoded[0] as HTMLCanvasElement;
    expect(encoded).toHaveLength(1);
    expect(out.width).toBe(1280);
    expect(out.isConnected).toBe(false);
    expect(calls.get(out)).toEqual(['drawImage', 'save', 'clip 320,20,280,360', 'restore']);
    expect(painted).toEqual([
      { rect: { x: 320, y: 20, width: 280, height: 360 }, transform: { a: 2, d: 2 } },
    ]);
  });
});
