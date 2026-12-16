// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Animation } from '../anim/animation.ts';
import { pipeline } from '../__testing__/pipeline.ts';
import { animate, animateCameraChart } from './animation.ts';

afterEach(() => {
  document.body.replaceChildren();
});

describe('animation pipeline entry', () => {
  it('rejects new animation work after destroy', async () => {
    const { state } = pipeline();
    state.destroyed = true;
    await expect(animate(state, () => undefined)).rejects.toThrow('destroyed');
  });

  it('offers a camera request to every component until a scene accepts it', async () => {
    const { state, chart } = pipeline();
    const ease = vi.fn();
    state.animation = Promise.resolve({ easing: ease } as unknown as Animation);
    state.components.set('other', {
      module: { name: 'other' },
      view: undefined,
      primitives: new Map(),
    });
    const camera = { eye: { x: 2, y: 1, z: 0.5 } };
    await expect(animateCameraChart(state, camera)).rejects.toThrow('no scene');
    const accept = vi.fn(() => Promise.resolve());
    state.components.set('scene', {
      module: { name: 'scene' },
      view: { update: () => undefined, animateCamera: accept },
      primitives: new Map(),
    });
    expect(await animateCameraChart(state, camera)).toBe(chart);
    expect(accept).toHaveBeenCalledWith(camera, {
      duration: 500,
      ease: undefined,
      subplot: undefined,
    });
    expect(
      await animateCameraChart(state, camera, {
        duration: 10,
        easing: 'linear',
        subplot: 'scene2',
      }),
    ).toBe(chart);
    expect(accept).toHaveBeenLastCalledWith(camera, {
      duration: 10,
      ease: undefined,
      subplot: 'scene2',
    });
  });
});
