import { expect, it, vi } from 'vitest';
import type { Primitive } from '@mk7s/holochart-render';
import { deferred } from './__testing__/pipeline.ts';
import type { TracePlotContext, TraceRenderer } from './contracts/trace.ts';
import { createLazyTraceRenderer } from './lazy-view.ts';

it('releases the readiness primitive when a nested lazy view is disposed while loading', async () => {
  const { promise, resolve } = deferred<TraceRenderer<unknown>>();
  const lazy = createLazyTraceRenderer('test', () => promise);
  const add = vi.fn<(primitive: Primitive<unknown> & { ready: Promise<void> }) => void>();
  const remove = vi.fn();
  const ctx = { add, remove } as unknown as TracePlotContext<unknown>;
  const view = lazy.create(ctx);
  const hold = add.mock.calls[0]?.[0];
  expect(hold).toBeDefined();

  view.dispose?.();
  expect(remove.mock.calls).toEqual([[hold]]);
  const create = vi.fn();
  resolve({ create });
  await hold?.ready;
  expect(create).not.toHaveBeenCalled();
  expect(remove.mock.calls).toEqual([[hold]]);
});
