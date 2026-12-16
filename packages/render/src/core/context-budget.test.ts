import { afterEach, describe, expect, it } from 'vitest';
import {
  contextBudget,
  hasDedicatedContextSlot,
  MAX_WEBGL_CONTEXTS,
  reserveWebGLContext,
  createBudgetedRenderer,
  dedicatedContextCount,
  type ContextOwner,
} from './context-budget.ts';
import type { RendererDriver } from './renderer-driver.ts';
import { vi } from 'vitest';

const releases: (() => void)[] = [];
const reserve = (owner: ContextOwner) => {
  const release = reserveWebGLContext(owner);
  releases.push(release);
  return release;
};
afterEach(() => {
  for (const release of releases.splice(0)) release();
  expect(contextBudget().total).toBe(0);
});

describe('one WebGL context budget', () => {
  it('reserves before factory calls, releases failures and ignores non-WebGL drivers', () => {
    const error = new Error('WebGL unavailable');
    expect(() =>
      createBudgetedRenderer(
        () => {
          throw error;
        },
        {},
        'chart',
      ),
    ).toThrow(error);
    expect(contextBudget().total).toBe(0);
    const fake = createBudgetedRenderer(() => ({}) as RendererDriver, {}, 'chart');
    expect(contextBudget().total).toBe(0);
    fake.release();
    const native = createBudgetedRenderer(
      () => ({ isWebGLRenderer: true }) as unknown as RendererDriver,
      {},
      'shared',
    );
    releases.push(native.release);
    expect(contextBudget().shared).toBe(1);
    for (let i = 0; i < 6; i++) reserve('map');
    const factory = vi.fn(() => ({}) as RendererDriver);
    expect(() => createBudgetedRenderer(factory, {}, 'chart')).toThrow('budget is exhausted');
    expect(factory).not.toHaveBeenCalled();
  });
  it('counts maps and charts together, keeping the final slot for shared rendering', () => {
    for (let i = 0; i < MAX_WEBGL_CONTEXTS - 1; i++) reserve(i < 3 ? 'chart' : 'map');
    expect(contextBudget()).toEqual({ chart: 3, map: 3, shared: 0, total: 6, limit: 7 });
    expect(dedicatedContextCount()).toBe(3);
    expect(hasDedicatedContextSlot()).toBe(false);
    expect(() => reserve('chart')).toThrow('budget is exhausted');
    expect(() => reserve('map')).toThrow('budget is exhausted');
    reserve('shared');
    expect(contextBudget().total).toBe(7);
    expect(() => reserve('shared')).toThrow('budget is exhausted');
  });

  it('uses remaining slots when a shared renderer already exists', () => {
    reserve('shared');
    for (let i = 0; i < 6; i++) reserve('map');
    expect(contextBudget().total).toBe(7);
    expect(hasDedicatedContextSlot()).toBe(false);
  });

  it('releases exactly once and reuses a slot after failed construction or teardown', () => {
    const release = reserve('chart');
    try {
      throw new Error('constructor failed');
    } catch {
      release();
    }
    release();
    expect(contextBudget().chart).toBe(0);
    const shared = reserve('shared');
    reserve('map');
    shared();
    expect(contextBudget()).toMatchObject({ map: 1, shared: 0, total: 1 });
    expect(hasDedicatedContextSlot()).toBe(true);
  });

  it('returns a snapshot and rejects unrecognized owners', () => {
    const before = contextBudget();
    reserve('chart');
    expect(before.total).toBe(0);
    expect(() => reserveWebGLContext('typo' as ContextOwner)).toThrow('Unknown');
  });
});
