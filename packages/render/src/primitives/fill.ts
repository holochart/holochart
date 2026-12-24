/**
 * Fill & polygon primitive (plan E2.6): triangulated polygons with holes, exact even-odd / nonzero
 * handling for self-intersecting "toself" fills, and many polygons batched into one draw call.
 *
 * Used by area / stacked-area fills, shapes, choropleths, treemap-like tilings, contour bands, and
 * sankey links. See `fill-triangulate.ts` for the input layout and `fill-arrangement.ts` for the
 * exact fill-rule algorithm and its limits.
 */
import type { VectorEmitter } from '../vector.ts';
import {
  BufferAttribute,
  BufferGeometry,
  DoubleSide,
  Mesh,
  type ShaderMaterial,
  type Texture,
} from 'three';
import { acquireColorscaleTexture, COLORSCALE_LUT_SIZE } from '../colorscale/lut.ts';
import type { Colorscale, ColorscaleTextureHandle } from '../colorscale/lut.ts';
import type {
  ColorInput,
  DataTransform,
  Primitive,
  PrimitiveContext,
  ViewportSize,
} from '../types.ts';
import { IDENTITY_TRANSFORM } from '../types.ts';
import {
  applyTransformUniforms,
  applyViewportUniforms,
  computeOrigin,
  createPrimitiveMaterial,
  originInView,
  createTransformUniforms,
  createViewportUniforms,
  syncViewportUniforms,
  type TransformUniforms,
  type Vec3,
  type ViewportUniforms,
} from './common.ts';
import { FILL_FRAGMENT_GLSL, FILL_VERTEX_GLSL } from './fill.glsl.ts';
import { patternsReady, setShaders, withPatterns, type PatternFill } from './pattern.ts';
import {
  encodeFillPositions,
  triangulateFills,
  writeFillColors,
  writeFillGradient,
  type FillGeometryInput,
  type FillGradientDirection,
  type FillTriangulation,
} from './fill-triangulate.ts';

export * from './fill-triangulate.ts';

/**
 * How the polygons are painted.
 *
 * - `'solid'`: per-polygon {@link FillData.color}.
 * - `'gradient'` (Plotly `fillgradient`): a colorscale along x (`horizontal`), y (`vertical`), or
 *   outwards from the center of the bounding box of all vertices (`radial`); see
 *   `writeFillGradient` for the exact mapping. Colors (and their alpha) come from the colorscale;
 *   {@link FillData.opacity} still multiplies them. The colorscale is a shared LUT texture, so a
 *   colorscale change uploads one 256×1 texture and nothing else.
 *
 * - `'pattern'` (plan E8.10, Plotly `fillpattern`): per-polygon hatch patterns (see `pattern.ts`;
 *   the polygons are its items), tiles anchored at the viewport's top-left corner; polygons without
 *   a shape keep their {@link FillData.color}. The pattern code loads on first use
 *   ({@link FillPrimitive.ready}).
 */
export type FillPaint =
  | { kind: 'solid' }
  | {
      kind: 'gradient';
      direction: FillGradientDirection;
      colorscale: Colorscale;
      /** Linear gradients: data coordinate of colorscale position 0 / 1 (default: the extent). */
      start?: number | undefined;
      stop?: number | undefined;
    }
  | { kind: 'pattern'; pattern: PatternFill };

/** Data for {@link FillPrimitive}. */
export interface FillData extends FillGeometryInput {
  /** Per-polygon color (sRGB 0–1 RGBA, straight alpha): one tuple or 4 floats per polygon. */
  color: ColorInput;
  /** Multiplies every polygon's alpha (uniform: changing it uploads nothing). Default 1. */
  opacity?: number;
  /** Paint style; defaults to `{ kind: 'solid' }`. See {@link FillPaint}. */
  paint?: FillPaint;
}

const GEOMETRY_KEYS = ['x', 'y', 'z', 'rings', 'polygons', 'fillRule'] as const;

interface FillUniforms extends TransformUniforms, ViewportUniforms {
  uOpacity: { value: number };
  /** 0 solid, 1 linear gradient, 2 radial gradient. */
  uGradient: { value: number };
  uLut: { value: Texture | null };
  uLutSize: { value: number };
}

/**
 * Batched polygon fills: one merged indexed geometry, one draw call for any number of polygons.
 *
 * Updates: geometry keys (`x`, `y`, `z`, `rings`, `polygons`, `fillRule`) re-triangulate; `color`
 * alone rewrites only the color attribute, `paint` only the gradient coordinates and LUT;
 * `opacity` and {@link setTransform} touch uniforms only.
 */
export class FillPrimitive implements Primitive<FillData> {
  readonly object: Mesh<BufferGeometry, ShaderMaterial>;
  private readonly context: PrimitiveContext;
  private readonly uniforms: FillUniforms;
  private readonly material: ShaderMaterial;
  private data: FillData;
  private tri: FillTriangulation;
  private origin: Vec3 = [0, 0, 0];
  private transform: DataTransform = IDENTITY_TRANSFORM;
  private geometry: BufferGeometry;
  private positionAttr: BufferAttribute;
  private colorAttr: BufferAttribute;
  private gradAttr: BufferAttribute;
  private indexAttr: BufferAttribute;
  private lut: ColorscaleTextureHandle | undefined;
  private disposed = false;

  /**
   * @param mesh - Draw into this mesh (its geometry and material are replaced) instead of a new
   *   one: `LazyFillPrimitive` (`fill-loader.ts`) hands over the placeholder it gave its caller
   *   before the fill code loaded, so the object callers hold (and its `renderOrder`) stays.
   */
  constructor(context: PrimitiveContext, data: FillData, mesh?: Mesh) {
    this.context = context;
    this.data = { ...data };
    this.uniforms = {
      ...createTransformUniforms(),
      ...createViewportUniforms(),
      uOpacity: { value: data.opacity ?? 1 },
      uGradient: { value: 0 },
      uLut: { value: null },
      uLutSize: { value: COLORSCALE_LUT_SIZE },
    };
    this.material = createPrimitiveMaterial({
      vertexShader: FILL_VERTEX_GLSL,
      fragmentShader: FILL_FRAGMENT_GLSL,
      uniforms: this.uniforms,
    });
    // Fills have no meaningful facing: axis flips (negative scale) and 3D views see both sides.
    this.material.side = DoubleSide;

    this.origin = computeOrigin(data.x, data.y, data.z);
    this.tri = triangulateFills(this.data, this.origin);
    const { geometry, position, color, grad, index } = allocateGeometry(
      this.tri.vertexCount,
      this.tri.indices.length,
    );
    this.geometry = geometry;
    this.positionAttr = position;
    this.colorAttr = color;
    this.gradAttr = grad;
    this.indexAttr = index;
    if (mesh) {
      mesh.geometry = geometry;
      mesh.material = this.material;
      this.object = mesh as Mesh<BufferGeometry, ShaderMaterial>;
    } else {
      this.object = new Mesh(geometry, this.material);
    }
    // Buffers are RTC-encoded and transformed in the shader, so three's bounds are meaningless.
    this.object.frustumCulled = false;
    // Pattern tiles are sized in screen px (see syncViewportUniforms).
    this.object.onBeforeRender = (renderer) => {
      syncViewportUniforms(this.uniforms, renderer);
    };
    this.writeGeometry();
    this.writeColors();
    this.writePaint();
    applyTransformUniforms(this.uniforms, this.transform, this.origin);
  }

  /** Number of polygons (items addressed by per-polygon colors). */
  get polygonCount(): number {
    return this.tri.polygonCount;
  }

  /** Resolves once the pattern paint (if any) is drawn: its code loads on first use. */
  get ready(): Promise<void> {
    return this.data.paint?.kind === 'pattern' ? patternsReady() : RESOLVED;
  }

  /** Current triangulation (read-only; for picking and tests). */
  get triangulation(): Readonly<FillTriangulation> {
    return this.tri;
  }

  /** The current data (read-only; extruded fills take their colors from it). */
  get current(): Readonly<FillData> {
    return this.data;
  }

  update(patch: Partial<FillData>): void {
    if (this.disposed) return;
    const geometryChanged = GEOMETRY_KEYS.some((key) => key in patch);
    this.data = { ...this.data, ...patch };
    if (patch.opacity !== undefined) this.uniforms.uOpacity.value = patch.opacity;
    if ('opacity' in patch && patch.opacity === undefined) this.uniforms.uOpacity.value = 1;
    if (geometryChanged) {
      this.origin = originInView(
        computeOrigin(this.data.x, this.data.y, this.data.z),
        this.transform,
      );
      this.tri = triangulateFills(this.data, this.origin);
      this.writeGeometry();
      this.writeColors();
      this.writePaint();
      applyTransformUniforms(this.uniforms, this.transform, this.origin);
    } else {
      if ('color' in patch) this.writeColors();
      if ('paint' in patch) this.writePaint();
    }
    this.context.invalidate();
  }

  /** @experimental */
  emitVector(emitter: VectorEmitter): boolean {
    return emitter.fill(this.data, this.transform, this.tri);
  }

  setTransform(transform: DataTransform): void {
    this.transform = { ...transform };
    const origin = originInView(this.origin, transform);
    if (origin !== this.origin) {
      this.origin = origin;
      this.encodePositions();
    }
    applyTransformUniforms(this.uniforms, this.transform, this.origin);
    this.context.invalidate();
  }

  /** Screen-space sizing of pattern tiles. */
  setViewport(size: ViewportSize): void {
    applyViewportUniforms(this.uniforms, size);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.object.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
    this.lut?.release();
    this.lut = undefined;
  }

  /** Upload positions + indices, growing (replacing) the geometry only when capacity is exceeded. */
  private writeGeometry(): void {
    const { vertexCount, indices } = this.tri;
    if (
      vertexCount * 3 > this.positionAttr.array.length ||
      indices.length > this.indexAttr.array.length
    ) {
      const grown = allocateGeometry(Math.ceil(vertexCount * 1.5), Math.ceil(indices.length * 1.5));
      // Replacing the geometry (rather than its attributes) lets three free the old GPU buffers.
      this.geometry.dispose();
      this.geometry = grown.geometry;
      this.positionAttr = grown.position;
      this.colorAttr = grown.color;
      this.gradAttr = grown.grad;
      this.indexAttr = grown.index;
      this.object.geometry = grown.geometry;
    }
    this.encodePositions();
    (this.indexAttr.array as Uint32Array).set(indices);
    markRange(this.indexAttr, indices.length);
    this.geometry.setDrawRange(0, indices.length);
  }

  /** Positions against the current origin. */
  private encodePositions(): void {
    encodeFillPositions(this.tri.positions, this.origin, this.positionAttr.array as Float32Array);
    markRange(this.positionAttr, this.tri.vertexCount * 3);
  }

  private writeColors(): void {
    writeFillColors(this.data.color, this.tri.vertexStarts, this.colorAttr.array as Float32Array);
    markRange(this.colorAttr, this.tri.vertexCount * 4);
  }

  /**
   * Gradient coordinates and the colorscale LUT (acquired before the old one is released), or the
   * pattern attributes and shaders (once the pattern code is in).
   */
  private writePaint(): void {
    const paint = this.data.paint;
    if (paint?.kind === 'pattern') {
      withPatterns((m) => {
        const p = this.data.paint;
        if (this.disposed || p?.kind !== 'pattern') return;
        const { vertexStarts, vertexCount, polygonCount } = this.tri;
        const r = m.resolvePattern(p.pattern, polygonCount);
        const inputs = [r.style, r.fg, r.bg];
        m.PATTERN_ATTRIBUTES.forEach((name, k) => {
          let a = this.geometry.getAttribute(name) as BufferAttribute | undefined;
          const capacity = this.positionAttr.count;
          if (!a || a.count < capacity) {
            a = new BufferAttribute(new Float32Array(capacity * 4), 4);
            this.geometry.setAttribute(name, a);
          }
          writeFillColors(inputs[k]!, vertexStarts, a.array as Float32Array);
          markRange(a, vertexCount * 4);
        });
        setShaders(
          this.material,
          m.patternShader(FILL_VERTEX_GLSL, false),
          m.patternShader(FILL_FRAGMENT_GLSL, true),
        );
        this.context.invalidate();
      });
    } else setShaders(this.material, FILL_VERTEX_GLSL, FILL_FRAGMENT_GLSL);
    if (paint?.kind !== 'gradient' || paint.colorscale.length === 0) {
      this.uniforms.uGradient.value = 0;
      this.uniforms.uLut.value = null;
      this.lut?.release();
      this.lut = undefined;
      return;
    }
    const next = acquireColorscaleTexture(this.context.resources, paint.colorscale);
    this.lut?.release();
    this.lut = next;
    this.uniforms.uLut.value = next.texture;
    this.uniforms.uGradient.value = paint.direction === 'radial' ? 2 : 1;
    writeFillGradient(
      this.tri.positions,
      this.tri.vertexCount,
      paint,
      this.gradAttr.array as Float32Array,
    );
    markRange(this.gradAttr, this.tri.vertexCount * 2);
  }
}

const RESOLVED: Promise<void> = Promise.resolve();

/** Create a {@link FillPrimitive} (optionally drawing into `mesh`, see its constructor). */
export function createFillPrimitive(
  context: PrimitiveContext,
  data: FillData,
  mesh?: Mesh,
): FillPrimitive {
  return new FillPrimitive(context, data, mesh);
}

function allocateGeometry(
  vertexCapacity: number,
  indexCapacity: number,
): {
  geometry: BufferGeometry;
  position: BufferAttribute;
  color: BufferAttribute;
  grad: BufferAttribute;
  index: BufferAttribute;
} {
  // Never allocate empty GL buffers; a small floor also absorbs tiny streaming updates.
  const vcap = Math.max(4, vertexCapacity);
  const icap = Math.max(6, indexCapacity);
  const geometry = new BufferGeometry();
  geometry.userData['holochartReleaseOnContextLoss'] = true;
  const position = new BufferAttribute(new Float32Array(vcap * 3), 3);
  const color = new BufferAttribute(new Float32Array(vcap * 4), 4);
  const grad = new BufferAttribute(new Float32Array(vcap * 2), 2);
  const index = new BufferAttribute(new Uint32Array(icap), 1);
  geometry.setAttribute('position', position);
  geometry.setAttribute('aColor', color);
  geometry.setAttribute('aGrad', grad);
  geometry.setIndex(index);
  geometry.setDrawRange(0, 0);
  return { geometry, position, color, grad, index };
}

/** Upload only the used prefix of an attribute (plan §E16.3). */
function markRange(attribute: BufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  if (count > 0) attribute.addUpdateRange(0, count);
  attribute.needsUpdate = true;
}
