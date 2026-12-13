import { describe, expect, it, vi } from 'vitest';
import type { HoverContext, SelectionEventData, SelectionQuery } from '@mk7s/holochart-runtime';
import { densitySelection, pagedSelectionEvents } from './density-selection.ts';

const transform = { scaleX: 1, scaleY: 1, offsetX: 0, offsetY: 0 };

describe('paged density selection spans', () => {
  it('clips inclusive box bounds to device pixels with reversed axes', () => {
    const region = densitySelection(
      [{ kind: 'rect', x: [1.25, 4], y: [-Infinity, Infinity] }],
      { ...transform, scaleX: -1, offsetX: 3 },
      2,
      7,
      4,
    );
    expect(region).toMatchObject({ x: 0, y: 0, width: 4, height: 4 });
    expect(region?.spans(0)).toEqual([[0, 4]]);
    expect(region?.spans(4)).toEqual([]);
  });

  it.each([1, -1])('turns a concave lasso into occupied spans with x scale %i', (scaleX) => {
    const region = densitySelection(
      [
        {
          kind: 'lasso',
          x: [0, 3],
          y: [0, 3],
          polygon: [
            [0, 0],
            [3, 0],
            [3, 3],
            [2, 3],
            [2, 1],
            [1, 1],
            [1, 3],
            [0, 3],
          ],
        },
      ],
      { ...transform, scaleX, offsetX: scaleX === 1 ? 0 : 3 },
      1,
      4,
      4,
    );
    expect(region).toMatchObject({ x: 0, y: 0, width: 3, height: 3 });
    expect(region?.spans(0)).toEqual([[0, 3]]);
    expect(region?.spans(1)).toEqual([
      [0, 1],
      [2, 3],
    ]);
    expect(region?.spans(2)).toEqual([
      [0, 1],
      [2, 3],
    ]);
  });
});

const bin = { curveNumber: 0, row: 1, column: 2, count: 3 };
const query: SelectionQuery = { kind: 'rect', x: [0, 1], y: [0, 1] };
const resolve = (calc: number) => ({ calc, ctx: {} as HoverContext });

function readBins() {
  let finish!: (value: SelectionEventData['bins']) => void;
  const read = new Promise<SelectionEventData['bins']>((done) => {
    finish = done;
  });
  return { read, finish };
}

describe('paged density selection events', () => {
  it('emits after reading the GPU bins', async () => {
    const { read, finish } = readBins();
    const provider = pagedSelectionEvents(() => read);
    let delivered!: () => void;
    const received = new Promise<void>((done) => {
      delivered = done;
    });
    const emit = vi.fn(() => {
      delivered();
      return true;
    });
    provider.emit(
      { emit, has: () => true },
      { points: [], range: { x: [0, 1] } },
      query,
      new Map([[0, []]]),
      resolve,
    );
    expect(emit).not.toHaveBeenCalled();
    finish([bin]);
    await received;
    expect(emit).toHaveBeenCalledExactlyOnceWith('selected', {
      points: [],
      bins: [bin],
      range: { x: [0, 1] },
    });
  });

  it('drops results after cancellation or a newer committed selection', async () => {
    const first = readBins();
    const second = readBins();
    const latest = readBins();
    const reads = [first, second, latest];
    const provider = pagedSelectionEvents((_calc, _ctx, index) => reads[index]!.read);
    let delivered!: () => void;
    const received = new Promise<void>((done) => {
      delivered = done;
    });
    const events = {
      has: () => true,
      emit: vi.fn(() => {
        delivered();
        return true;
      }),
    };
    provider.emit(events, { points: [] }, query, new Map([[0, []]]), resolve);
    provider.cancel(events);
    provider.emit(events, { points: [] }, query, new Map([[1, []]]), resolve);
    provider.emit(events, { points: [] }, query, new Map([[2, []]]), resolve);
    first.finish([bin]);
    second.finish([bin]);
    const current = { ...bin, curveNumber: 2 };
    latest.finish([current]);
    await received;
    expect(events.emit).toHaveBeenCalledExactlyOnceWith('selected', {
      points: [],
      bins: [current],
    });
  });
});
