// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { pipeline } from '../__testing__/pipeline.ts';
import { SubplotMirrors } from '../mirror.ts';
import { ChartState } from './state.ts';
import { registry } from '../registry.ts';
import { defaults } from './run.ts';
import type { TraceSlot } from './types.ts';

vi.mock('../mirror.ts', () => ({ SubplotMirrors: vi.fn(function () {}) }));

afterEach(() => {
  document.body.replaceChildren();
  vi.clearAllMocks();
});

it('keeps mirror callbacks live across defaults and calc changes, including the undrawn state', () => {
  const { chart, container } = pipeline();
  const state = new ChartState(chart, container, {}, {});
  expect(state.registry).toBe(registry);
  const host = vi.mocked(SubplotMirrors).mock.calls.at(-1)![0];
  expect(host.fullLayout()).toBeUndefined();
  expect(host.fullData()).toEqual([]);
  expect(host.trace(0)).toBeUndefined();
  expect(host.selection(0)).toBeNull();
  expect(host.subplot('xy')).toBeUndefined();
  expect(host.plotArea()).toBe(state.plotArea);
  expect(() => host.root()).toThrow('destroyed');
  state.full = defaults(state, {}, false);
  expect(host.fullLayout()).toBe(state.full.fullLayout);
  expect(host.fullData()).toBe(state.full.fullData);
  state.traces = [{ calc: 42, hasCalc: true, module: undefined }] as TraceSlot[];
  expect(host.trace(0)).toEqual({ calc: 42, module: undefined });
});
