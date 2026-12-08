/**
 * Presentation effects (backlogv3 V3-D3), a chunk loaded on first use (`loader.ts`): a
 * viewport pass (`Viewport.pass`) drawing contact shadows and screen-space ambient occlusion.
 *
 * ## Contact shadows
 *
 * A soft shadow on a horizontal floor (z up): everything drawn in the viewport above the floor
 * (objects with `renderOrder` ≥ 0, so not the axis walls and lines) is rendered from straight
 * above into a small target with an orthographic camera. Its coverage, blurred, darkens
 * a plane on the floor. Points, lines and meshes all cast, whatever their materials, because
 * they draw with their own.
 *
 * ## Ambient occlusion
 *
 * The viewport is drawn twice: into an off-screen target, only for its depth, then onto the
 * canvas as usual. A full-screen pass then darkens each pixel of the canvas by how much the
 * surfaces around it, within `radius` CSS px, rise above its plane (the normal comes from the
 * neighbors' depths, a hemisphere test in view space): it multiplies the canvas, so colors,
 * color spaces and blending stay exactly as without the effect. What writes no depth
 * (translucent surfaces, text) takes the shade of what is behind it.
 */
import {
  Color,
  CustomBlending,
  DepthTexture,
  DoubleSide,
  Mesh,
  OneFactor,
  OrthographicCamera,
  PlaneGeometry,
  Scene,
  ShaderMaterial,
  SrcColorFactor,
  Vector2,
  WebGLRenderTarget,
  ZeroFactor,
  type Object3D,
  type PerspectiveCamera,
  type WebGLRenderer,
} from 'three';
import type { Viewport, ViewportPass, ViewportRect } from '../core/viewport.ts';
import type { ThreeWebGLBackend } from '../core/renderer-backend.ts';

/** A floor catching contact shadows, in the viewport's world (z up). */
export interface ContactShadowSpec {
  /** The floor's center, world units. */
  readonly center: readonly [number, number, number];
  /** Its size along x and y, world units. */
  readonly width: number;
  readonly height: number;
  /** How far above the floor objects cast, world units. */
  readonly reach: number;
  /** Darkness, 0–1. */
  readonly opacity: number;
  /** Blur radius as a fraction of the floor's larger side (0.02: soft). */
  readonly blur: number;
}

/** Screen-space ambient occlusion. */
export interface AmbientOcclusionSpec {
  /** Strength (1: the default; 0 off). */
  readonly intensity: number;
  /** Sample radius, CSS px. */
  readonly radius: number;
}

/** What a {@link PresentationPass} draws. */
export interface PresentationSpec {
  readonly shadows: ContactShadowSpec | null;
  readonly ambientOcclusion: AmbientOcclusionSpec | null;
}

const QUAD_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const BLUR_FRAGMENT = /* glsl */ `
uniform sampler2D tMap;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
  // 9-tap Gaussian on coverage (alpha).
  float a = texture2D(tMap, vUv).a * 0.2270270270;
  a += texture2D(tMap, vUv + uStep * 1.3846153846).a * 0.3162162162;
  a += texture2D(tMap, vUv - uStep * 1.3846153846).a * 0.3162162162;
  a += texture2D(tMap, vUv + uStep * 3.2307692308).a * 0.0702702703;
  a += texture2D(tMap, vUv - uStep * 3.2307692308).a * 0.0702702703;
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}`;

const FLOOR_VERTEX = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;

const FLOOR_FRAGMENT = /* glsl */ `
uniform sampler2D tMap;
uniform float uOpacity;
varying vec2 vUv;
void main() {
  // The blur spreads coverage thin: a curve keeps the core dark and the falloff long.
  float c = texture2D(tMap, vUv).a;
  // Faded out toward the floor's sides, so it has no visible edge.
  vec2 e = min(vUv, 1.0 - vUv);
  float fade = smoothstep(0.0, 0.1, min(e.x, e.y));
  gl_FragColor = vec4(0.0, 0.0, 0.0, (1.0 - pow(1.0 - c, 2.5)) * uOpacity * fade);
}`;

const AO_SAMPLES = 16;

const AO_FRAGMENT = /* glsl */ `
uniform sampler2D tDepth;
uniform mat4 uProjection;
uniform mat4 uInverseProjection;
uniform vec2 uResolution;
uniform float uRadius;
uniform float uIntensity;
uniform float uPerspective;
varying vec2 vUv;

vec3 viewPosition(vec2 uv) {
  float depth = texture2D(tDepth, uv).x;
  vec4 p = uInverseProjection * vec4(uv * 2.0 - 1.0, depth * 2.0 - 1.0, 1.0);
  return p.xyz / p.w;
}

void main() {
  float depth = texture2D(tDepth, vUv).x;
  if (depth >= 1.0) {
    gl_FragColor = vec4(1.0);
  } else {
    vec3 p = viewPosition(vUv);
    // The normal from the neighbors, each axis the side nearer in depth (no seams at edges).
    vec2 px = 1.0 / uResolution;
    vec3 dl = p - viewPosition(vUv - vec2(px.x, 0.0));
    vec3 dr = viewPosition(vUv + vec2(px.x, 0.0)) - p;
    vec3 db = p - viewPosition(vUv - vec2(0.0, px.y));
    vec3 dt = viewPosition(vUv + vec2(0.0, px.y)) - p;
    vec3 n = normalize(cross(abs(dl.z) < abs(dr.z) ? dl : dr, abs(db.z) < abs(dt.z) ? db : dt));
    // World units per px at this depth: the sample radius in view space.
    float perPx = (uPerspective > 0.5 ? -p.z : 1.0) * 2.0 / (uProjection[1][1] * uResolution.y);
    float r = uRadius * perPx;
    // Interleaved gradient noise turns the sample spiral per pixel.
    float noise = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715))));
    float occlusion = 0.0;
    for (int i = 0; i < ${AO_SAMPLES}; i++) {
      float f = (float(i) + 0.5) / ${AO_SAMPLES}.0;
      float angle = (float(i) + noise) * 2.39996323;
      vec2 offset = vec2(cos(angle), sin(angle)) * sqrt(f) * uRadius / uResolution;
      vec3 v = viewPosition(vUv + offset) - p;
      float d = length(v);
      float rise = max(dot(n, v) / max(d, 1e-6) - 0.1, 0.0);
      occlusion += rise * clamp(1.0 - d / (2.0 * r), 0.0, 1.0);
    }
    float shade = 1.0 - clamp(occlusion / ${AO_SAMPLES}.0 * 2.0 * uIntensity, 0.0, 0.85);
    // Multiplies the canvas (see the blending of the material).
    gl_FragColor = vec4(vec3(shade), 1.0);
  }
}`;

/** The renderer's clear color, saved while a pass clears its own targets. */
const savedColor = /* @__PURE__ */ new Color();

/** Clear `target` to transparent black, keeping the renderer's clear color for the canvas. */
function clearTarget(renderer: WebGLRenderer, target: WebGLRenderTarget, depth: boolean): void {
  renderer.getClearColor(savedColor);
  const alpha = renderer.getClearAlpha();
  renderer.setRenderTarget(target);
  renderer.setClearColor(0x000000, 0);
  renderer.clear(true, depth, false);
  renderer.setClearColor(savedColor, alpha);
}

/** A full-screen quad drawing `material`. */
class Quad {
  readonly camera = new OrthographicCamera(-1, 1, 1, -1, 0, 1);
  readonly scene = new Scene();
  readonly mesh: Mesh<PlaneGeometry, ShaderMaterial>;
  constructor(material: ShaderMaterial) {
    this.mesh = new Mesh(new PlaneGeometry(2, 2), material);
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }
  render(renderer: WebGLRenderer): void {
    renderer.render(this.scene, this.camera);
  }
  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}

/** The contact-shadow floor of a {@link PresentationPass}. */
class ContactShadows {
  readonly #a = new WebGLRenderTarget(1, 1);
  readonly #b = new WebGLRenderTarget(1, 1);
  readonly #camera = new OrthographicCamera();
  readonly #blur = new Quad(
    new ShaderMaterial({
      vertexShader: QUAD_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      uniforms: { tMap: { value: null }, uStep: { value: new Vector2() } },
      depthTest: false,
      depthWrite: false,
    }),
  );
  readonly floor = new Mesh(
    new PlaneGeometry(1, 1),
    new ShaderMaterial({
      vertexShader: FLOOR_VERTEX,
      fragmentShader: FLOOR_FRAGMENT,
      uniforms: { tMap: { value: this.#a.texture }, uOpacity: { value: 0.4 } },
      transparent: true,
      // Its depth gives ambient occlusion a ground: the data darkens the floor where it stands.
      depthWrite: true,
      side: DoubleSide,
    }),
  );
  #spec: ContactShadowSpec | null = null;

  constructor() {
    // After the axis walls (-3), before their lines (-2); not a caster itself (renderOrder < 0).
    this.floor.renderOrder = -2.5;
    this.floor.name = 'holochart:contact-shadow';
  }

  update(spec: ContactShadowSpec): void {
    this.#spec = spec;
    const [cx, cy, cz] = spec.center;
    this.floor.position.set(cx, cy, cz + spec.reach * 1e-3);
    this.floor.scale.set(spec.width, spec.height, 1);
    this.floor.material.uniforms['uOpacity']!.value = spec.opacity;
    // Small: the shadow is soft, and the blur's reach grows with the texel size.
    const long = 128;
    const w =
      spec.width >= spec.height
        ? long
        : Math.max(16, Math.round((long * spec.width) / spec.height));
    const h =
      spec.height >= spec.width
        ? long
        : Math.max(16, Math.round((long * spec.height) / spec.width));
    if (this.#a.width !== w || this.#a.height !== h) {
      this.#a.setSize(w, h);
      this.#b.setSize(w, h);
    }
    const cam = this.#camera;
    cam.left = -spec.width / 2;
    cam.right = spec.width / 2;
    cam.top = spec.height / 2;
    cam.bottom = -spec.height / 2;
    cam.near = 0;
    cam.far = spec.reach;
    cam.position.set(cx, cy, cz + spec.reach);
    cam.up.set(0, 1, 0);
    cam.lookAt(cx, cy, cz);
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
  }

  /** Render what casts into the shadow targets (the floor hidden). */
  render(renderer: WebGLRenderer, scene: Scene): void {
    const spec = this.#spec;
    if (!spec) return;
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    clearTarget(renderer, this.#a, true);
    scene.updateMatrixWorld();
    for (const child of scene.children) {
      if (!child.visible || child.renderOrder < 0 || child === this.floor) continue;
      renderer.render(child as Object3D as Scene, this.#camera);
    }
    // Separable blurs, a → b → a, three rounds with the step halving (smooth, no banding).
    const material = this.#blur.mesh.material;
    const step = material.uniforms['uStep']!.value as Vector2;
    const px = (spec.blur * Math.max(this.#a.width, this.#a.height)) / 3;
    for (const scale of [1, 0.5, 0.25]) {
      for (const [from, to, dx, dy] of [
        [this.#a, this.#b, (px * scale) / this.#a.width, 0],
        [this.#b, this.#a, 0, (px * scale) / this.#a.height],
      ] as const) {
        material.uniforms['tMap']!.value = from.texture;
        step.set(dx, dy);
        clearTarget(renderer, to, false);
        this.#blur.render(renderer);
      }
    }
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.floor.removeFromParent();
    this.floor.geometry.dispose();
    this.floor.material.dispose();
    this.#blur.dispose();
    this.#a.dispose();
    this.#b.dispose();
  }
}

/** Screen-space ambient occlusion of a {@link PresentationPass}. */
class AmbientOcclusion {
  readonly #target: WebGLRenderTarget;
  readonly #quad: Quad;
  #spec: AmbientOcclusionSpec = { intensity: 1, radius: 16 };

  constructor() {
    // Only its depth is read. Multisampled like the canvas, so markers drawn with alpha to
    // coverage write depth in their shape, not their square.
    this.#target = new WebGLRenderTarget(1, 1, {
      samples: 4,
      depthTexture: new DepthTexture(1, 1),
    });
    this.#quad = new Quad(
      new ShaderMaterial({
        vertexShader: QUAD_VERTEX,
        fragmentShader: AO_FRAGMENT,
        uniforms: {
          tDepth: { value: this.#target.depthTexture },
          uProjection: { value: null },
          uInverseProjection: { value: null },
          uResolution: { value: new Vector2(1, 1) },
          uRadius: { value: 16 },
          uIntensity: { value: 1 },
          uPerspective: { value: 1 },
        },
        depthTest: false,
        depthWrite: false,
        transparent: true,
        // canvas × shade; the canvas's alpha is kept.
        blending: CustomBlending,
        blendSrc: ZeroFactor,
        blendDst: SrcColorFactor,
        blendSrcAlpha: ZeroFactor,
        blendDstAlpha: OneFactor,
      }),
    );
  }

  update(spec: AmbientOcclusionSpec): void {
    this.#spec = spec;
  }

  render(renderer: WebGLRenderer, viewport: Viewport, rect: Readonly<ViewportRect>): void {
    const target = this.#target;
    const width = Math.max(1, Math.round(rect.width));
    const height = Math.max(1, Math.round(rect.height));
    if (target.width !== width || target.height !== height) target.setSize(width, height);
    const previous = renderer.getRenderTarget();
    const autoClear = renderer.autoClear;
    renderer.autoClear = false;
    clearTarget(renderer, target, true);
    const camera = viewport.camera;
    renderer.render(viewport.scene, camera);
    // The viewport as usual (as the render root would), then the shade over it.
    renderer.setRenderTarget(previous);
    renderer.autoClear = autoClear;
    renderer.render(viewport.scene, camera);
    renderer.autoClear = false;
    const u = this.#quad.mesh.material.uniforms;
    u['uProjection']!.value = camera.projectionMatrix;
    u['uInverseProjection']!.value = camera.projectionMatrixInverse;
    (u['uResolution']!.value as Vector2).set(width, height);
    u['uRadius']!.value = this.#spec.radius * (width / Math.max(1, viewport.size.width));
    u['uIntensity']!.value = this.#spec.intensity;
    u['uPerspective']!.value = (camera as PerspectiveCamera).isPerspectiveCamera ? 1 : 0;
    this.#quad.render(renderer);
    renderer.autoClear = autoClear;
  }

  dispose(): void {
    this.#quad.dispose();
    this.#target.depthTexture?.dispose();
    this.#target.dispose();
  }
}

/** Draws a viewport with contact shadows and ambient occlusion (see the module comment). */
export class PresentationPass implements ViewportPass {
  #shadows: ContactShadows | null = null;
  #ao: AmbientOcclusion | null = null;
  #viewport: Viewport | null = null;

  /** Attach to `viewport` (once), or update what it draws. */
  update(viewport: Viewport, spec: PresentationSpec): void {
    this.#viewport = viewport;
    viewport.pass = this;
    if (spec.shadows) {
      this.#shadows ??= new ContactShadows();
      this.#shadows.update(spec.shadows);
      if (this.#shadows.floor.parent !== viewport.scene) viewport.scene.add(this.#shadows.floor);
    } else {
      this.#shadows?.dispose();
      this.#shadows = null;
    }
    if (spec.ambientOcclusion) (this.#ao ??= new AmbientOcclusion()).update(spec.ambientOcclusion);
    else {
      this.#ao?.dispose();
      this.#ao = null;
    }
  }

  render(backend: ThreeWebGLBackend, viewport: Viewport, rect: Readonly<ViewportRect>): void {
    const { renderer } = backend;
    if (this.#shadows) {
      const previous = renderer.getRenderTarget();
      this.#shadows.render(renderer, viewport.scene);
      renderer.setRenderTarget(previous);
    }
    if (this.#ao) this.#ao.render(renderer, viewport, rect);
    else renderer.render(viewport.scene, viewport.camera);
  }

  dispose(): void {
    if (this.#viewport?.pass === this) this.#viewport.pass = null;
    this.#viewport = null;
    this.#shadows?.dispose();
    this.#shadows = null;
    this.#ao?.dispose();
    this.#ao = null;
  }
}
