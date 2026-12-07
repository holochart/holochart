import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RenderRoot } from '@mk7s/holochart-render';
import type { Scene3D } from './scene.ts';
import { SceneQuality } from './quality.ts';
import { cameraOf } from './camera.ts';

function scene(id = 'scene') {
  const listeners = new Set<() => void>();
  const value = {
    id,
    camera: cameraOf(undefined),
    orthoZoom: 1,
    projection: 'perspective',
    viewport: { camera: { zoom: 1 } },
    onCameraChange: (fn: () => void) => {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  } as unknown as Scene3D;
  return {
    value,
    sync: () => {
      for (const fn of listeners) fn();
    },
    move: () => {
      value.camera.eye[0] += 0.1;
      for (const fn of listeners) fn();
    },
    listeners,
  };
}
afterEach(() => vi.useRealTimers());
describe('scene motion quality', () => {
  it('holds one cap while moving and restores after the latest camera change', () => {
    vi.useFakeTimers();
    const s = scene();
    const release = vi.fn();
    const limitPixelRatio = vi.fn(() => release);
    const root = { limitPixelRatio } as unknown as RenderRoot;
    const q = new SceneQuality();
    q.sync(root, [s.value], { scene: { motionPixelRatio: 1 } });
    s.sync();
    expect(limitPixelRatio).not.toHaveBeenCalled();
    s.move();
    vi.advanceTimersByTime(100);
    s.move();
    expect(limitPixelRatio).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(149);
    expect(release).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(release).toHaveBeenCalledOnce();
    s.move();
    q.dispose();
    expect(release).toHaveBeenCalledTimes(2);
    expect(s.listeners.size).toBe(0);
    vi.runAllTimers();
    expect(release).toHaveBeenCalledTimes(2);
  });
  it('rebinds changed caps, removes scenes, respects opt-out and root changes', () => {
    vi.useFakeTimers();
    const s = scene(),
      t = scene('scene2');
    const release = vi.fn();
    const limitPixelRatio = vi.fn(() => release);
    const root = { limitPixelRatio } as unknown as RenderRoot;
    const q = new SceneQuality();
    q.sync(undefined, [s.value], { scene: { motionPixelRatio: 1 } });
    expect(s.listeners.size).toBe(0);
    q.sync(root, [s.value, t.value], {
      scene: { motionPixelRatio: 1 },
      scene2: { motionPixelRatio: 0 },
    });
    s.move();
    q.sync(root, [s.value], { scene: { motionPixelRatio: 0.5 } });
    expect(release).toHaveBeenCalledOnce();
    s.move();
    expect(limitPixelRatio).toHaveBeenLastCalledWith(0.5);
    q.sync(root, [], {});
    expect(release).toHaveBeenCalledTimes(2);
    expect(s.listeners.size).toBe(0);
    q.sync(root, [s.value], { scene: { motionPixelRatio: 1 } });
    s.move();
    q.sync(undefined, [], {});
    expect(release).toHaveBeenCalledTimes(3);
    q.dispose();
  });
});
