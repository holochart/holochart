import { afterEach, describe, expect, it, vi } from 'vitest';
import { nextFrame } from './dom.ts';

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('nextFrame', () => {
  it('uses requestAnimationFrame where there is one, and cancels it', () => {
    const request = vi.fn(() => 7);
    const cancel = vi.fn();
    vi.stubGlobal('requestAnimationFrame', request);
    vi.stubGlobal('cancelAnimationFrame', cancel);
    const callback = vi.fn();
    const stop = nextFrame(callback);
    expect(request).toHaveBeenCalledWith(callback);
    stop();
    expect(cancel).toHaveBeenCalledWith(7);
  });

  it('falls back to a 16 ms timeout that can be cleared', () => {
    vi.stubGlobal('requestAnimationFrame', undefined);
    vi.useFakeTimers();
    const ran = vi.fn();
    nextFrame(ran);
    vi.advanceTimersByTime(16);
    expect(ran).toHaveBeenCalledOnce();
    const cleared = vi.fn();
    nextFrame(cleared)();
    vi.advanceTimersByTime(32);
    expect(cleared).not.toHaveBeenCalled();
  });
});
