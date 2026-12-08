import { afterEach, describe, expect, it, vi } from 'vitest';
import { createCalcPause } from './pause.ts';

afterEach(() => vi.unstubAllGlobals());
describe('calc event-loop pauses', () => {
  it('uses setImmediate when available', async () => {
    const immediate = vi.fn((run: () => void) => queueMicrotask(run));
    vi.stubGlobal('setImmediate', immediate);
    await createCalcPause()();
    expect(immediate).toHaveBeenCalledOnce();
  });
  it('uses a single message channel for repeated pauses', async () => {
    vi.stubGlobal('setImmediate', undefined);
    let port: { onmessage?: () => void };
    const post = vi.fn(() => queueMicrotask(() => port.onmessage?.()));
    const Channel = vi.fn(function () {
      port = {};
      return { port1: port, port2: { postMessage: post } };
    });
    vi.stubGlobal('MessageChannel', Channel);
    const pause = createCalcPause();
    await Promise.all([pause(), pause()]);
    expect(Channel).toHaveBeenCalledOnce();
    expect(post).toHaveBeenCalledTimes(2);
  });
  it('uses a timer where message channels are unavailable', async () => {
    vi.stubGlobal('setImmediate', undefined);
    vi.stubGlobal('MessageChannel', undefined);
    await createCalcPause()();
  });
});
