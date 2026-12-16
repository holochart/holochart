import type { Primitive, ViewportSize } from '@mk7s/holochart-render';
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Color,
  DataTexture,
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

import {
  DEFAULT_DENSITY_RADIUS,
  DENSITY_PAGE_THRESHOLD,
  MAX_DENSITY_RADIUS,
  densityPointRadius,
} from './density-data.ts';
import type { DensityPages } from './density-pages.ts';

export interface DensitySites {
  x: Float64Array;
  y: Float64Array;
  /** Undefined assigns a unit weight to every point. */
  weight: Float64Array | undefined;
}

interface DensityData extends DensitySites {
  radius: number | ArrayLike<unknown>;
  intensity: number;
  range: readonly [number, number];
  opacity: number;
  ramp: Uint8Array;
}

function contributes(x: number, y: number, weight: number): boolean {
  return Number.isFinite(x + y) && weight > 0;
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
uniform vec2 colorRange;
varying vec2 coord;
void main() {
  float amount = clamp(texture2D(density, coord).r, 0.0, 1.0);
  float span = colorRange.y - colorRange.x;
  float mapped = span > 0.0 ? (amount - colorRange.x) / span : 0.5;
  vec4 color = texture2D(ramp, vec2((clamp(mapped, 0.0, 1.0) * 255.0 + 0.5) / 256.0, 0.5));
  gl_FragColor = vec4(color.rgb, color.a * opacity * smoothstep(0.0, 0.12, amount));
}`;

/** Render density into a bounded target, then composite it as part of the Holochart viewport. */
export class DensityLayer implements Primitive<DensityData> {
  #accumulation = new Scene();
  #points = new Points(
    new BufferGeometry(),
    new ShaderMaterial({
      uniforms: {
        sharedRadius: { value: DEFAULT_DENSITY_RADIUS },
        diameterScale: { value: 1 },
        intensity: { value: 1 },
      },
      vertexShader: /* glsl */ `
      attribute float pointRadius;
      uniform float sharedRadius;
      uniform float diameterScale;
      uniform float intensity;
      varying float value;
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position.xy, 0.0, 1.0);
        float radius = sharedRadius > 0.0 ? sharedRadius : pointRadius;
        gl_PointSize = max(1.0, radius * diameterScale);
        value = radius > 0.0 ? min(1.0, position.z / intensity) : 0.0;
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
  #radius: DensityData['radius'] = DEFAULT_DENSITY_RADIUS;
  #clear = new Color();
  #sites?: DensitySites;
  #pages?: DensityPages;
  #ready?: Promise<void>;
  readonly #invalidate: () => void;
  readonly object = new Mesh(
    new PlaneGeometry(2, 2),
    new ShaderMaterial({
      uniforms: {
        density: { value: null },
        ramp: { value: this.#ramp },
        opacity: { value: 1 },
        colorRange: { value: [0, 1] },
      },
      vertexShader: /* glsl */ `
      varying vec2 coord;
      void main() { coord = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
      fragmentShader: present,
      transparent: true,
      depthWrite: false,
      depthTest: false,
    }),
  );

  get ready(): Promise<void> | undefined {
    return this.#ready;
  }

  constructor(data: DensityData, invalidate: () => void) {
    this.#invalidate = invalidate;
    this.object.frustumCulled = this.#points.frustumCulled = false;
    // Scalar radii need only a uniform and no per-sample buffer.
    Object.assign(this.#points.material.defaultAttributeValues, { pointRadius: [0] });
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
        if (this.#pages) {
          const radius = typeof this.#radius === 'number' ? this.#radius : MAX_DENSITY_RADIUS;
          const geometry = this.#points.geometry;
          try {
            this.#pages.draw(
              camera,
              1 + (2 * radius) / this.#size.width,
              1 + (2 * radius) / this.#size.height,
              (page, x, y) => {
                this.#points.geometry = page;
                this.#points.position.set(x, y, 0);
                renderer.render(this.#accumulation, camera);
              },
            );
          } finally {
            this.#points.geometry = geometry;
          }
        } else if (this.#sites && this.#sites.x.length <= DENSITY_PAGE_THRESHOLD) {
          renderer.render(this.#accumulation, camera);
        }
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
    this.#points.material.uniforms['diameterScale']!.value = scale * 2;
    return this.#target;
  }

  update(data: Partial<DensityData>) {
    if (data.opacity !== undefined) this.object.material.uniforms['opacity']!.value = data.opacity;
    if (data.intensity !== undefined)
      this.#points.material.uniforms['intensity']!.value = data.intensity;
    if (data.range) this.object.material.uniforms['colorRange']!.value = data.range;
    if (data.ramp) {
      (this.#ramp.image.data as Uint8Array).set(data.ramp);
      this.#ramp.needsUpdate = true;
    }
    const { x, y, weight } = data;
    const changed =
      x && y && (this.#sites?.x !== x || this.#sites.y !== y || this.#sites.weight !== weight);
    if (changed) this.#sites = { x, y, weight };
    const previousRadius = this.#radius;
    const radius = (this.#radius = data.radius ?? previousRadius);
    this.#points.material.uniforms['sharedRadius']!.value = typeof radius === 'number' ? radius : 0;
    const sites = this.#sites;
    if (!sites) return;
    if (sites.x.length > DENSITY_PAGE_THRESHOLD) {
      if (this.#pages) this.#pages.update(sites, radius);
      else if (!this.#ready) this.#loadPages();
      return;
    }
    this.#dropPages();
    if (changed) this.#updateGeometry(sites);
    if (typeof radius !== 'number' && (changed || radius !== previousRadius))
      this.#updatePointRadii(radius);
  }

  #loadPages() {
    this.#points.geometry.dispose();
    this.#points.geometry = new BufferGeometry();
    const loading = import('./density-pages.ts')
      .then(({ DensityPages }) => {
        if (this.#ready !== loading) return;
        this.#pages = new DensityPages();
        this.#pages.update(this.#sites!, this.#radius);
        this.#invalidate();
      })
      .catch((error: unknown) => {
        if (this.#ready === loading)
          console.error('[holochart] could not load map density pages:', error);
      })
      .finally(() => {
        if (this.#ready === loading) this.#ready = undefined;
      });
    this.#ready = loading;
  }

  #dropPages() {
    this.#ready = undefined;
    this.#pages?.dispose();
    this.#pages = undefined;
  }

  #updateGeometry({ x, y, weight }: DensitySites) {
    const first = x.findIndex((v, i) => Number.isFinite(v + y[i]!));
    const cx = first < 0 ? 0.5 : x[first]!,
      cy = first < 0 ? 0.5 : y[first]!;
    let count = 0;
    for (let i = 0; i < x.length; i++) {
      if (contributes(x[i]!, y[i]!, weight?.[i] ?? 1)) count++;
    }
    // Samples lie on the Mercator plane. Store weight in the third component and write the
    // upload array directly, avoiding a separate weight buffer and boxed arrays of all points.
    const samples = new Float32Array(count * 3);
    let offset = 0;
    for (let i = 0; i < x.length; i++) {
      const value = weight?.[i] ?? 1;
      if (!contributes(x[i]!, y[i]!, value)) continue;
      samples[offset++] = x[i]! - cx;
      samples[offset++] = y[i]! - cy;
      samples[offset++] = value;
    }
    this.#points.position.set(cx, cy, 0);
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new BufferAttribute(samples, 3));
    this.#points.geometry.dispose();
    this.#points.geometry = geometry;
  }

  #updatePointRadii(radii: ArrayLike<unknown>) {
    const { x, y, weight } = this.#sites!;
    const geometry = this.#points.geometry;
    const existing = geometry.getAttribute('pointRadius');
    const sizes =
      existing ?? new BufferAttribute(new Float32Array(geometry.getAttribute('position').count), 1);
    let point = 0;
    for (let i = 0; i < x.length; i++) {
      if (!contributes(x[i]!, y[i]!, weight?.[i] ?? 1)) continue;
      sizes.setX(point++, densityPointRadius(radii[i]));
    }
    if (existing) sizes.needsUpdate = true;
    else geometry.setAttribute('pointRadius', sizes);
  }

  setTransform() {}
  setViewport({ width, height }: ViewportSize) {
    this.#size = { width, height };
  }

  dispose() {
    this.#dropPages();
    this.#sites = undefined;
    this.#target?.dispose();
    this.#points.geometry.dispose();
    this.#points.material.dispose();
    this.#ramp.dispose();
    this.object.geometry.dispose();
    this.object.material.dispose();
  }
}
