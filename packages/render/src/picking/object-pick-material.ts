import { type Line, type Mesh, type Points, type ShaderMaterial, type Material } from 'three';
import { MeshPickMaterial } from './mesh-pick-material.ts';
import type { MeshPickElement, PickMaterialHandle, PickRenderState } from './types.ts';

export type PickDrawable = Mesh | Points | Line;

export function isPointDrawable(source: PickDrawable): source is Points {
  return (source as Points).isPoints === true;
}

export function isLineDrawable(source: PickDrawable): source is Line {
  return (source as Line).isLine === true;
}

/** Keep native GL topology and share the source geometry; the proxy owns only its material. */
export function objectPickProxy(source: Points | Line, material: ShaderMaterial): Points | Line {
  const proxy = source.clone(false);
  proxy.material = material;
  return proxy;
}

export function objectPickElement(source: Points | Line, element: MeshPickElement | null) {
  return element === 'vertex' ||
    element === 'triangle' ||
    (element === null && isPointDrawable(source))
    ? 'vertex'
    : 'object';
}

/** Generic Points/Line picking follows native size, topology and depth state. */
export class ObjectPickMaterial implements PickMaterialHandle {
  readonly material: ShaderMaterial;
  readonly #source: Points | Line;
  readonly #base: MeshPickMaterial;
  readonly #canvasHeight: () => number;
  constructor(
    source: Points | Line,
    element: MeshPickElement | null,
    canvasHeight: () => number,
    occluder = false,
  ) {
    this.#source = source;
    this.#canvasHeight = canvasHeight;
    // The base handle only reads geometry/material and the requested object/vertex mode.
    this.#base = new MeshPickMaterial(
      source as unknown as Mesh,
      objectPickElement(source, element),
      occluder,
    );
    this.material = this.#base.material;
    if (isPointDrawable(source)) {
      this.material.defines['PICK_POINTS'] = '';
      Object.assign(this.material.uniforms, {
        uPointSize: { value: 1 },
        uPointScale: { value: 1 },
        uAttenuate: { value: false },
        uPickWindow: { value: 1 },
      });
    }
  }

  prepare(state: Readonly<PickRenderState>): void {
    const material = this.material;
    const source = (
      Array.isArray(this.#source.material) ? this.#source.material[0] : this.#source.material
    ) as Material & { size?: number; sizeAttenuation?: boolean; linewidth?: number };
    this.#base.prepare(state);
    if (!source) return;
    material.linewidth = (source.linewidth ?? 1) * state.pixelRatio;
    if (isPointDrawable(this.#source)) {
      material.uniforms.uPointSize!.value = (source.size ?? 1) * state.pixelRatio;
      // Three sizes attenuated points with the full renderer's CSS height.
      material.uniforms.uPointScale!.value = this.#canvasHeight() / 2;
      material.uniforms.uPickWindow!.value = Math.max(
        1,
        Math.round(state.windowWidth * state.pixelRatio),
      );
      material.uniforms.uAttenuate!.value = source.sizeAttenuation === true;
    }
  }
  dispose(): void {
    this.material.dispose();
  }
}
