// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ValidationError } from '@mk7s/holochart-core';
import type { A11yMirror } from '../a11y/mirror.ts';
import { pipeline } from '../__testing__/pipeline.ts';
import { schedule, drain, checkpoint, restore } from './scheduler.ts';
import { run } from './run.ts';
import { emptyPlan } from './update-plan.ts';

vi.mock('./run.ts', () => ({
  run: vi.fn(),
  defaults: vi.fn(),
  calcdataOf: vi.fn(),
  calcContext: vi.fn(),
}));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
  vi.mocked(run).mockReset();
});

describe('pipeline scheduler', () => {
  it('batches edits in one microtask and emits their events after the frame', async () => {
    const { state, chart, flush } = pipeline();
    const after = vi.fn(() => expect(flush).toHaveBeenCalled());
    const afterplot = vi.fn();
    state.events.on('afterplot', afterplot);
    const first = schedule(state, (p) => {
      p.layout.add('ticks');
      p.after.push(after);
    });
    const second = schedule(state, (p) => p.traces.set(0, new Set(['style'])));
    expect(run).not.toHaveBeenCalled();
    expect(await first).toBe(chart);
    expect(await second).toBe(chart);
    expect(run).toHaveBeenCalledOnce();
    expect(vi.mocked(run).mock.calls[0]![1]).toMatchObject({
      layout: new Set(['ticks']),
      traces: new Map([[0, new Set(['style'])]]),
    });
    expect(after).toHaveBeenCalledOnce();
    expect(afterplot).toHaveBeenCalledOnce();
    expect(state.plan).toBeNull();
  });

  it('retains the original waiter when a resumed draw schedules a follow-up', async () => {
    const { state, chart } = pipeline();
    const order: string[] = [];
    let follow: Promise<unknown> | undefined;
    vi.mocked(run)
      .mockImplementationOnce(async () => {
        await Promise.resolve();
        follow = schedule(state, (plan) => plan.layout.add('layout'));
      })
      .mockImplementationOnce(() => {
        order.push('follow-up draw');
      });
    state.events.on('afterplot', () => order.push('afterplot'));

    const initial = schedule(state, (plan) => {
      plan.layout.add('calc');
    });
    expect(await initial).toBe(chart);
    expect(await follow).toBe(chart);
    expect(order).toEqual(['afterplot', 'follow-up draw', 'afterplot']);
  });

  it('rejects a malformed call without losing another pending update', async () => {
    const { state, chart } = pipeline();
    const first = schedule(state, (p) => p.layout.add('layout'));
    const broken = schedule(state, () => {
      throw new Error('bad path');
    });
    await expect(broken).rejects.toThrow('bad path');
    expect(await first).toBe(chart);
    expect(run).toHaveBeenCalledOnce();
  });

  it('closes a plan opened by a call that fails before the microtask is queued', async () => {
    const { state } = pipeline({ data: [{ x: [1] }] });
    const before = state.figure;
    await expect(
      schedule(state, () => {
        throw new Error('bad path');
      }),
    ).rejects.toThrow('bad path');
    expect(state.figure).toEqual(before);
    expect(state.plan).toBeNull();
    expect(state.before).toBeUndefined();
    expect(state.scheduled).toBe(false);
    expect(run).not.toHaveBeenCalled();
  });

  it('rolls back a rejected strict-mode batch and rejects every batched caller', async () => {
    const { state } = pipeline({ data: [{ x: [1] }] });
    const before = checkpoint(state).figure;
    const error = new ValidationError({
      path: 'data[0].x',
      message: 'invalid',
      value: 'bad',
      code: 'invalid-value',
      severity: 'error',
    });
    vi.mocked(run).mockImplementationOnce(() => {
      throw error;
    });
    const edits = [
      schedule(state, (p) => {
        state.figure.data[0] = { x: 'bad' };
        p.edited = true;
      }),
      schedule(state, (p) => p.layout.add('ticks')),
    ];
    const results = await Promise.allSettled(edits);
    expect(results).toEqual([
      { status: 'rejected', reason: error },
      { status: 'rejected', reason: error },
    ]);
    expect(state.figure).toEqual(before);
    expect(state.figure.data).toEqual([{ x: [1] }]);
  });

  it('preserves resize and font work after rolling back rejected edits', async () => {
    const { state } = pipeline();
    const before = checkpoint(state);
    const plan = emptyPlan();
    plan.resize = plan.fonts = true;
    restore(state, plan, before);
    expect(state.plan).toMatchObject({ resize: true, fonts: true, layout: new Set(['layout']) });
    await schedule(state, () => undefined);
    expect(run).toHaveBeenCalledOnce();
  });

  it('ignores inaccessible-description failures and still settles the update', async () => {
    const { state, chart } = pipeline();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const afterInitialPaint = vi.fn();
    state.a11y = {
      invalidate: () => {
        throw new Error('description failed');
      },
      afterInitialPaint,
    } as unknown as A11yMirror;
    expect(await schedule(state, () => undefined)).toBe(chart);
    expect(afterInitialPaint).toHaveBeenCalledOnce();
    expect(warn).toHaveBeenCalledWith(
      'holochart: updating the accessible description failed',
      expect.any(Error),
    );
  });

  it('rejects draw failures and suppresses afterplot for animation tween frames', async () => {
    const { state, chart } = pipeline();
    vi.mocked(run).mockImplementationOnce(() => {
      throw new Error('draw failed');
    });
    await expect(schedule(state, () => undefined)).rejects.toThrow('draw failed');
    const afterplot = vi.fn();
    state.events.on('afterplot', afterplot);
    expect(
      await schedule(state, (p) => {
        p.tween = true;
      }),
    ).toBe(chart);
    expect(afterplot).not.toHaveBeenCalled();
  });

  it('settles queued work after destruction, rejects new calls, and tolerates an empty drain', async () => {
    const { state, chart } = pipeline();
    const first = schedule(state, () => undefined);
    state.destroyed = true;
    expect(await first).toBe(chart);
    await expect(schedule(state, () => undefined)).rejects.toThrow('destroyed');
    restore(state, emptyPlan(), undefined);
    drain(state);
    expect(run).not.toHaveBeenCalled();
  });
});

describe('scheduler draw failure and shutdown', () => {
  it('rejects callers if the final frame flush fails', async () => {
    const { state, flush } = pipeline();
    flush.mockImplementation(() => {
      throw new Error('frame failed');
    });
    await expect(schedule(state, () => undefined)).rejects.toThrow('frame failed');
    expect(state.running).toBeNull();
  });
});
