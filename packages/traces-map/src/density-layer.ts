import type { Primitive, ViewportSize } from '@mk7s/holochart-render';
import {
  AdditiveBlending,
  BufferGeometry,
  Color,
  DataTexture,
  Float32BufferAttribute,
  HalfFloatType,
  LinearFilter,
  Mesh,
  PlaneGeometry,
  Points,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  WebGLRenderTarget,
  type WebGLRenderer,
} from 'three';

interface DensityData {
  x: Float64Array;
  y: Float64Array;
  weight: Float64Array;
  radius: number;
  intensity: number;
  opacity: number;
  ramp: Uint8Array;
}

const accumulate = /* glsl */ `
varying float value;
void main() {
  vec2 d = (gl_PointCoord - 0.5) * 2.0;
  float r2 = dot(d, d);
  if (r2 > 1.0) discard;
  float kernel = (exp(-4.0 * r2) - exp(-4.0)) / (1.0 - exp(-4.0));
  gl_FragColor = vec4(value * kernel, 0.0, 0.0, 1.0);
}`;

const present = /* glsl */ `
uniform sampler2D density;
uniform sampler2D ramp;
uniform float opacity;
varying vec2 coord;
void main() {
  float amount = clamp(texture2D(density, coord).r, 0.0, 1.0);
  vec4 color = texture2D(ramp, vec2((amount * 255.0 + 0.5) / 256.0, 0.5));
  gl_FragColor = vec4(color.rgb, color.a * opacity * smoothstep(0.0, 0.12, amount));
}`;

/** Render density into a bounded target, then composite it as part of the Holochart viewport. */
export class DensityLayer implements Primitive<DensityData> {
  #accumulation = new Scene();
  #points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms: { diameter: { value: 1 }, intensity: { value: 1 } },
      vertexShader: /* glsl */ `
      attribute float weight;
      uniform float diameter;
      uniform float intensity;
      varying float value;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = diameter;
        value = min(1.0, weight / intensity);
      }`,
      fragmentShader: accumulate,
      depthWrite: false,
      depthTest: false,
      transparent: true,
      blending: AdditiveBlending,
    }),
  );
  #ramp = new DataTexture(new Uint8Array(1024), 256, 1);
  #target?: WebGLRenderTarget;
  #size = { width: 1, height: 1 };
  #radius = 20;
  #clear = new Color();
  #geometry?: Pick<DensityData, 'x' | 'y' | 'weight'>;
  readonly object = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: { density: { value: null }, ramp: { value: this.#ramp }, opacity: { value: 1 } },
      vertexShader: /* glsl */ `
      varying vec2 coord;
      void main() { coord = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: present,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );

  constructor(data: DensityData) {
    this.object.frustumCulled = this.#points.frustumCulled = false;
    this.#ramp.minFilter = this.#ramp.magFilter = LinearFilter;
    this.#accumulation.add(this.#points);
    this.object.onBeforeRender = (renderer, _scene, camera) => {
      const target = this.#getTarget(renderer);
      const previous = renderer.getRenderTarget();
      const face = renderer.getActiveCubeFace(),
        level = renderer.getActiveMipmapLevel();
      const alpha = renderer.getClearAlpha();
      renderer.getClearColor(this.#clear);
      const auto = renderer.autoClear;
      try {
        renderer.setRenderTarget(target);
        renderer.setClearColor(0x000000, 0);
        renderer.autoClear = false;
        renderer.clear(true, false, false);
        renderer.render(this.#accumulation, camera);
      } finally {
        renderer.setRenderTarget(previous, face, level);
        renderer.setClearColor(this.#clear, alpha);
        renderer.autoClear = auto;
      }
    };
    this.update(data);
  }

  #getTarget(renderer: WebGLRenderer) {
    const max = Math.min(1024, renderer.capabilities.maxTextureSize);
    const scale = Math.min(0.5, max / Math.max(1, this.#size.width, this.#size.height));
    const w = Math.max(1, Math.round(this.#size.width * scale));
    const h = Math.max(1, Math.round(this.#size.height * scale));
    if (!this.#target) {
      // The final ramp clamps at 1. An RGBA8 target can saturate earlier with the same
      // upper bound, at the cost of quantizing very faint contributions on software GL.
      const type = renderer.extensions.has('EXT_color_buffer_float')
        ? HalfFloatType
        : UnsignedByteType;
      this.#target = new WebGLRenderTarget(w, h, {
        type,
        depthBuffer: false,
        minFilter: LinearFilter,
      });
      this.object.material.uniforms['density']!.value = this.#target.texture;
    } else if (this.#target.width !== w || this.#target.height !== h) {
      this.#target.setSize(w, h);
    }
    this.#points.material.uniforms['diameter']!.value = Math.max(1, this.#radius * scale * 2);
    return this.#target;
  }

  update(data: Partial<DensityData>) {
    if (data.radius !== undefined) this.#radius = data.radius;
    if (data.opacity !== undefined) this.object.material.uniforms['opacity']!.value = data.opacity;
    if (data.intensity !== undefined)
      this.#points.material.uniforms['intensity']!.value = data.intensity;
    if (data.ramp) {
      (this.#ramp.image.data as Uint8Array).set(data.ramp);
      this.#ramp.needsUpdate = true;
    }
    const { x, y, weight } = data;
    if (
      !x ||
      !y ||
      !weight ||
      (this.#geometry?.x === x && this.#geometry.y === y && this.#geometry.weight === weight)
    )
      return;
    this.#geometry = { x, y, weight };
    const positions: number[] = [],
      values: number[] = [];
    const first = x.findIndex((v, i) => Number.isFinite(v + y[i]!));
    const cx = first < 0 ? 0.5 : x[first]!,
      cy = first < 0 ? 0.5 : y[first]!;
    for (let i = 0; i < x.length; i++) {
      if (Number.isFinite(x[i]! + y[i]!) && weight[i]! > 0) {
        positions.push(x[i]! - cx, y[i]! - cy, 0);
        values.push(weight[i]!);
      }
    }
    this.#points.position.set(cx, cy, 0);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
    geometry.setAttribute('weight', new Float32BufferAttribute(values, 1));
    this.#points.geometry.dispose();
    this.#points.geometry = geometry;
  }

  setTransform() {}
  setViewport({ width, height }: ViewportSize) {
    this.#size = { width, height };
  }

  dispose() {
    this.#target?.dispose();
    this.#points.geometry.dispose();
    this.#points.material.dispose();
    this.#ramp.dispose();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
