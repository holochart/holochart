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

/** Reconstruct world coordinates from the depth actually written by this fragment. */
export function clippedFragment(source: string, depth: string, wallAxis?: number): string {
  const main = /void\s+main\s*\(\s*\)\s*\{/;
  if (!main.test(source)) throw new Error('Missing fragment main');
  return (
    DECL +
    source.replace(main, 'void hcSceneUnclippedMain() {') +
    `
void main() {
  hcSceneUnclippedMain();
#ifdef ${DEFINE}
  vec4 p = uHcWorldFromWindow * vec4(gl_FragCoord.xy, ${depth}, 1.0);
  ${wallAxis === undefined ? '' : `p[${wallAxis}] = 0.0;`}
  if (any(greaterThan(abs(p.xyz), uHcHalfExtent * p.w + vec3(1e-6)))) discard;
#endif
}
`
  );
}

/** One view owns every installed callback, including asynchronously created text/pick materials. */
export class ScatterClip {
  readonly halfExtent = new Vector3();
  readonly #bound = new WeakMap<object, { restore(): void }>();
  #restores: WeakRef<{ restore(): void }>[] = [];
  #disposed = false;

  update(aspect: readonly number[]): void {
    this.#restores = this.#restores.filter((ref) => ref.deref() !== undefined);
    this.halfExtent.set(aspect[0]! / 2, aspect[1]! / 2, aspect[2]! / 2);
  }

  tree(object: Object3D, depth = 'gl_FragCoord.z', wallAxis?: number): void {
    if (this.#disposed) return;
    object.traverse((child) => {
      const material = (child as Object3D & { material?: Material | Material[] }).material;
      if (material)
        for (const m of Array.isArray(material) ? material : [material])
          this.material(m, depth, wallAxis);
    });
  }

  primitive(primitive: PickablePrimitive, depth = 'gl_FragCoord.z', wallAxis?: number): void {
    this.tree(primitive.object, depth, wallAxis);
    if (this.#disposed || this.#bound.has(primitive)) return;
    const original = primitive.createPickMaterial;
    const replacement = () => {
      const handle = original.call(primitive);
      this.material(handle.material, depth, wallAxis);
      return handle;
    };
    primitive.createPickMaterial = replacement;
    const binding = {
      restore: () => {
        if (primitive.createPickMaterial === replacement) primitive.createPickMaterial = original;
      },
    };
    this.#bound.set(primitive, binding);
    this.#restores.push(new WeakRef(binding));
  }

  material(material: Material, depth: string, wallAxis?: number): void {
    if (this.#disposed || this.#bound.has(material)) return;
    const compile = material.onBeforeCompile;
    const compileDescriptor = Object.getOwnPropertyDescriptor(material, 'onBeforeCompile');
    const accessor = Boolean(compileDescriptor?.get && compileDescriptor.set);
    const before = accessor ? Object.getOwnPropertyDescriptors(material) : undefined;
    let accessorKey: string | undefined;
    let previousHook: Material['onBeforeCompile'] | undefined;
    const render = material.onBeforeRender;
    const hadDefine = Object.hasOwn(
      (material as Material & { defines?: object }).defines ?? {},
      DEFINE,
    );
    const priorDefine = (material as Material & { defines?: Record<string, unknown> }).defines?.[
      DEFINE
    ];
    const world = new Matrix4();
    const inverse = new Matrix4();
    const window = new Matrix4();
    const viewport = new Vector4();
    const uniforms = {
      uHcWorldFromWindow: { value: world },
      uHcHalfExtent: { value: this.halfExtent },
    };
    const m = material as Material & { defines?: Record<string, unknown> };
    const clipDefine = wallAxis ?? '';
    (m.defines ??= {})[DEFINE] = clipDefine;
    const onCompile: Material['onBeforeCompile'] = (shader, renderer) => {
      if (accessor) previousHook?.call(material, shader, renderer);
      else compile.call(material, shader, renderer);
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = clippedFragment(shader.fragmentShader, depth, wallAxis);
    };
    const onRender: Material['onBeforeRender'] = (
      renderer,
      scene,
      camera,
      geometry,
      object,
      group,
    ) => {
      render.call(material, renderer, scene, camera, geometry, object, group);
      renderer.getCurrentViewport(viewport);
      const [x, y, w, h] = viewport.toArray();
      window.set(
        2 / w!,
        0,
        0,
        -1 - (2 * x!) / w!,
        0,
        2 / h!,
        0,
        -1 - (2 * y!) / h!,
        0,
        0,
        2,
        -1,
        0,
        0,
        0,
        1,
      );
      world
        .copy(camera.matrixWorld)
        .multiply(inverse.copy(camera.projectionMatrix).invert())
        .multiply(window);
      if ((material as ShaderMaterial).isShaderMaterial)
        (material as ShaderMaterial).uniformsNeedUpdate = true;
      else material.needsUpdate = true;
    };
    if (accessor) {
      // Troika invokes the setter's user hook after its built-in compiler. Calling the getter's
      // compiler from that hook would recurse. Preserve the hook slot written by the setter.
      material.onBeforeCompile = onCompile;
      accessorKey = Object.keys(material).find(
        (key) => (material as unknown as Record<string, unknown>)[key] === onCompile,
      );
      if (!accessorKey) throw new Error('Missing material compiler hook');
      previousHook = before?.[accessorKey]?.value;
    } else {
      Object.defineProperty(material, 'onBeforeCompile', {
        value: onCompile,
        writable: true,
        configurable: true,
      });
    }
    material.onBeforeRender = onRender;
    material.needsUpdate = true;
    const binding = {
      restore: () => {
        if (
          accessorKey &&
          (material as unknown as Record<string, unknown>)[accessorKey] === onCompile
        ) {
          const descriptor = before?.[accessorKey];
          if (descriptor) Object.defineProperty(material, accessorKey, descriptor);
          else delete (material as unknown as Record<string, unknown>)[accessorKey];
        } else if (!accessor && material.onBeforeCompile === onCompile) {
          if (compileDescriptor)
            Object.defineProperty(material, 'onBeforeCompile', compileDescriptor);
          else delete (material as Partial<Material>).onBeforeCompile;
        }
        if (material.onBeforeRender === onRender) material.onBeforeRender = render;
        if (m.defines?.[DEFINE] === clipDefine) {
          if (hadDefine) m.defines[DEFINE] = priorDefine;
          else delete m.defines[DEFINE];
        }
        material.needsUpdate = true;
      },
    };
    this.#bound.set(material, binding);
    this.#restores.push(new WeakRef(binding));
  }

  dispose(): void {
    this.#disposed = true;
    for (const ref of this.#restores) ref.deref()?.restore();
    this.#restores = [];
  }
}
