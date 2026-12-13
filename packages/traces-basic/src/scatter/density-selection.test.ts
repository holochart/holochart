import type { FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it, vi } from 'vitest';
import type {
  HoverContext,
  SelectionEventData,
  SelectionQuery,
  SubplotInfo,
  TraceModule,
} from '@mk7s/holochart-runtime';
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

function readResult<T>() {
  let finish!: (value: T) => void;
  const read = new Promise<T>((done) => {
    finish = done;
  });
  return { read, finish };
}

const readBins = () => readResult<SelectionEventData['bins']>();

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

  it('selects the top occupied pixel and drops a superseded click', async () => {
    const stale = readResult<typeof bin | null>();
    const low = readResult<typeof bin | null>();
    const high = readResult<typeof bin | null>();
    const pick = vi
      .fn()
      .mockReturnValueOnce(stale.read)
      .mockReturnValueOnce(low.read)
      .mockReturnValueOnce(high.read);
    const provider = pagedSelectionEvents(() => undefined, pick);
    const delivered = readResult<void>();
    const events = {
      emit: vi.fn(() => {
        delivered.finish();
        return true;
      }),
    };
    const rect = { x: 10, y: 20, height: 30 };
    const module = { selectPoints: () => [] } as unknown as TraceModule;
    const first = { index: 0, skip: false, calc: 0, rect, module, trace: {} as FullTrace };
    const second = { ...first, index: 1, calc: 1 };
    const host = {
      events,
      select: vi.fn(),
      clearSelection: vi.fn(() => false),
      entries: vi.fn().mockReturnValueOnce([first]).mockReturnValueOnce([first, second]),
    };
    const subplot = {} as SubplotInfo;
    const drag = { subplot, zone: 'plot', shift: false };
    const event = {} as PointerEvent;
    const clickFinder = { count: 0, found: [], subplot: undefined };
    const click = (px: number, py: number) =>
      provider.click({ host, clickFinder, px, py }, event, drag, 'closest');

    expect(click(12, 46)).toBe(true);
    expect(click(13, 45)).toBe(true);
    expect(pick.mock.calls).toEqual([
      [0, 0, 2, 4],
      [0, 0, 3, 5],
      [1, 1, 3, 5],
    ]);
    stale.finish(bin);
    low.finish(bin);
    const winner = { ...bin, curveNumber: 1 };
    high.finish(winner);
    await delivered.read;

    expect(host.select).toHaveBeenCalledExactlyOnceWith(
      new Map([
        [0, []],
        [1, []],
      ]),
    );
    expect(events.emit).toHaveBeenCalledExactlyOnceWith('selected', {
      points: [],
      bins: [winner],
      event,
    });
  });
});
