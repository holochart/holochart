/**
 * Point density for big scatter traces (`marker.aggregate`, backlog V3-S1), loaded with a dynamic
 * `import()` the first time a trace asks for it (see `density-loader.ts`).
 *
 * ## Drawing: three GPU passes, no read-back
 *
 * {@link DensityPrimitive} draws a trace as a per-pixel count of its points, coloured on a log
 * scale, in the spirit of Datashader, but with the binning on the GPU:
 *
 * 1. **Bin**: every point is one 1-px `POINTS` vertex, projected with the chart's own camera and
 *    data transform into a float render target the size of the GL viewport, with additive
 *    blending: texel = number of points in that device pixel. Positions are RTC-encoded float32
 *    deltas (ADR-008), uploaded once per calc when small enough, and paged by view otherwise.
 * 2. **Max**: every texel of the bin target is a vertex drawn into a 1×1 target with `MAX`
 *    blending (empty texels are moved off-screen first), so the largest count stays on the GPU.
 * 3. **Colour**: a quad over the viewport reads its texel with `texelFetch(gl_FragCoord)` and maps
 *    `log(count) / log(max)` through the colorscale LUT; empty pixels are discarded.
 *
 * Passes 1 and 2 run from the colour quad's `onBeforeRender` (as three's `Reflector` does), only
 * when the camera, transform, viewport or data changed since the last frame, and restore the
 * renderer's target, viewport and scissor afterwards. They need float render targets with
 * blending (`EXT_color_buffer_float` + `EXT_float_blend`, on every desktop browser); without
 * them counts go to a half-float target (exact up to 2048 per pixel), and without that to 8 bits
 * (up to 255 per pixel).
 *
 * ## Deciding when to aggregate
 *
 * {@link densityEstimate} keeps a summed-area table of the points over a 256 × 256 grid of their
 * bounding box, built once per calc, so the number of points in any view is an O(1) estimate
 * (uniform within a cell). `'auto'` aggregates while points per CSS px of plot area exceed
 * `marker.aggregatethreshold`, with hysteresis so a view near the threshold does not flicker.
 */
import {
  AddEquation,
  Box3,
  Sphere,
  Vector3,
  BufferAttribute,
  BufferGeometry,
  CustomBlending,
  DataUtils,
  FloatType,
  GLSL3,
  HalfFloatType,
  MaxEquation,
  Mesh,
  NearestFilter,
  OneFactor,
  OrthographicCamera,
  Points,
  RedFormat,
  Scene,
  ShaderMaterial,
  UnsignedByteType,
  Vector2,
  Vector4,
  WebGLRenderTarget,
  Color,
  type Camera,
  type TextureDataType,
  type WebGLRenderer,
} from 'three';
import {
  acquireColorscaleTexture,
  applyTransformUniforms,
  computeOrigin,
  COLORSCALE_LUT_SIZE,
  createTransformUniforms,
  syncViewportUniforms,
  TRANSFORM_GLSL,
  UNIT_QUAD_KEY,
  createUnitQuadTemplate,
  type Colorscale,
  type ColorscaleInterpolation,
  type ColorscaleTextureHandle,
  type DataTransform,
  type Primitive,
  type PrimitiveContext,
  type Vec3,
  type ViewportSize,
} from '@mk7s/holochart-render';
import { toRGBA, type FullTrace } from '@mk7s/holochart-core';
import type { RGBA } from '@mk7s/holochart-render';
import {
  providePagedSelectionEvents,
  type HoverContext,
  type HoverPoint,
  type HoverQuery,
  type SelectionEventData,
  type SelectionQuery,
  type TracePlotContext,
} from '@mk7s/holochart-runtime';
import type { ScatterCalc } from './calc.ts';
import { resolveColorscale } from '../shared/colorscale.ts';
import { markerOf, traceOpacity } from './style.ts';
import { DENSITY_PAGE_THRESHOLD } from './density-limits.ts';
import { DensityPages } from './density-pages.ts';
import { createDensityReader, type DensityCount, type DensityRead } from './density-reader.ts';
import {
  densitySelection,
  densitySelectionQueries,
  pagedSelectionEvents,
} from './density-selection.ts';
import type { spatialForHover } from './spatial.ts';

type SelectionBin = NonNullable<SelectionEventData['bins']>[number];

// ---- Estimating points in view ----------------------------------------------------------------

/** Cells per side of the summed-area table. */
export const ESTIMATE_GRID = 256;

/** Point counts of a calc over a grid of its bounding box, for O(1) counts of any rectangle. */
export interface DensityEstimate {
  /** Finite points. */
  readonly count: number;
  /** Bounding box of the finite points (linear). */
  readonly x0: number;
  readonly x1: number;
  readonly y0: number;
  readonly y1: number;
  /** `(G + 1)²` prefix sums: `sat[j * (G + 1) + i]` = points in cells `[0, i) × [0, j)`. */
  readonly sat: Float64Array;
}

/** Build the summed-area table of the finite points of `x`, `y` (one pass to bound, one to bin). */
export function densityEstimate(
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  grid = ESTIMATE_GRID,
): DensityEstimate {
  const n = Math.min(x.length, y.length);
  let x0 = Infinity;
  let x1 = -Infinity;
  let y0 = Infinity;
  let y1 = -Infinity;
  let count = 0;
  for (let i = 0; i < n; i++) {
    const px = x[i]!;
    const py = y[i]!;
    if (!(px - px === 0 && py - py === 0)) continue; // non-finite
    count++;
    if (px < x0) x0 = px;
    if (px > x1) x1 = px;
    if (py < y0) y0 = py;
    if (py > y1) y1 = py;
  }
  const side = grid + 1;
  const sat = new Float64Array(side * side);
  if (count === 0) return { count, x0: 0, x1: 0, y0: 0, y1: 0, sat };
  // A degenerate extent still bins (into the first cell) without dividing by zero.
  const sx = x1 > x0 ? grid / (x1 - x0) : 0;
  const sy = y1 > y0 ? grid / (y1 - y0) : 0;
  const last = grid - 1;
  for (let i = 0; i < n; i++) {
    const px = x[i]!;
    const py = y[i]!;
    if (!(px - px === 0 && py - py === 0)) continue;
    const ci = Math.min(last, ((px - x0) * sx) | 0);
    const cj = Math.min(last, ((py - y0) * sy) | 0);
    sat[(cj + 1) * side + ci + 1]! += 1;
  }
  for (let j = 1; j < side; j++) {
    let row = 0;
    for (let i = 1; i < side; i++) {
      row += sat[j * side + i]!;
      sat[j * side + i] = row + sat[(j - 1) * side + i]!;
    }
  }
  return { count, x0, x1, y0, y1, sat };
}

/** The table at fractional grid coordinates (bilinear: points spread evenly within cells). */
function satAt(e: DensityEstimate, u: number, v: number, grid: number): number {
  const side = grid + 1;
  const iu = Math.min(grid - 1, Math.floor(u));
  const iv = Math.min(grid - 1, Math.floor(v));
  const fu = u - iu;
  const fv = v - iv;
  const s = e.sat;
  const a = s[iv * side + iu]!;
  const b = s[iv * side + iu + 1]!;
  const c = s[(iv + 1) * side + iu]!;
  const d = s[(iv + 1) * side + iu + 1]!;
  return (a * (1 - fu) + b * fu) * (1 - fv) + (c * (1 - fu) + d * fu) * fv;
}

/** Estimated number of points in the linear rectangle `[xa, xb] × [ya, yb]` (either order). */
export function pointsIn(
  e: DensityEstimate,
  xa: number,
  xb: number,
  ya: number,
  yb: number,
  grid = ESTIMATE_GRID,
): number {
  if (e.count === 0) return 0;
  const lox = Math.min(xa, xb);
  const hix = Math.max(xa, xb);
  const loy = Math.min(ya, yb);
  const hiy = Math.max(ya, yb);
  if (hix < e.x0 || lox > e.x1 || hiy < e.y0 || loy > e.y1) return 0;
  // A degenerate extent: all points are on a line (or one spot); count them whole if inside.
  const gx = (v: number): number =>
    e.x1 > e.x0
      ? Math.min(grid, Math.max(0, ((v - e.x0) / (e.x1 - e.x0)) * grid))
      : v >= e.x0
        ? grid
        : 0;
  const gy = (v: number): number =>
    e.y1 > e.y0
      ? Math.min(grid, Math.max(0, ((v - e.y0) / (e.y1 - e.y0)) * grid))
      : v >= e.y0
        ? grid
        : 0;
  const u0 = e.x1 > e.x0 ? gx(lox) : 0;
  const u1 = gx(hix);
  const v0 = e.y1 > e.y0 ? gy(loy) : 0;
  const v1 = gy(hiy);
  const total =
    satAt(e, u1, v1, grid) -
    satAt(e, u0, v1, grid) -
    satAt(e, u1, v0, grid) +
    satAt(e, u0, v0, grid);
  return Math.max(0, total);
}

/** `marker.aggregate`: never, by points per px, always, in hexagons, or as a smoothed density. */
export type AggregateMode = false | 'auto' | 'density' | 'hexbin' | 'kde';

/**
 * Whether to draw density: always for `'density'`; for `'auto'`, while the estimated points per
 * CSS px of plot area exceed `threshold`. Once aggregating, it takes half the threshold to switch
 * back to markers (`wasDensity`), so a view at the threshold does not flicker.
 */
export function wantsDensity(
  mode: AggregateMode,
  threshold: number,
  pointsInView: number,
  plotPixels: number,
  wasDensity: boolean,
): boolean {
  if (mode === 'density' || mode === 'hexbin' || mode === 'kde') return true;
  if (mode !== 'auto') return false;
  if (!(plotPixels > 0)) return wasDensity;
  const perPixel = pointsInView / plotPixels;
  return perPixel > (wasDensity ? threshold / 2 : threshold);
}

// ---- Positions --------------------------------------------------------------------------------

/** The finite points of a calc as RTC float32 pairs (ADR-008), shared by every view of the calc. */
export interface DensityPositions {
  readonly origin: Vec3;
  /** `[x0 - ox, y0 - oy, x1 - ox, …]` of the finite points. */
  readonly xy: Float32Array;
  readonly count: number;
}

export function densityPositions(x: ArrayLike<number>, y: ArrayLike<number>): DensityPositions {
  const n = Math.min(x.length, y.length);
  const origin = computeOrigin(x, y);
  const xy = new Float32Array(2 * n);
  let k = 0;
  const [ox, oy] = origin;
  for (let i = 0; i < n; i++) {
    const px = x[i]!;
    const py = y[i]!;
    if (!(px - px === 0 && py - py === 0)) continue;
    xy[k++] = px - ox;
    xy[k++] = py - oy;
  }
  return { origin, xy: k === xy.length ? xy : xy.slice(0, k), count: k / 2 };
}

// ---- Shaders ----------------------------------------------------------------------------------

/**
 * Hexagonal bins (V3-C2, `aggregate: 'hexbin'`): pointy-top hexagons of circumradius `r` device
 * px tiling the viewport from its bottom-left corner. `hexCell` gives the cell of viewport px `p`
 * in offset coordinates (odd rows shifted right), and `hexInside` how far `p` is inside its
 * cell's edges.
 */
export const HEX_GLSL = /* glsl */ `
vec2 hexAxial(vec2 p, float r) {
  float q = (0.5773502692 * p.x - p.y / 3.0) / r;
  float s = (2.0 / 3.0) * p.y / r;
  vec3 c = vec3(q, s, -q - s);
  vec3 rc = round(c);
  vec3 d = abs(rc - c);
  if (d.x > d.y && d.x > d.z) rc.x = -rc.y - rc.z;
  else if (d.y > d.z) rc.y = -rc.x - rc.z;
  return rc.xy;
}
vec2 hexCell(vec2 p, float r) {
  vec2 a = hexAxial(p, r);
  return vec2(a.x + (a.y - mod(a.y, 2.0)) / 2.0, a.y);
}
float hexInside(vec2 p, float r) {
  vec2 a = hexAxial(p, r);
  vec2 center = vec2(r * 1.7320508076 * (a.x + a.y / 2.0), r * 1.5 * a.y);
  vec2 d = abs(p - center);
  return r * 0.8660254038 - max(d.x, 0.5 * d.x + 0.8660254038 * d.y);
}
`;

/** Cells kept beyond each edge of the viewport, so hexagons cut by an edge count every point. */
export const HEX_MARGIN = 2;

/** Size in cells of the hexbin target for a viewport of `width` × `height` device px. */
export function hexGrid(width: number, height: number, r: number): [number, number] {
  return [
    Math.ceil(width / (Math.sqrt(3) * r)) + 2 * HEX_MARGIN + 1,
    Math.ceil(height / (1.5 * r)) + 2 * HEX_MARGIN + 1,
  ];
}

const BIN_VERTEX = /* glsl */ `
${TRANSFORM_GLSL}
${HEX_GLSL}
uniform float uHex;
uniform vec2 uView;
uniform vec2 uCells;
void main() {
  vec4 clip = hcDataToClip(vec3(position.xy, 0.0));
  if (uHex > 0.0) {
    // Into the texel of the point's hexagon. Points more than a hexagon outside the view are dropped.
    vec2 p = (clip.xy / clip.w * 0.5 + 0.5) * uView;
    bool outside = any(lessThan(p, vec2(-2.0 * uHex))) || any(greaterThan(p, uView + 2.0 * uHex));
    vec2 cell = hexCell(p, uHex) + ${HEX_MARGIN}.0;
    clip = outside ? vec4(2.0, 2.0, 2.0, 1.0) : vec4((cell + 0.5) / uCells * 2.0 - 1.0, 0.0, 1.0);
  }
  gl_Position = clip;
  gl_PointSize = 1.0;
}
`;

const BIN_FRAGMENT = /* glsl */ `
uniform float uUnit;
out highp vec4 fragColor;
void main() {
  fragColor = vec4(uUnit, 0.0, 0.0, 1.0);
}
`;

const MAX_VERTEX = /* glsl */ `
uniform highp sampler2D uDensity;
uniform ivec2 uSize;
out float vCount;
void main() {
  ivec2 p = ivec2(gl_VertexID % uSize.x, gl_VertexID / uSize.x);
  vCount = texelFetch(uDensity, p, 0).r;
  // Empty texels never reach the rasterizer: only covered pixels contend for the one target texel.
  gl_Position = vCount > 0.0 ? vec4(0.0, 0.0, 0.0, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
  gl_PointSize = 1.0;
}
`;

const MAX_FRAGMENT = /* glsl */ `
in float vCount;
out highp vec4 fragColor;
void main() {
  fragColor = vec4(vCount, 0.0, 0.0, 1.0);
}
`;

const COLOR_VERTEX = /* glsl */ `
void main() {
  // The unit quad covers the whole GL viewport: the bin target has the viewport's size.
  gl_Position = vec4(position.xy * 2.0 - 1.0, 0.0, 1.0);
}
`;

/** Kernel half-width in sigmas: beyond 3σ a Gaussian weighs under 1.2% of its peak. */
export const KDE_SIGMAS = 3;
/** Most taps a blur pass takes on each side, so a large bandwidth stays one frame's work. */
export const KDE_MAX_RADIUS = 96;

/** Taps on each side of a 1D Gaussian of `sigma` device px. */
export function kdeRadius(sigma: number): number {
  return Math.max(1, Math.min(KDE_MAX_RADIUS, Math.ceil(KDE_SIGMAS * sigma)));
}

/**
 * 2D kernel density (V3-C2, `aggregate: 'kde'`): one pass of a separable Gaussian over the
 * per-pixel counts, along `uDir`. Two passes (x, then y) make the 2D kernel. Weights sum to one,
 * so the result is the smoothed count per pixel. Pixels outside the target count as empty.
 */
const BLUR_FRAGMENT = /* glsl */ `
uniform highp sampler2D uSource;
uniform ivec2 uDir;
uniform ivec2 uSize;
uniform float uSigma;
uniform int uRadius;
out highp vec4 fragColor;
void main() {
  ivec2 p = ivec2(gl_FragCoord.xy);
  float k = -0.5 / (uSigma * uSigma);
  float sum = 0.0;
  float weights = 0.0;
  for (int i = -uRadius; i <= uRadius; i++) {
    float w = exp(k * float(i * i));
    weights += w;
    ivec2 q = p + uDir * i;
    if (q.x < 0 || q.y < 0 || q.x >= uSize.x || q.y >= uSize.y) continue;
    sum += texelFetch(uSource, q, 0).r * w;
  }
  fragColor = vec4(sum / weights, 0.0, 0.0, 1.0);
}
`;

const COLOR_FRAGMENT = /* glsl */ `
${HEX_GLSL}
uniform highp sampler2D uDensity;
uniform highp sampler2D uMax;
uniform sampler2D uLut;
uniform float uLutSize;
uniform float uUnit;
uniform float uOpacity;
uniform vec4 uViewport;
uniform ivec2 uSize;
uniform float uHex;
uniform float uPixelRatio;
uniform float uLinear;
out highp vec4 fragColor;
void main() {
  vec2 f = gl_FragCoord.xy - uViewport.xy;
  ivec2 p = ivec2(f);
  if (uHex > 0.0) {
    // A one-CSS-px gap between hexagons.
    if (hexInside(f, uHex) < 0.5 * uPixelRatio) discard;
    p = ivec2(hexCell(f, uHex)) + ${HEX_MARGIN};
  }
  if (p.x < 0 || p.y < 0 || p.x >= uSize.x || p.y >= uSize.y) discard;
  float count = texelFetch(uDensity, p, 0).r / uUnit;
  float peak = texelFetch(uMax, ivec2(0), 0).r / uUnit;
  float t;
  if (uLinear > 0.5) {
    // A smoothed density reads on a linear scale; under 2% of the peak is left transparent.
    if (!(peak > 0.0) || count < 0.02 * peak) discard;
    t = clamp(count / peak, 0.0, 1.0);
  } else {
    if (count < 0.5) discard;
    float top = max(peak, 1.0);
    // One point is the bottom of the scale; the densest pixel its top.
    t = top > 1.5 ? clamp(log(count) / log(top), 0.0, 1.0) : 1.0;
  }
  vec4 c = texture(uLut, vec2((t * (uLutSize - 1.0) + 0.5) / uLutSize, 0.5));
  fragColor = vec4(c.rgb, c.a * uOpacity);
}
`;

// ---- The primitive ----------------------------------------------------------------------------

/** Data for {@link DensityPrimitive}. */
export interface DensityData {
  positions: DensityPositions;
  /** sRGB 0–1 stops: position 0 = one point per pixel, 1 = the densest pixel in view. */
  colorscale: Colorscale;
  interpolation: ColorscaleInterpolation;
  /** Multiplies the colorscale's alpha. */
  opacity: number;
  /** Hexagon circumradius in CSS px (`aggregate: 'hexbin'`); 0 bins by pixel. */
  hex: number;
  /** Gaussian kernel standard deviation in CSS px (`aggregate: 'kde'`); 0 for no smoothing. */
  kde: number;
}

/** Count encoding of a render target: texel type and the value one point adds. */
interface Encoding {
  readonly type: TextureDataType;
  readonly unit: number;
}

/** The best count encoding the renderer can blend into (see the module comment). */
export function densityEncoding(has: (extension: string) => boolean): Encoding {
  if (has('EXT_color_buffer_float') && has('EXT_float_blend')) return { type: FloatType, unit: 1 };
  if (has('EXT_color_buffer_half_float') || has('EXT_color_buffer_float')) {
    return { type: HalfFloatType, unit: 1 };
  }
  return { type: UnsignedByteType, unit: 1 / 255 };
}

function countTarget(width: number, height: number, type: TextureDataType): WebGLRenderTarget {
  const target = new WebGLRenderTarget(width, height, {
    type,
    format: RedFormat,
    minFilter: NearestFilter,
    magFilter: NearestFilter,
    depthBuffer: false,
    stencilBuffer: false,
    generateMipmaps: false,
  });
  target.texture.name = 'holochart:density';
  return target;
}

function blending(
  material: ShaderMaterial,
  equation: typeof AddEquation | typeof MaxEquation,
): void {
  material.blending = CustomBlending;
  material.blendEquation = equation;
  material.blendSrc = OneFactor;
  material.blendDst = OneFactor;
  material.blendEquationAlpha = equation;
  material.blendSrcAlpha = OneFactor;
  material.blendDstAlpha = OneFactor;
  material.depthTest = false;
  material.depthWrite = false;
  material.transparent = true;
}

const savedClear = new Color();

/** A camera the max pass does not use (its vertices are already in clip space). */
const IDLE_CAMERA = new OrthographicCamera();

/**
 * A scatter trace drawn as point density (see the module comment): one quad on screen, two
 * off-screen passes before it. Implements {@link Primitive} like the other primitives: `update`
 * patches data, `setTransform` only changes uniforms.
 */
export class DensityPrimitive implements Primitive<DensityData> {
  readonly object: Mesh;
  readonly #context: PrimitiveContext;
  #data: DensityData;
  #transform: DataTransform | undefined;
  #lut: ColorscaleTextureHandle | undefined;
  readonly #binUniforms = {
    ...createTransformUniforms(),
    uUnit: { value: 1 },
    uHex: { value: 0 },
    uView: { value: new Vector2(1, 1) },
    uCells: { value: new Vector2(1, 1) },
  };
  readonly #binMaterial: ShaderMaterial;
  readonly #binGeometry = new BufferGeometry();
  readonly #binPoints: Points;
  #pages: DensityPages | undefined;
  readonly #binScene = new Scene();
  readonly #maxUniforms = {
    uDensity: { value: null as WebGLRenderTarget['texture'] | null },
    uSize: { value: [1, 1] as [number, number] },
  };
  readonly #maxMaterial: ShaderMaterial;
  readonly #maxGeometry = new BufferGeometry();
  readonly #maxScene = new Scene();
  readonly #colorUniforms = {
    uDensity: { value: null as WebGLRenderTarget['texture'] | null },
    uMax: { value: null as WebGLRenderTarget['texture'] | null },
    uLut: { value: null as ColorscaleTextureHandle['texture'] | null },
    uLutSize: { value: COLORSCALE_LUT_SIZE },
    uUnit: { value: 1 },
    uOpacity: { value: 1 },
    uViewport: { value: new Vector4(0, 0, 1, 1) },
    uResolution: { value: new Vector2(1, 1) },
    uPixelRatio: { value: 1 },
    uSize: { value: [1, 1] as [number, number] },
    uHex: { value: 0 },
    uLinear: { value: 0 },
  };
  readonly #blurUniforms = {
    uSource: { value: null as WebGLRenderTarget['texture'] | null },
    uDir: { value: [1, 0] as [number, number] },
    uSize: { value: [1, 1] as [number, number] },
    uSigma: { value: 1 },
    uRadius: { value: 1 },
  };
  readonly #blurMaterial: ShaderMaterial;
  readonly #blurScene = new Scene();
  #blurX: WebGLRenderTarget | undefined;
  #blurY: WebGLRenderTarget | undefined;
  readonly #colorMaterial: ShaderMaterial;
  #bins: WebGLRenderTarget | undefined;
  #max: WebGLRenderTarget | undefined;
  #encoding: Encoding | undefined;
  /** What the bins were last drawn for; a frame with the same key reuses them. */
  #binnedKey = '';
  #dataVersion = 0;
  #disposed = false;
  #renderer: WebGLRenderer | undefined;
  #hoverCalc: ScatterCalc | undefined;
  #reader: ReturnType<typeof createDensityReader> | undefined;
  #selectionRead: Promise<unknown> | undefined;
  #selectionVersion = 0;

  constructor(context: PrimitiveContext, data: DensityData) {
    this.#context = context;
    this.#data = { ...data };

    this.#binMaterial = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: BIN_VERTEX,
      fragmentShader: BIN_FRAGMENT,
      uniforms: this.#binUniforms,
    });
    blending(this.#binMaterial, AddEquation);
    this.#binPoints = new Points(this.#binGeometry, this.#binMaterial);
    this.#binPoints.frustumCulled = false;
    this.#binScene.add(this.#binPoints);

    this.#maxMaterial = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: MAX_VERTEX,
      fragmentShader: MAX_FRAGMENT,
      uniforms: this.#maxUniforms,
    });
    blending(this.#maxMaterial, MaxEquation);
    const texels = new Points(this.#maxGeometry, this.#maxMaterial);
    texels.frustumCulled = false;
    this.#maxScene.add(texels);

    this.#colorMaterial = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: COLOR_VERTEX,
      fragmentShader: COLOR_FRAGMENT,
      uniforms: this.#colorUniforms,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    });
    const quad = context.resources.acquire(UNIT_QUAD_KEY, createUnitQuadTemplate);
    this.object = new Mesh(quad, this.#colorMaterial);

    this.#blurMaterial = new ShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: COLOR_VERTEX,
      fragmentShader: BLUR_FRAGMENT,
      uniforms: this.#blurUniforms,
      depthTest: false,
      depthWrite: false,
    });
    const blur = new Mesh(quad, this.#blurMaterial);
    blur.frustumCulled = false;
    this.#blurScene.add(blur);
    this.object.name = 'holochart:density';
    this.object.frustumCulled = false;
    this.object.onBeforeRender = (renderer, _scene, camera) => {
      this.#beforeRender(renderer, camera);
    };

    this.#writePositions();
    this.#writeLut();
    this.#colorUniforms.uOpacity.value = this.#data.opacity;
  }

  /** The current data. */
  get current(): Readonly<DensityData> {
    return this.#data;
  }

  update(patch: Partial<DensityData>): void {
    if (this.#disposed) return;
    const prev = this.#data;
    this.#data = { ...prev, ...patch };
    if (patch.positions && patch.positions !== prev.positions) this.#writePositions();
    if (
      (patch.colorscale && patch.colorscale !== prev.colorscale) ||
      (patch.interpolation && patch.interpolation !== prev.interpolation)
    ) {
      this.#writeLut();
    }
    this.#colorUniforms.uOpacity.value = this.#data.opacity;
    this.#context.invalidate();
  }

  setTransform(transform: DataTransform): void {
    if (this.#disposed) return;
    this.#transform = { ...transform };
    applyTransformUniforms(this.#binUniforms, this.#transform, this.#data.positions.origin);
    this.#context.invalidate();
  }

  setViewport(_size: ViewportSize): void {
    // The passes size themselves from the GL viewport of each draw (see #beforeRender).
  }

  dispose(): void {
    if (this.#disposed) return;
    this.#disposed = true;
    this.recordHoverView(undefined);
    this.#reader?.dispose();
    this.#renderer = undefined;
    this.object.removeFromParent();
    this.#bins?.dispose();
    this.#max?.dispose();
    this.#blurX?.dispose();
    this.#blurY?.dispose();
    this.#bins = this.#max = this.#blurX = this.#blurY = undefined;
    this.#blurMaterial.dispose();
    this.#lut?.release();
    this.#lut = undefined;
    this.#binGeometry.dispose();
    this.#pages?.dispose();
    this.#maxGeometry.dispose();
    this.#binMaterial.dispose();
    this.#maxMaterial.dispose();
    this.#colorMaterial.dispose();
    this.#context.resources.release(UNIT_QUAD_KEY);
  }

  /** Register just the live view of pixel bins. Dispose clears retained calcs too. */
  recordHoverView(calc: ScatterCalc | undefined, size?: Readonly<ViewportSize>): void {
    const previous = this.#hoverCalc;
    if (previous && previous !== calc) {
      if (PIXEL_VIEWS.get(previous)?.primitive === this) PIXEL_VIEWS.delete(previous);
      this.#reader?.cancel();
    }
    this.#hoverCalc = calc;
    if (calc && size) {
      providePagedSelection();
      PIXEL_VIEWS.set(calc, { primitive: this, size });
    }
  }

  sample(x: number, y: number, refresh: () => void): DensityCount | undefined {
    if (!this.#renderer || !this.#binnedKey) return undefined;
    this.#reader ??= createDensityReader((request) => this.#readBin(request));
    return this.#reader.get({ x, y, frame: this.#binnedKey, refresh });
  }

  async #readBin({
    x,
    y,
    frame,
  }: Pick<DensityRead, 'x' | 'y' | 'frame'>): Promise<DensityCount | undefined> {
    const pixels = await this.#readCounts(x, y, 1, 1, frame);
    if (!pixels) return undefined;
    const count = pixels.countAt(0, 0);
    return { count: Math.min(count, pixels.limit), limited: count >= pixels.limit };
  }

  /** Count one selected device pixel independently of the coalesced hover reads. */
  async selectBin(
    column: number,
    row: number,
    curveNumber: number,
  ): Promise<SelectionBin | null | undefined> {
    const frame = this.#binnedKey;
    if (!frame) return undefined;
    const pixel = await this.#readBin({ x: column, y: row, frame });
    if (!pixel || frame !== this.#binnedKey || this.#disposed) return undefined;
    const { count, limited } = pixel;
    if (!(count > 0)) return null;
    return limited
      ? { curveNumber, row, column, count, countLimited: true }
      : { curveNumber, row, column, count };
  }

  /** Read the existing count texture for a committed paged selection. */
  async selectBins(
    queries: readonly SelectionQuery[],
    transform: DataTransform,
    ratio: number,
    curveNumber: number,
  ): Promise<SelectionEventData['bins']> {
    const bins = this.#bins;
    if (!bins || !this.#binnedKey) return undefined;
    const region = densitySelection(queries, transform, ratio, bins.width, bins.height);
    if (!region) return undefined;
    const { x, y, width, height } = region;
    const frame = this.#binnedKey;
    const version = ++this.#selectionVersion;
    // Coalesce rapid edits while an earlier GPU transfer is in flight.
    if (this.#selectionRead) await this.#selectionRead;
    if (version !== this.#selectionVersion || frame !== this.#binnedKey || this.#disposed)
      return undefined;
    const work = this.#readCounts(x, y, width, height, frame).catch(() => undefined);
    this.#selectionRead = work;
    const pixels = await work;
    if (this.#selectionRead === work) this.#selectionRead = undefined;
    if (
      !pixels ||
      version !== this.#selectionVersion ||
      frame !== this.#binnedKey ||
      this.#disposed
    )
      return undefined;
    const selected: SelectionBin[] = [];
    for (let row = y; row < y + height; row++) {
      let covered = x;
      for (const [start, end] of region.spans(row)) {
        for (let column = Math.max(start, covered); column < end; column++) {
          const value = pixels.countAt(column - x, row - y);
          if (value <= 0) continue;
          const count = Math.min(value, pixels.limit);
          selected.push(
            value >= pixels.limit
              ? { curveNumber, row, column, count, countLimited: true }
              : { curveNumber, row, column, count },
          );
        }
        covered = Math.max(covered, end);
      }
    }
    return selected;
  }

  async #readCounts(
    x: number,
    y: number,
    width: number,
    height: number,
    frame: string,
  ): Promise<{ countAt(column: number, row: number): number; limit: number } | undefined> {
    const renderer = this.#renderer;
    const bins = this.#bins;
    if (
      !renderer ||
      !bins ||
      frame !== this.#binnedKey ||
      x + width > bins.width ||
      y + height > bins.height
    )
      return undefined;
    const type = bins.texture.type;
    const half = type === HalfFloatType;
    const ArrayType = type === FloatType ? Float32Array : half ? Uint16Array : Uint8Array;
    const bytes = ArrayType.BYTES_PER_ELEMENT;
    const gl = renderer.getContext();
    const alignment = height > 1 ? (gl.getParameter(gl.PACK_ALIGNMENT) as number) : bytes;
    const stride = (Math.ceil((width * bytes) / alignment) * alignment) / bytes;
    const buffer = new ArrayType(stride * height);
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const level = renderer.getActiveMipmapLevel();
    try {
      const result = await renderer.readRenderTargetPixelsAsync(bins, x, y, width, height, buffer);
      if (!result) return undefined;
      return {
        countAt: (column, row) => {
          const raw = result[row * stride + column]!;
          return half ? Math.round(DataUtils.fromHalfFloat(raw)) : raw;
        },
        limit: type === FloatType ? 16_777_216 : half ? 2048 : 255,
      };
    } catch {
      // An implementation can reject RED readback. Restore the renderer's framebuffer.
      if (frame === this.#binnedKey && !this.#disposed && renderer.getRenderTarget() === target)
        renderer.setRenderTarget(target, face, level);
      return undefined;
    }
  }

  #writePositions(): void {
    const { xy, count } = this.#data.positions;
    this.#binGeometry.dispose();
    this.#binGeometry.deleteAttribute('position');
    this.#binPoints.geometry = this.#binGeometry;
    this.#pages?.dispose();
    this.#pages = count > DENSITY_PAGE_THRESHOLD ? new DensityPages(xy) : undefined;
    if (!this.#pages) this.#binGeometry.setAttribute('position', new BufferAttribute(xy, 2));
    this.#binGeometry.setDrawRange(0, count);
    // xy pairs have no z, so three would compute NaN bounds; the points are never culled anyway.
    this.#binGeometry.boundingSphere = new Sphere(new Vector3(), Infinity);
    this.#binGeometry.boundingBox = new Box3(
      new Vector3(-Infinity, -Infinity, -Infinity),
      new Vector3(Infinity, Infinity, Infinity),
    );
    if (this.#transform) {
      applyTransformUniforms(this.#binUniforms, this.#transform, this.#data.positions.origin);
    }
    this.#dataVersion++;
  }

  #writeLut(): void {
    const { colorscale, interpolation } = this.#data;
    const next =
      colorscale.length > 0
        ? acquireColorscaleTexture(this.#context.resources, colorscale, interpolation)
        : undefined;
    this.#lut?.release();
    this.#lut = next;
    this.#colorUniforms.uLut.value = next?.texture ?? null;
  }

  /** Bin and reduce for this draw's viewport and camera, unless they are what was binned last. */
  #beforeRender(renderer: WebGLRenderer, camera: Camera): void {
    this.#renderer = renderer;
    const u = this.#colorUniforms;
    syncViewportUniforms(u, renderer);
    const vp = u.uViewport.value;
    const max = this.#context.capabilities?.maxTextureSize ?? 4096;
    const viewWidth = Math.max(1, Math.min(max, Math.round(vp.z)));
    const viewHeight = Math.max(1, Math.min(max, Math.round(vp.w)));
    // Hexbin: one texel per hexagon instead of per pixel.
    // KDE: a Gaussian over per-pixel bins (hexagons and smoothing don't combine).
    const sigma = this.#data.kde > 0 ? Math.max(0.5, this.#data.kde * u.uPixelRatio.value) : 0;
    const hex =
      sigma === 0 && this.#data.hex > 0 ? Math.max(1, this.#data.hex * u.uPixelRatio.value) : 0;
    const [width, height] = hex > 0 ? hexGrid(viewWidth, viewHeight, hex) : [viewWidth, viewHeight];
    this.#encoding ??= densityEncoding((name) => renderer.extensions.has(name));
    const encoding = this.#encoding;
    if (!this.#bins || this.#bins.width !== width || this.#bins.height !== height) {
      this.#bins?.dispose();
      this.#bins = countTarget(width, height, encoding.type);
      this.#binnedKey = '';
    }
    this.#max ??= countTarget(1, 1, encoding.type);
    if (sigma > 0) {
      if (!this.#blurX || this.#blurX.width !== width || this.#blurX.height !== height) {
        this.#blurX?.dispose();
        this.#blurY?.dispose();
        this.#blurX = countTarget(width, height, encoding.type);
        this.#blurY = countTarget(width, height, encoding.type);
        this.#binnedKey = '';
      }
    } else if (this.#blurX) {
      this.#blurX.dispose();
      this.#blurY?.dispose();
      this.#blurX = this.#blurY = undefined;
    }
    const counts = sigma > 0 ? this.#blurY! : this.#bins;
    u.uSize.value = [width, height];
    u.uHex.value = hex;
    u.uLinear.value = sigma > 0 ? 1 : 0;
    this.#binUniforms.uHex.value = hex;
    this.#binUniforms.uView.value.set(viewWidth, viewHeight);
    this.#binUniforms.uCells.value.set(width, height);
    u.uUnit.value = encoding.unit;
    u.uDensity.value = counts.texture;
    u.uMax.value = this.#max.texture;

    camera.updateMatrixWorld();
    const s = this.#binUniforms.uScale.value;
    const o = this.#binUniforms.uOffset.value;
    const key = [
      this.#dataVersion,
      hex,
      sigma,
      viewWidth,
      viewHeight,
      width,
      height,
      s.x,
      s.y,
      o.x,
      o.y,
      ...camera.projectionMatrix.elements,
      ...camera.matrixWorldInverse.elements,
    ].join();
    // A restored context has new, empty targets: three.js then has no properties for the old ones.
    if (key === this.#binnedKey && renderer.properties.has(this.#bins)) return;
    this.#binnedKey = key;

    // Restoring the target restores its viewport and scissor too: the canvas's from the
    // renderer's own `setViewport` / `setScissor` state, a render target's from the target.
    const target = renderer.getRenderTarget();
    const face = renderer.getActiveCubeFace();
    const level = renderer.getActiveMipmapLevel();
    renderer.getClearColor(savedClear);
    const clearAlpha = renderer.getClearAlpha();
    const autoClear = renderer.autoClear;
    // Keep the frame statistics about the visible frame (as GPU picking does), but not the frame
    // number: three.js uploads a geometry once per number, so a number used twice skips an upload.
    const info = renderer.info.render;
    const { calls, triangles, points, lines } = info;
    renderer.autoClear = false;
    renderer.setClearColor(0x000000, 0);
    try {
      this.#binUniforms.uUnit.value = encoding.unit;
      renderer.setRenderTarget(this.#bins);
      renderer.clear(true, false, false);
      if (this.#pages) {
        // Include the clipped edge of a hexagon and a pixel of allowance for roundoff.
        const edge = 2 * hex + 1;
        this.#pages.draw(
          camera,
          s,
          o,
          1 + (2 * edge) / viewWidth,
          1 + (2 * edge) / viewHeight,
          (geometry) => {
            this.#binPoints.geometry = geometry;
            renderer.render(this.#binScene, camera);
          },
        );
      } else if (this.#data.positions.count > 0) renderer.render(this.#binScene, camera);

      if (sigma > 0) {
        const b = this.#blurUniforms;
        b.uSize.value = [width, height];
        b.uSigma.value = sigma;
        b.uRadius.value = kdeRadius(sigma);
        b.uSource.value = this.#bins.texture;
        b.uDir.value = [1, 0];
        renderer.setRenderTarget(this.#blurX!);
        renderer.render(this.#blurScene, IDLE_CAMERA);
        b.uSource.value = this.#blurX!.texture;
        b.uDir.value = [0, 1];
        renderer.setRenderTarget(this.#blurY!);
        renderer.render(this.#blurScene, IDLE_CAMERA);
      }

      this.#maxUniforms.uDensity.value = counts.texture;
      this.#maxUniforms.uSize.value = [width, height];
      this.#maxGeometry.setDrawRange(0, width * height);
      renderer.setRenderTarget(this.#max);
      renderer.clear(true, false, false);
      renderer.render(this.#maxScene, IDLE_CAMERA);
    } finally {
      renderer.setRenderTarget(target, face, level);
      renderer.setClearColor(savedClear, clearAlpha);
      renderer.autoClear = autoClear;
      info.calls = calls;
      info.triangles = triangles;
      info.points = points;
      info.lines = lines;
    }
  }
}

// ---- The scatter view's side ---------------------------------------------------------------

const FALLBACK_COLOR: RGBA = [0.12, 0.47, 0.71, 1];

/**
 * Colours of the density: the marker `colorscale` when set (`reversescale` honoured), else a ramp
 * of the marker colour from a quarter opacity (one point) to opaque (the densest pixel), which
 * reads on light and dark backgrounds alike.
 */
export function densityStyle(
  trace: FullTrace,
): Pick<DensityData, 'colorscale' | 'interpolation' | 'opacity' | 'hex' | 'kde'> {
  const marker = markerOf(trace) as {
    aggregate?: unknown;
    aggregatesize?: unknown;
    color?: unknown;
    colorscale?: unknown;
    reversescale?: unknown;
    opacity?: unknown;
  };
  const opacity = traceOpacity(trace) * (typeof marker.opacity === 'number' ? marker.opacity : 1);
  let colorscale: Colorscale | undefined =
    marker.colorscale !== undefined ? resolveColorscale(marker.colorscale) : undefined;
  if (colorscale && marker.reversescale === true) {
    colorscale = colorscale.map(([p, c]) => [1 - p, c] as const).reverse();
  }
  if (!colorscale) {
    const line = (trace['line'] as { color?: unknown } | undefined)?.color;
    const css =
      typeof marker.color === 'string' ? marker.color : typeof line === 'string' ? line : undefined;
    const [r, g, b] = (css !== undefined ? toRGBA(css) : null) ?? FALLBACK_COLOR;
    colorscale = [
      [0, [r, g, b, 0.25]],
      [1, [r, g, b, 1]],
    ];
  }
  const size =
    typeof marker.aggregatesize === 'number' && marker.aggregatesize > 0
      ? marker.aggregatesize
      : 10;
  const hex = marker.aggregate === 'hexbin' ? size : 0;
  const kde = marker.aggregate === 'kde' ? size : 0;
  return { colorscale, interpolation: 'rgb', opacity, hex, kde };
}

/** Per-calc data, shared by every view of the calc: built on first use. */
interface CalcDensity {
  /** The arrays it was built from (stacking replaces a calc's arrays in place). */
  readonly x: Float64Array;
  readonly y: Float64Array;
  estimate?: DensityEstimate;
  positions?: DensityPositions;
}
const CALCS = new WeakMap<ScatterCalc, CalcDensity>();
const PIXEL_VIEWS = new WeakMap<
  ScatterCalc,
  {
    readonly size: Readonly<ViewportSize>;
    readonly primitive: DensityPrimitive;
  }
>();

let pagedSelectionProvided = false;

/**
 * Lets selection events page through density bins. Called when density first draws (the only
 * time the provider has views to answer from), not at import: the package has no side effects.
 */
function providePagedSelection(): void {
  if (pagedSelectionProvided) return;
  pagedSelectionProvided = true;
  providePagedSelectionEvents(
    pagedSelectionEvents(
      (data, ctx, index, query, selections) => {
        const calc = data as ScatterCalc;
        const view = PIXEL_VIEWS.get(calc);
        if (!view || calc.length <= DENSITY_PAGE_THRESHOLD) return undefined;
        const regions = densitySelectionQueries(ctx, query, selections);
        return view.primitive.selectBins(regions, ctx.transform, view.size.pixelRatio, index);
      },
      (data, index, px, py) => {
        const calc = data as ScatterCalc;
        const view = PIXEL_VIEWS.get(calc);
        if (!view || calc.length <= DENSITY_PAGE_THRESHOLD) return undefined;
        const { width, height, pixelRatio } = view.size;
        if (px < 0 || py < 0 || px >= width || py >= height) return undefined;
        return view.primitive.selectBin(
          Math.floor(px * pixelRatio),
          pixelRow(py, pixelRatio),
          index,
        );
      },
    ),
  );
}

/**
 * The device-pixel row, counted from the bottom, under a pointer `py` CSS px above the plot's
 * bottom edge. A pixel owns its top edge, not its bottom one, because pointers count down from the
 * top: a mouse reports whole pixels, so at a pixel ratio of 1 it is always exactly on that edge.
 */
export function pixelRow(py: number, pixelRatio: number): number {
  return Math.max(0, Math.ceil(py * pixelRatio) - 1);
}

/** Hit the visible device-pixel bin. Undefined delegates to ordinary point hover. */
export function densityHover(
  calc: ScatterCalc,
  query: HoverQuery,
  ctx: HoverContext,
  /** The index the point hover uses too (it holds state, so this code doesn't import it). */
  indexOf: typeof spatialForHover,
): HoverPoint | null | undefined {
  const view = PIXEL_VIEWS.get(calc);
  if (!view || query.mode !== 'closest') return undefined;
  const { width, height, pixelRatio } = view.size;
  if (query.px < 0 || query.py < 0 || query.px >= width || query.py >= height) return null;
  const { scaleX, scaleY, offsetX, offsetY } = ctx.transform;
  const bx = Math.floor(query.px * pixelRatio);
  const by = pixelRow(query.py, pixelRatio);
  const x0 = (bx / pixelRatio - offsetX) / scaleX;
  const x1 = ((bx + 1) / pixelRatio - offsetX) / scaleX;
  const y0 = (by / pixelRatio - offsetY) / scaleY;
  const y1 = ((by + 1) / pixelRatio - offsetY) / scaleY;
  const centerX = (x0 + x1) / 2;
  const centerY = (y0 + y1) / 2;
  const bin = {
    px: (bx + 0.5) / pixelRatio,
    py: (by + 0.5) / pixelRatio,
    distance: 0,
    x: ctx.xaxis?.scale.l2d(centerX) ?? centerX,
    y: ctx.yaxis?.scale.l2d(centerY) ?? centerY,
    kind: 'density-bin',
  };
  if (calc.length > DENSITY_PAGE_THRESHOLD) {
    const refresh = ctx.refreshHover;
    const pixel =
      refresh && query.cx !== undefined ? view.primitive.sample(bx, by, refresh) : undefined;
    if (!pixel?.count) return null;
    const { count, limited } = pixel;
    return {
      ...bin,
      pointIndex: by * Math.ceil(width * pixelRatio) + bx,
      cell: [by, bx],
      selects: [],
      hoverText: limited ? `≥${count} points` : count === 1 ? '1 point' : `${count} points`,
      fields: { count, countLimited: limited },
    };
  }
  const spatial = indexOf(calc);
  if (!spatial) return null;
  // Keep click-selection below the argument limit even if a bin has many coincident points.
  const limit = 32_768;
  const points: number[] = [];
  let count = 0;
  let first = Infinity;
  spatial.index.visitRect(x0, y0, x1, y1, (i) => {
    const x = (calc.x[i]! * scaleX + offsetX) * pixelRatio;
    const y = (calc.y[i]! * scaleY + offsetY) * pixelRatio;
    if (Math.floor(x) !== bx || Math.floor(y) !== by) return;
    count++;
    first = Math.min(first, i);
    if (count <= limit) points.push(i);
  });
  if (!count) return null;
  const pointIndices = count <= limit ? points.sort((a, b) => a - b) : undefined;
  return {
    ...bin,
    pointIndex: first,
    ...(pointIndices ? { pointIndices } : {}),
    selects: pointIndices ?? [],
    hoverText: count === 1 ? '1 point' : `${count} points`,
    fields: { count },
  };
}

/** Count selected source rows by their visible density pixel. */
export function densitySelectionBins(
  calc: ScatterCalc,
  selection: Iterable<number>,
  ctx: HoverContext,
  curveNumber: number,
): SelectionEventData['bins'] {
  const view = PIXEL_VIEWS.get(calc);
  if (!view || calc.length > DENSITY_PAGE_THRESHOLD) return undefined;
  const { width, height, pixelRatio } = view.size;
  const columns = Math.round(width * pixelRatio);
  const rows = Math.round(height * pixelRatio);
  const { scaleX, scaleY, offsetX, offsetY } = ctx.transform;
  const bins = new Map<
    number,
    { curveNumber: number; row: number; column: number; count: number }
  >();
  for (const i of selection) {
    const column = Math.floor((calc.x[i]! * scaleX + offsetX) * pixelRatio);
    const row = Math.floor((calc.y[i]! * scaleY + offsetY) * pixelRatio);
    if (!(column >= 0 && row >= 0 && column < columns && row < rows)) continue;
    const key = row * columns + column;
    const bin = bins.get(key);
    if (bin) bin.count++;
    else bins.set(key, { curveNumber, row, column, count: 1 });
  }
  return [...bins.values()];
}

function calcDensity(calc: ScatterCalc): CalcDensity {
  let entry = CALCS.get(calc);
  if (!entry || entry.x !== calc.x || entry.y !== calc.y) {
    CALCS.set(calc, (entry = { x: calc.x, y: calc.y }));
  }
  return entry;
}

/** Points in view per CSS px of plot area, for `'auto'`. */
function pointsPerPixel(ctx: TracePlotContext<ScatterCalc>): {
  inView: number;
  pixels: number;
} {
  const { xaxis, yaxis, calc, transform: t } = ctx;
  if (!xaxis || !yaxis) return { inView: 0, pixels: 0 };
  const entry = calcDensity(calc);
  const estimate = (entry.estimate ??= densityEstimate(calc.x, calc.y));
  const [xa, xb] = xaxis.scale.range;
  const [ya, yb] = yaxis.scale.range;
  return {
    inView: pointsIn(estimate, xa, xb, ya, yb),
    pixels: Math.abs((xb - xa) * t.scaleX * (yb - ya) * t.scaleY),
  };
}

/**
 * The density side of one scatter view once the code has loaded (`density-loader.ts` wraps it):
 * {@link sync} says whether the markers are drawn as density for a context and keeps the density
 * primitive in step; {@link setTransform} re-decides `'auto'` after a zoom and says whether the
 * choice changed.
 */
export class DensityController {
  #primitive: DensityPrimitive | undefined;
  #dense = false;

  /** Whether the trace has a density primitive (it may be hidden at this zoom). */
  get active(): boolean {
    return this.#primitive !== undefined;
  }

  /** Whether the markers are drawn as density now. */
  get dense(): boolean {
    return this.#dense;
  }

  /** The density primitive, once created. */
  get primitive(): DensityPrimitive | undefined {
    return this.#primitive;
  }

  /** Bring the density in step with `ctx`. Returns whether the markers are drawn as density. */
  sync(ctx: TracePlotContext<ScatterCalc>, mode: AggregateMode): boolean {
    this.#dense = this.#decide(ctx, mode);
    if (this.#dense) this.#draw(ctx);
    else if (this.#primitive) this.#primitive.object.visible = false;
    this.#recordPixelView(ctx, mode);
    return this.#dense;
  }

  /** Re-decide `'auto'` for a new view. Returns whether density turned on or off. */
  setTransform(ctx: TracePlotContext<ScatterCalc>, mode: AggregateMode): boolean {
    const was = this.#dense;
    this.#dense = this.#decide(ctx, mode);
    if (this.#dense && !was) this.#draw(ctx);
    if (this.#primitive) {
      this.#primitive.object.visible = this.#dense;
      this.#primitive.setTransform(ctx.transform);
    }
    this.#recordPixelView(ctx, mode);
    return this.#dense !== was;
  }

  /** Style-only update (colours, opacity). */
  restyle(ctx: TracePlotContext<ScatterCalc>): void {
    this.#primitive?.update(densityStyle(ctx.trace));
  }

  /** Remove the density primitive. */
  drop(ctx: TracePlotContext<ScatterCalc>): void {
    if (this.#primitive) ctx.remove(this.#primitive);
    this.#primitive = undefined;
    this.#dense = false;
  }

  #recordPixelView(ctx: TracePlotContext<ScatterCalc>, mode: AggregateMode): void {
    if (this.#dense && !ctx.viewport.projector && (mode === 'density' || mode === 'auto'))
      this.#primitive?.recordHoverView(ctx.calc, ctx.viewport.size);
    else this.#primitive?.recordHoverView(undefined);
  }

  #decide(ctx: TracePlotContext<ScatterCalc>, mode: AggregateMode): boolean {
    if (mode !== 'auto') return wantsDensity(mode, 0, 0, 0, this.#dense);
    // The ordinary marker path would upload the entire trace, including off-screen points.
    // Stay in the bounded-memory density view above the paging threshold.
    if (ctx.calc.length > DENSITY_PAGE_THRESHOLD) return true;
    const threshold = (markerOf(ctx.trace) as { aggregatethreshold?: unknown }).aggregatethreshold;
    const { inView, pixels } = pointsPerPixel(ctx);
    return wantsDensity(
      mode,
      typeof threshold === 'number' ? threshold : 1,
      inView,
      pixels,
      this.#dense,
    );
  }

  #draw(ctx: TracePlotContext<ScatterCalc>): void {
    const entry = calcDensity(ctx.calc);
    const positions = (entry.positions ??= densityPositions(ctx.calc.x, ctx.calc.y));
    const data = { positions, ...densityStyle(ctx.trace) };
    if (!this.#primitive) {
      this.#primitive = new DensityPrimitive(ctx.primitives, data);
      ctx.add(this.#primitive);
    } else {
      this.#primitive.update(data);
    }
    this.#primitive.object.visible = true;
    this.#primitive.setTransform(ctx.transform);
  }
}
