import { expect, it, vi } from 'vitest';
import { drawSpikes } from './draw-spikes.ts';
import type { InteractionState } from './state.ts';
import { NO_SPIKES, spikeGeometry } from '../spikes.ts';

vi.mock('../spikes.ts', async (load) => {
  const actual = await load<typeof import('../spikes.ts')>();
  return { ...actual, spikeGeometry: vi.fn(() => actual.NO_SPIKES) };
});

it('derives the axes and plot area for hosts without the optional spike layout readers', () => {
  const xaxis = { id: 'x', full: { showspikes: true } };
  const yaxis = { id: 'y', full: { showspikes: true } };
  const subplot = { xaxis, yaxis };
  const entry = {
    module: { categories: [] },
    subplot,
    index: 0,
    trace: {},
    rect: { x: 0, y: 0, width: 100, height: 60 },
  };
  const point = { px: 50, py: 30, pointIndex: 0, color: '#000' };
  const showSpikes = vi.fn();
  const host = {
    fullLayout: () => ({}),
    layer: { showSpikes },
    subplots: () => [subplot],
    size: () => ({ width: 100, height: 60 }),
  };
  const state = {
    host,
    settings: { spikedistance: -1 },
    finder: { found: [{ entry, point }], count: 1 },
  } as unknown as InteractionState;
  drawSpikes(state, 'closest', 50, 30, false);
  expect(spikeGeometry).toHaveBeenCalledWith(
    {
      fullLayout: {},
      axes: new Map([
        ['x', xaxis],
        ['y', yaxis],
      ]),
      subplots: [subplot],
      plotArea: { x: 0, y: 0, width: 100, height: 60 },
    },
    expect.objectContaining({ v: expect.objectContaining({ x: 50, y: 30, color: '#000' }) }),
    { x: 50, y: 30 },
  );
  expect(showSpikes).toHaveBeenCalledWith(NO_SPIKES);
});
