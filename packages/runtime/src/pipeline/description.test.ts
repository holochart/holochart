// @vitest-environment jsdom
import { afterEach, describe as suite, expect, it, vi } from 'vitest';
import { pipeline } from '../__testing__/pipeline.ts';
import { createDotsModule } from '../__testing__/fakes.ts';
import { defaults } from './run.ts';
import { describe, fallbackText, loadSummary, onFontsChanged } from './description.ts';
import { insights } from './insights.ts';
import { schedule } from './scheduler.ts';
import type { A11yMirror } from '../a11y/mirror.ts';
import type { TraceSlot } from './types.ts';
import type { TraceA11yParts } from '../contracts.ts';

vi.mock('../a11y/summary.ts', () => {
  throw new Error('summary chunk unavailable');
});
vi.mock('./scheduler.ts', () => ({
  schedule: vi.fn(() => Promise.reject(new Error('destroyed while scheduling'))),
}));

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
  document.body.replaceChildren();
});

suite('description stage', () => {
  it('has no description before defaults, but provides a GPU-free fallback', () => {
    const { state } = pipeline({
      data: [{ type: 'dots', x: [1], y: [2] }],
      layout: { title: { text: 'Example' } },
    });
    expect(describe(state)).toBeUndefined();
    expect(fallbackText(state)[0]).toContain('Example');
    state.style = {
      withStyleFunctions: () => {
        throw new Error('user style');
      },
    } as unknown as NonNullable<typeof state.style>;
    expect(fallbackText(state)).toEqual([]);
  });

  it('does not evaluate a style or expose attacker-controlled text before untrusted input is guarded', () => {
    const { state } = pipeline({
      layout: { title: { text: 'Private draft' } },
      config: { untrusted: true },
    });
    expect(fallbackText(state)).toEqual([]);
  });

  it('does not load chart insights before defaults', async () => {
    await expect(insights(pipeline().state, [])).resolves.toBeUndefined();
  });

  it('continues describing a chart when the generated summary chunk fails to load', async () => {
    const { state } = pipeline();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    loadSummary(state);
    await state.summaryLoad;
    expect(state.summarize).toBeNull();
    expect(warn).toHaveBeenCalledWith(
      'holochart: loading the chart summary failed',
      expect.any(Error),
    );
    state.full = defaults(state, {}, false);
    expect(describe(state)?.summary).toBe('Empty chart.');
  });

  it('refreshes the description when lazy trace descriptions arrive, except after destroy', async () => {
    const { state, log } = pipeline({ data: [{ type: 'dots', x: [1], y: [2] }] });
    const update = vi.fn();
    state.a11y = { update } as unknown as A11yMirror;
    state.full = defaults(state, state.figure, false);
    for (const destroyed of [false, true]) {
      const parts: TraceA11yParts = {
        dots: { describe: () => ({ kind: 'dots', name: 'Points', summary: 'One point.' }) },
      };
      const module = { ...createDotsModule(log), a11y: () => Promise.resolve(parts) };
      state.traces = [{ module, calc: {}, hasCalc: true } as unknown as TraceSlot];
      state.destroyed = destroyed;
      describe(state);
      await state.partsLoad;
    }
    expect(update).toHaveBeenCalledOnce();
  });

  it('ignores font notifications after destroy and handles a rejected follow-up update', async () => {
    const { state } = pipeline();
    onFontsChanged(state);
    await Promise.resolve();
    expect(schedule).toHaveBeenCalledOnce();
    state.destroyed = true;
    onFontsChanged(state);
    expect(schedule).toHaveBeenCalledOnce();
  });
});
