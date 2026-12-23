import { schedule } from './scheduler.ts';
import { defaults } from './run.ts';
import { editTraceInto, relayoutInto, reactPlan } from './updates.ts';
import type { ChartState } from './state.ts';
import type { CameraTarget, CameraAnimationOptions } from '../anim/types.ts';
import type { Chart } from '../chart.ts';

import type { Animation } from '../anim/animation.ts';
import { destroyedError } from './mount.ts';

/**
 * Fly a 3D scene's camera to `camera` (E7.5; Plotly's `scene.camera` shape, missing parts kept):
 * it orbits the scene over `duration` ms with `easing`, then commits the camera with a
 * `relayout` (`'scene.camera'`) and resolves. Dragging the scene, a camera change or another
 * `animateCamera` interrupts it (rejects, `AnimationInterrupted`); reduced motion jumps.
 *
 * @example
 * ```ts
 * await chart.animateCamera({ eye: { x: 2, y: 0, z: 0.5 } }, { duration: 1500 });
 * ```
 */
export function animateCameraChart(
  runtime: ChartState,
  camera: CameraTarget,
  options: CameraAnimationOptions = {},
): Promise<Chart> {
  return animate(runtime, async (a) => {
    await runtime.chart.ready;
    const run = {
      duration: options.duration ?? 500,
      ease: a.easing(options.easing ?? 'cubic-in-out'),
      subplot: options.subplot,
    };
    for (const slot of runtime.components.values()) {
      const done = slot.view?.animateCamera?.(camera, run);
      if (done) return done.then(() => runtime.chart);
    }
    throw new Error(`holochart: animateCamera: no scene ${options.subplot ?? ''}`);
  });
}

/** Run `fn` with this chart's animation state, loading the animation code the first time. */
export function animate<T>(
  runtime: ChartState,
  fn: (animation: Animation) => T | Promise<T>,
): Promise<T> {
  if (runtime.destroyed) return Promise.reject(destroyedError());
  runtime.animation ??= import('../anim/animation.ts').then(
    (m) =>
      m.createRuntimeAnimation(runtime, {
        schedule,
        defaults,
        editTraceInto,
        relayoutInto,
        reactPlan,
      }),
    (error: unknown) => {
      // A later call tries the download again.
      runtime.animation = undefined;
      throw error;
    },
  );
  return runtime.animation.then(fn);
}
