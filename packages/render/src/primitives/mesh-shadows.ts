import {
  MeshDepthMaterial,
  MeshDistanceMaterial,
  RGBADepthPacking,
  type Material,
  type Mesh,
} from 'three';
import { injectClip, type ClipUniforms } from './mesh-material.ts';
import { disposeSafely } from '../core/dispose.ts';

function clipped<T extends Material>(material: T, clip: ClipUniforms, name: string): T {
  material.name = name;
  (material as Material & { defines?: Record<string, unknown> }).defines = { HC_CLIP: '' };
  injectClip(material, clip);
  return material;
}

/** Shadow passes use the visible mesh's RTC-relative clip uniforms. Caller overrides stay owned by the caller. */
export class MeshShadows {
  readonly object: Mesh;
  readonly clip: ClipUniforms;
  #depth: MeshDepthMaterial | undefined;
  #distance: MeshDistanceMaterial | undefined;

  constructor(object: Mesh, clip: ClipUniforms) {
    this.object = object;
    this.clip = clip;
  }

  sync(enabled: boolean): void {
    if (!enabled) {
      this.dispose();
      return;
    }
    if (!this.object.customDepthMaterial) {
      this.#depth ??= clipped(
        new MeshDepthMaterial({ depthPacking: RGBADepthPacking }),
        this.clip,
        'holochart:mesh:shadow-depth',
      );
      this.object.customDepthMaterial = this.#depth;
    }
    if (!this.object.customDistanceMaterial) {
      this.#distance ??= clipped(
        new MeshDistanceMaterial(),
        this.clip,
        'holochart:mesh:shadow-distance',
      );
      this.object.customDistanceMaterial = this.#distance;
    }
  }

  dispose(): void {
    const depth = this.#depth;
    const distance = this.#distance;
    this.#depth = this.#distance = undefined;
    if (this.object.customDepthMaterial === depth) this.object.customDepthMaterial = undefined;
    if (this.object.customDistanceMaterial === distance)
      this.object.customDistanceMaterial = undefined;
    disposeSafely(() => depth?.dispose());
    disposeSafely(() => distance?.dispose());
  }
}
