/**
 * The range slider's view: what it draws for a window, and the pointer gestures that move it. The
 * rect batch is replaced by a recorder, so no GPU objects are made.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { ComponentDrawContext, ComponentPointerEvent } from '@mk7s/holochart-runtime';
import type { RectItem } from '../axes/geometry.ts';
import { defaults, layoutAxes } from '../__testing__/fixtures.ts';

const drawn = vi.hoisted(() => ({
  rects: [] as unknown[],
  borders: [] as { color: readonly number[]; width: number }[],
}));
vi.mock('../shared/batches.ts', () => ({
  RectBatch: class {
    setTransform(): void {}
    set(rects: unknown[], borders: typeof drawn.borders): void {
      drawn.rects = rects;
      drawn.borders = borders;
    }
  },
}));

const { RangesliderView } = await import('./view.ts');

const AREA = { x: 50, y: 20, width: 400, height: 200 };
const rects = (): RectItem[] => drawn.rects as RectItem[];

function setup(
  options: {
    slider?: Record<string, unknown>;
    layout?: Record<string, unknown>;
    view?: [number, number];
    y2?: boolean;
  } = {},
) {
  const { slider = {}, layout = {}, view = [2, 6], y2 = false } = options;
  const { fullLayout } = defaults(
    {
      xaxis: { rangeslider: { visible: true, bgcolor: '#fff', ...slider } },
      ...(y2 ? { yaxis2: { overlaying: 'y' } } : {}),
      ...layout,
    },
    y2 ? [{ y: [1] }, { y: [1], yaxis: 'y2' }] : [{ y: [1] }],
  );
  const { axes, subplots } = layoutAxes(fullLayout, AREA, { x: view, y: [2, 8] });
  const mirrors: {
    id: string;
    options: Record<string, unknown> & {
      rect: { x: number; y: number; width: number; height: number };
    };
    set: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
    disposed: boolean;
  }[] = [];
  const chart = {
    destroyed: false,
    previewRanges: vi.fn(),
    commitRanges: vi.fn(() => Promise.resolve()),
  };
  const ctx = {
    fullLayout,
    axes,
    subplots,
    width: 500,
    height: 400,
    chart,
    autorange: (id: string) => (id === 'x' ? [0, 10] : [0, 10]),
    mirrorSubplot: (id: string, given: (typeof mirrors)[number]['options']) => {
      const mirror = {
        id,
        options: given,
        set: vi.fn(),
        dispose: vi.fn(),
        disposed: false,
      };
      mirrors.push(mirror);
      return mirror;
    },
  } as unknown as ComponentDrawContext;
  const slide = new RangesliderView(ctx);
  const rect = mirrors[0]!.options.rect;
  const point = (type: ComponentPointerEvent['type'], p: number, button = 0) => {
    const event = {
      type,
      x: rect.x + p,
      y: rect.y + rect.height / 2,
      button,
    } as ComponentPointerEvent;
    return { handled: slide.handlePointer(event), cursor: event.cursor };
  };
  return { slide, ctx, chart, mirrors, rect, point, axes };
}

let frames: (() => void)[] = [];
beforeEach(() => {
  frames = [];
  vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  vi.stubGlobal('cancelAnimationFrame', (id: number) => {
    frames[id - 1] = () => undefined;
  });
});
afterEach(() => vi.unstubAllGlobals());
const flush = (): void => frames.splice(0).forEach((run) => run());

describe('drawing', () => {
  it('mirrors every subplot of the axis over all the data, the first with the background', () => {
    const { mirrors, rect } = setup({ y2: true });
    expect(mirrors.map(({ id }) => id)).toEqual(['xy', 'xy2']);
    expect(mirrors[0]!.options).toMatchObject({ x: [0, 10], y: [2, 8], background: [1, 1, 1, 1] });
    expect(mirrors[1]!.options).toMatchObject({ background: null, order: 1, rect });
    expect(rect).toMatchObject({ x: AREA.x, width: AREA.width });
    expect(rect.y).toBeGreaterThan(AREA.y + AREA.height);
  });

  it('masks the data on both sides of the window and puts a handle at each end', () => {
    const { rect } = setup();
    const [left, right, min, max] = rects();
    // The view 2–6 of 0–10 is 80–240 of 400 px.
    expect(left).toMatchObject({ x0: rect.x, x1: rect.x + 80, y1: rect.y + rect.height });
    expect(right).toMatchObject({ x0: rect.x + 240, x1: rect.x + 400 });
    expect([min!.x0, min!.x1]).toEqual([rect.x + 78, rect.x + 82]);
    expect([max!.x0, max!.x1]).toEqual([rect.x + 238, rect.x + 242]);
    expect(min!.color).toEqual([1, 1, 1, 1]);
  });

  it('draws no mask when everything is in view, and a border when it has a width', () => {
    const { rect } = setup({ view: [0, 10], slider: { borderwidth: 4, bordercolor: '#f00' } });
    expect(rects()).toHaveLength(3);
    // The border is drawn inside its rect, half of it over the slider.
    expect(rects()[2]).toMatchObject({ x0: rect.x - 2, x1: rect.x + 402 });
    expect(drawn.borders[2]).toEqual({ color: [1, 0, 0, 1], width: 4 });
  });

  it('lifts the window and recolors the handles on a dark slider', () => {
    setup({ slider: { bgcolor: '#000' }, layout: { font: { color: '#0f0' } } });
    expect(rects()[2]!.color).toEqual([1, 1, 1, 0.05]);
    expect(rects()[3]!.color).toEqual([0, 1, 0, 1]);
    expect(drawn.borders[3]!.color).toEqual([0, 0, 0, 1]);
  });

  it.each([
    ['auto', undefined, [0, 10], [0.2, 0.2]],
    ['fixed', [2, 12], [2, 12], [0.4, 0]],
  ])('shades what is out of the y range with rangemode %s', (rangemode, range, y, share) => {
    const { mirrors, rect } = setup({ slider: { yaxis: { rangemode, range } } });
    expect(mirrors[0]!.options.y).toEqual(y);
    const shades = rects().filter(({ color }) => color[3] === 0.2);
    const heights = shades.map(({ y0, y1 }) => (y1 - y0) / rect.height);
    expect(heights).toHaveLength(share.filter(Boolean).length);
    heights.forEach((height, i) => expect(height).toBeCloseTo(share[i]!));
  });

  it('spans its own range when it has one, widened to the view', () => {
    const { mirrors, axes } = setup({ slider: { range: [4, 20] } });
    expect(mirrors[0]!.options.x).toEqual([2, 20]);
    expect((axes.get('x')!.full.rangeslider as { range: unknown }).range).toEqual([2, 20]);
  });

  it('moves its mirrors on an update and drops them with the slider', () => {
    const { slide, ctx, mirrors, axes } = setup();
    slide.update(ctx);
    expect(mirrors).toHaveLength(1);
    expect(mirrors[0]!.set).toHaveBeenCalledOnce();
    (axes.get('x')!.full.rangeslider as { visible: boolean }).visible = false;
    slide.update(ctx);
    expect(mirrors[0]!.dispose).toHaveBeenCalledOnce();
    expect(rects()).toEqual([]);
  });

  it('frees its mirrors when disposed', () => {
    const { slide, mirrors } = setup();
    slide.dispose();
    expect(mirrors[0]!.dispose).toHaveBeenCalledOnce();
  });
});

describe('pointer', () => {
  it('shows what a press would grab', () => {
    const { point } = setup();
    expect(point('move', 80).cursor).toBe('col-resize');
    expect(point('move', 240).cursor).toBe('col-resize');
    expect(point('move', 160).cursor).toBe('ew-resize');
    expect(point('move', 350).cursor).toBe('pointer');
  });

  it('keeps double clicks from the chart, and leaves it the wheel and everything outside', () => {
    const { point, slide } = setup();
    expect(point('dblclick', 160).handled).toBe(true);
    expect(point('wheel', 160).handled).toBe(false);
    expect(slide.handlePointer({ type: 'down', x: 100, y: 100 } as ComponentPointerEvent)).toBe(
      false,
    );
  });

  it.each([
    ['the window', 160, 40, [3, 7]],
    ['its start', 80, 40, [3, 6]],
    ['its end', 240, 40, [2, 7]],
    ['the background, to draw a new window', 300, 80, [7.5, 9.5]],
  ])('drags %s: previews once a frame and commits on release', (_what, from, by, range) => {
    const { point, chart } = setup();
    point('down', from);
    point('move', from + by / 2);
    point('move', from + by);
    expect(chart.previewRanges).not.toHaveBeenCalled();
    flush();
    expect(chart.previewRanges).toHaveBeenCalledExactlyOnceWith({ x: range });
    expect(point('up', from + by).handled).toBe(true);
    expect(chart.commitRanges).toHaveBeenCalledExactlyOnceWith({ x: range });
  });

  it('keeps the direction of a reversed axis', () => {
    const { point, chart } = setup({ view: [6, 2] });
    // Drawn from 10 to 0, so moving right goes down.
    point('down', 240);
    point('move', 280);
    point('up', 280);
    expect(chart.commitRanges).toHaveBeenCalledExactlyOnceWith({ x: [5, 1] });
  });

  it('ignores a move of three pixels and other buttons', () => {
    const { point, chart } = setup();
    point('down', 160);
    point('move', 163);
    point('up', 163);
    point('down', 160, 2);
    point('move', 200);
    flush();
    expect(chart.previewRanges).not.toHaveBeenCalled();
    expect(chart.commitRanges).not.toHaveBeenCalled();
  });

  it('centers the window on a click outside it, and not on a click in it', () => {
    const { point, chart } = setup();
    const click = (p: number): void => {
      point('down', p);
      point('up', p);
      point('click', p);
    };
    click(160);
    expect(chart.commitRanges).not.toHaveBeenCalled();
    click(300);
    expect(chart.commitRanges).toHaveBeenCalledExactlyOnceWith({ x: [5.5, 9.5] });
  });

  it('goes back to the first range when the gesture is cancelled', () => {
    const { point, chart } = setup();
    point('down', 160);
    point('move', 200);
    expect(point('leave', 200).handled).toBe(false);
    flush();
    expect(chart.previewRanges).toHaveBeenCalledExactlyOnceWith({ x: [2, 6] });
    expect(chart.commitRanges).not.toHaveBeenCalled();
  });

  it('commits nothing on a destroyed chart', () => {
    const { point, chart } = setup();
    point('down', 160);
    point('move', 200);
    chart.destroyed = true;
    point('up', 200);
    expect(chart.commitRanges).not.toHaveBeenCalled();
  });
});
