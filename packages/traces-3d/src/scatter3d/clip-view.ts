import {
  Matrix4,
  Vector3,
  Vector4,
  type Material,
  type Object3D,
  type ShaderMaterial,
} from 'three';
import type { PickablePrimitive } from '@mk7s/holochart-render';

const DEFINE = 'HC_SCENE_CLIP';
const DECL = 'uniform highp mat4 uHcWorldFromWindow;\nuniform highp vec3 uHcHalfExtent;\n';

/** Reconstruct world coordinates from the fragment's depth. */
export function clippedFragment(source: string, wallAxis?: number): string {
  const main = /void\s+main\s*\(\s*\)\s*\{/;
  if (!main.test(source)) throw new Error('Missing fragment main');
  return (
    DECL +
    source.replace(main, 'void hcSceneUnclippedMain() {') +
    `
void main() {
  hcSceneUnclippedMain();
#ifdef ${DEFINE}
  vec4 p = uHcWorldFromWindow * vec4(gl_FragCoord.xyz, 1.0);
  ${wallAxis === undefined ? '' : `p[${wallAxis}] = 0.0;`}
  if (any(greaterThan(abs(p.xyz), uHcHalfExtent * p.w + vec3(1e-6)))) discard;
#endif
}
`
  );
}

/**
 * Clips a view's primitives to the scene's box, also in pick materials created later. The view owns
 * and disposes the primitives, so the installed callbacks go with them.
 */
export class ScatterClip {
  readonly halfExtent = new Vector3();
  readonly #bound = new WeakSet<object>();

  update(aspect: readonly number[]): void {
    this.halfExtent.set(aspect[0]! / 2, aspect[1]! / 2, aspect[2]! / 2);
  }

  tree(object: Object3D, wallAxis?: number): void {
    object.traverse((child) => {
      const material = (child as Object3D & { material?: Material | Material[] }).material;
      if (material) for (const m of [material].flat()) this.material(m, wallAxis);
    });
  }

  primitive(primitive: PickablePrimitive, wallAxis?: number): void {
    this.tree(primitive.object, wallAxis);
    if (this.#bound.has(primitive)) return;
    this.#bound.add(primitive);
    const original = primitive.createPickMaterial;
    primitive.createPickMaterial = () => {
      const handle = original.call(primitive);
      this.material(handle.material, wallAxis);
      return handle;
    };
  }

  material(material: Material, wallAxis?: number): void {
    if (this.#bound.has(material)) return;
    this.#bound.add(material);
    const compile = material.onBeforeCompile;
    const render = material.onBeforeRender;
    const world = new Matrix4();
    const inverse = new Matrix4();
    const window = new Matrix4();
    const viewport = new Vector4();
    const uniforms = {
      uHcWorldFromWindow: { value: world },
      uHcHalfExtent: { value: this.halfExtent },
    };
    const m = material as Material & { defines?: Record<string, unknown> };
    // The define's value also keeps the programs of the three walls apart.
    (m.defines ??= {})[DEFINE] = wallAxis ?? '';
    material.onBeforeCompile = (shader, renderer) => {
      compile.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = clippedFragment(shader.fragmentShader, wallAxis);
    };
    material.onBeforeRender = (renderer, scene, camera, geometry, object, group) => {
      render.call(material, renderer, scene, camera, geometry, object, group);
      renderer.getCurrentViewport(viewport);
      const [x, y, w, h] = viewport.toArray();
      window.makeScale(2 / w!, 2 / h!, 2).setPosition(-1 - (2 * x!) / w!, -1 - (2 * y!) / h!, -1);
      world
        .copy(camera.matrixWorld)
        .multiply(inverse.copy(camera.projectionMatrix).invert())
        .multiply(window);
      if ((material as ShaderMaterial).isShaderMaterial)
        (material as ShaderMaterial).uniformsNeedUpdate = true;
      else material.needsUpdate = true;
    };
    material.needsUpdate = true;
  }
}
