/** Subplot drawing that loads on first use: what a chart waits for, and what happens on failure. */
import type { ComponentDrawContext, ComponentUpdatePlan } from '@mk7s/holochart-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { lazyComponentRenderer } from './lazy-component.ts';

const PLAN = {} as ComponentUpdatePlan;

function setup(used = true) {
  const added: { ready?: Promise<void> }[] = [];
  const ctx = {
    fullLayout: { used },
    add: vi.fn((p: object) => added.push(p)),
    remove: vi.fn((p: object) => added.splice(added.indexOf(p), 1)),
    invalidate: vi.fn(),
  };
  const view = { update: vi.fn(), dispose: vi.fn(), handlePointer: vi.fn(() => true) };
  const create = vi.fn(() => view);
  const fetch = vi.fn(() => Promise.resolve({ create }));
  const renderer = lazyComponentRenderer(
    (c) => (c.fullLayout as { used?: boolean }).used === true,
    fetch as never,
  );
  return { added, ctx, view, create, fetch, renderer, draw: ctx as never as ComponentDrawContext };
}

afterEach(() => vi.restoreAllMocks());

describe('lazyComponentRenderer', () => {
  it('loads nothing until a figure uses the component', async () => {
    const t = setup(false);
    const view = t.renderer.create(t.draw);
    view.update(t.draw, PLAN);
    expect(t.fetch).not.toHaveBeenCalled();
    t.ctx.fullLayout.used = true;
    view.update(t.draw, PLAN);
    view.update(t.draw, PLAN);
    expect(t.fetch).toHaveBeenCalledTimes(1);
    await t.added[0]!.ready;
    expect(t.create).toHaveBeenCalledTimes(1);
  });

  it('keeps the chart waiting, then hands everything to the loaded view', async () => {
    const t = setup();
    const view = t.renderer.create(t.draw);
    expect(view.handlePointer!({} as never)).toBe(false);
    await t.added[0]!.ready;
    expect(t.added).toEqual([]);
    expect(t.ctx.invalidate).toHaveBeenCalledTimes(1);
    view.update(t.draw, PLAN);
    expect(t.view.update).toHaveBeenCalledTimes(1);
    expect(view.handlePointer!({} as never)).toBe(true);
    view.dispose!();
    expect(t.view.dispose).toHaveBeenCalledTimes(1);
    // The code is there for the next chart.
    expect(t.renderer.create(t.draw)).toBe(t.view);
  });

  it('creates no view for a chart destroyed while the code loads', async () => {
    const t = setup();
    const view = t.renderer.create(t.draw);
    const { ready } = t.added[0]!;
    view.dispose!();
    await ready;
    expect(t.create).not.toHaveBeenCalled();
    expect(t.ctx.invalidate).not.toHaveBeenCalled();
  });

  it('reports a failed load and tries again on the next draw', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    const t = setup();
    t.fetch.mockRejectedValueOnce(new Error('offline'));
    const view = t.renderer.create(t.draw);
    await t.added[0]!.ready;
    expect(error).toHaveBeenCalledTimes(1);
    view.update(t.draw, PLAN);
    await t.added[0]!.ready;
    expect(t.create).toHaveBeenCalledTimes(1);
  });
});
