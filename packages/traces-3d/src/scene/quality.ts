import type { RenderRoot } from '@mk7s/holochart-render';
import type { Scene3D } from './scene.ts';
import { copyCamera, sameCamera } from './camera.ts';

interface Binding {
  off(): void;
  ratio: number;
  release?: () => void;
  timer?: ReturnType<typeof setTimeout>;
}

/** Cap resolution while cameras change, then restore after a short idle period. */
export class SceneQuality {
  readonly #bindings = new Map<Scene3D, Binding>();
  #root: RenderRoot | undefined;
  sync(
    root: RenderRoot | undefined,
    scenes: readonly Scene3D[],
    full: Record<string, unknown>,
  ): void {
    if (root !== this.#root) {
      this.dispose();
      this.#root = root;
    }
    for (const [scene, b] of this.#bindings) {
      const ratio = (full[scene.id] as { motionPixelRatio?: number })?.motionPixelRatio;
      if (!scenes.includes(scene) || !(typeof ratio === 'number' && ratio > 0) || ratio !== b.ratio)
        this.#remove(scene, b);
    }
    if (!root) return;
    for (const scene of scenes) {
      const ratio = (full[scene.id] as { motionPixelRatio?: number })?.motionPixelRatio;
      if (!(typeof ratio === 'number' && ratio > 0) || this.#bindings.has(scene)) continue;
      const b = { ratio } as Binding;
      const camera = copyCamera(scene.camera);
      let zoom = scene.viewport.camera.zoom,
        projection = scene.projection;
      b.off = scene.onCameraChange(() => {
        if (
          sameCamera(camera, scene.camera) &&
          zoom === scene.viewport.camera.zoom &&
          projection === scene.projection
        )
          return;
        for (const key of ['eye', 'center', 'up'] as const)
          for (let d = 0; d < 3; d++) camera[key][d] = scene.camera[key][d]!;
        zoom = scene.viewport.camera.zoom;
        projection = scene.projection;
        b.release ??= root.limitPixelRatio(ratio);
        clearTimeout(b.timer);
        b.timer = setTimeout(() => {
          b.timer = undefined;
          b.release?.();
          b.release = undefined;
        }, 150);
      });
      this.#bindings.set(scene, b);
    }
  }
  #remove(scene: Scene3D, b: Binding): void {
    b.off();
    clearTimeout(b.timer);
    b.release?.();
    this.#bindings.delete(scene);
  }
  dispose(): void {
    for (const [scene, b] of this.#bindings) this.#remove(scene, b);
    this.#root = undefined;
  }
}
