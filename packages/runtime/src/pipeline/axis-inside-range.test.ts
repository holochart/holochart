import { describe, expect, it, vi } from 'vitest';
import { extendInsideRanges } from './axis-inside-range.ts';
import type { ChartState } from './state.ts';

/** A linear axis slot with just what `extendInsideRanges` reads. */
function axis(id: string, full: Record<string, unknown>, range: [number, number] = [0, 10]) {
  const scale = {
    length: 400,
    range,
    breaks: undefined,
    definition: undefined,
    r2l: (value: unknown) => Number(value),
    setRange: vi.fn((start: number, end: number) => {
      scale.range = [start, end];
    }),
  };
  return {
    id,
    scale,
    full: {
      anchor: 'free',
      visible: true,
      showticklabels: true,
      ticklabelposition: 'outside',
      side: 'left',
      ...full,
    } as Record<string, unknown>,
  };
}

type Slot = ReturnType<typeof axis>;

function state(
  slots: readonly Slot[],
  layout: Record<string, unknown>,
  depth: (slot: Slot) => number = () => 40,
): ChartState {
  return {
    full: { fullLayout: layout },
    registry: { getComponent: () => ({ insideLabelDepth: depth }) },
    axes: new Map(slots.map((slot) => [slot.id, slot])),
  } as unknown as ChartState;
}

const size = { width: 600, height: 400 };

describe('extendInsideRanges', () => {
  it('works without match or constraint groups in the full layout', () => {
    const x = axis('x', { side: 'bottom' });
    const y = axis('y', { anchor: 'x', ticklabelposition: 'inside', side: 'left' });
    extendInsideRanges(state([x, y], { _insideRangeAxes: ['x'] }), size);
    // 40 px of 400 go to the labels, so 360 px still show the original 10 units.
    expect(x.scale.range[0]).toBeCloseTo(-40 / 36);
    expect(x.scale.range[1]).toBe(10);
    expect(x.full['range']).toEqual(x.scale.range);
  });

  it('keeps the deepest label inset on each side of the anchor', () => {
    const x = axis('x', {});
    const left = axis('y', { anchor: 'x', ticklabelposition: 'inside', side: 'left' });
    const right = axis('y2', { anchor: 'x', ticklabelposition: 'inside top', side: 'right' });
    const deeper = axis('y3', { anchor: 'x', ticklabelposition: 'inside', side: 'left' });
    const depths = new Map<Slot, number>([
      [left, 20],
      [right, 30],
      [deeper, 50],
    ]);
    const runtime = state(
      [x, left, right, deeper],
      { _insideRangeAxes: ['x'], _axisMatchGroups: [], _axisConstraintGroups: [] },
      (slot) => depths.get(slot) ?? 0,
    );
    extendInsideRanges(runtime, size);
    const unitsPerPixel = 10 / (400 - 50 - 30);
    expect(x.scale.range[0]).toBeCloseTo(-50 * unitsPerPixel);
    expect(x.scale.range[1]).toBeCloseTo(10 + 30 * unitsPerPixel);
  });

  it('leaves a range alone when it cannot be extended to finite values', () => {
    const x = axis('x', {}, [Number.NaN, 10]);
    const y = axis('y', { anchor: 'x', ticklabelposition: 'inside' });
    extendInsideRanges(state([x, y], { _insideRangeAxes: ['x'] }), size);
    expect(x.scale.setRange).not.toHaveBeenCalled();
  });

  it('ignores labels without depth and insets that leave no room', () => {
    const x = axis('x', {});
    const y = axis('y', { anchor: 'x', ticklabelposition: 'inside' });
    extendInsideRanges(
      state([x, y], { _insideRangeAxes: ['x'] }, () => 0),
      size,
    );
    extendInsideRanges(
      state([x, y], { _insideRangeAxes: ['x'] }, () => 400),
      size,
    );
    expect(x.scale.setRange).not.toHaveBeenCalled();
  });

  it('skips axes whose labels are hidden, outside or linked to other axes', () => {
    const x = axis('x', {});
    const hidden = axis('y', { anchor: 'x', ticklabelposition: 'inside', visible: false });
    const noLabels = axis('y2', {
      anchor: 'x',
      ticklabelposition: 'inside',
      showticklabels: false,
    });
    const outside = axis('y3', { anchor: 'x' });
    const linked = axis('y4', { anchor: 'x', ticklabelposition: 'inside' });
    const runtime = state([x, hidden, noLabels, outside, linked], {
      _insideRangeAxes: ['x'],
      _axisMatchGroups: [{ y4: true, y5: true }],
    });
    extendInsideRanges(runtime, size);
    expect(x.scale.setRange).not.toHaveBeenCalled();
  });

  it('does nothing without inside ranges or a label measure', () => {
    const x = axis('x', {});
    const y = axis('y', { anchor: 'x', ticklabelposition: 'inside' });
    extendInsideRanges(state([x, y], {}), size);
    const noMeasure = {
      ...state([x, y], { _insideRangeAxes: ['x'] }),
      registry: { getComponent: () => ({}) },
    } as unknown as ChartState;
    extendInsideRanges(noMeasure, size);
    extendInsideRanges({ ...noMeasure, full: undefined } as unknown as ChartState, size);
    expect(x.scale.setRange).not.toHaveBeenCalled();
  });
});
