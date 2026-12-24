import { describe, expect, it, vi } from 'vitest';
import type { InteractionState } from './state.ts';

describe('lazy spike drawing', () => {
  it('skips charts without spikes, shares an in-flight load and retries after a blocked chunk', async () => {
    vi.resetModules();
    const failure = new Error('spike chunk unavailable');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.doMock('./draw-spikes.ts', () => {
      throw failure;
    });
    try {
      const { prepareSpikes, drawSpikes } = await import('./spikes-loader.ts');
      const hideSpikes = vi.fn();
      const xaxis = { full: { showspikes: false } };
      const host = {
        subplots: () => [{ xaxis, yaxis: { full: {} } }],
        fullLayout: () => undefined,
        layer: { hideSpikes },
      };
      const state = { host, settings: {} } as unknown as InteractionState;
      expect(prepareSpikes(state.host.subplots())).toBeUndefined();
      drawSpikes(state, 'closest', 2, 4, true);
      expect(hideSpikes).not.toHaveBeenCalled();

      xaxis.full.showspikes = true;
      const pending = prepareSpikes(state.host.subplots());
      expect(pending).toBeInstanceOf(Promise);
      expect(prepareSpikes(state.host.subplots())).toBe(pending);
      await pending;
      expect(warn).toHaveBeenCalledWith('holochart: loading spike lines failed', expect.any(Error));

      vi.doUnmock('./draw-spikes.ts');
      await prepareSpikes(state.host.subplots());
      expect(prepareSpikes(state.host.subplots())).toBeUndefined();
      drawSpikes(state, 'closest', 2, 4, true);
      expect(hideSpikes).toHaveBeenCalledOnce();
    } finally {
      warn.mockRestore();
      vi.doUnmock('./draw-spikes.ts');
      vi.resetModules();
    }
  });
});
