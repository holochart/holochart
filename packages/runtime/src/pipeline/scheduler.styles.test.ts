// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest';
import { pipeline } from '../__testing__/pipeline.ts';
import { schedule } from './scheduler.ts';
import { run } from './run.ts';

vi.mock('../style/styles.ts', () => {
  throw new Error('style chunk unavailable');
});
vi.mock('./run.ts', () => ({ run: vi.fn() }));

afterEach(() => {
  document.body.replaceChildren();
  vi.restoreAllMocks();
});

it('draws and settles with ordinary defaults if loading style rules fails', async () => {
  const { state, chart } = pipeline({ data: [{ styleRules: [] }] });
  const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  expect(await schedule(state, () => undefined)).toBe(chart);
  expect(state.style).toBeNull();
  expect(warn).toHaveBeenCalledWith('holochart: loading style rules failed', expect.any(Error));
  expect(run).toHaveBeenCalledOnce();
});
