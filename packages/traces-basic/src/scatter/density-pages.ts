/** Bounded GPU residency for the position buffers of large density traces. */
import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Sphere,
  StreamDrawUsage,
  Vector4,
  type Camera,
  type Vector3,
} from 'three';

const PAGE_POINTS = 1024 * 1024;
const PAGE_SLOTS = 8; // At most 64 MiB of resident position buffers per large trace.

interface Page {
  readonly xy: Float32Array;
  readonly bounds: readonly [number, number, number, number];
}

function pagesOf(xy: Float32Array, pagePoints: number): Page[] {
  const pages: Page[] = [];
  for (let start = 0; start < xy.length; start += 2 * pagePoints) {
    const part = xy.subarray(start, start + 2 * pagePoints);
    let x0 = Infinity;
    let y0 = Infinity;
    let x1 = -Infinity;
    let y1 = -Infinity;
    for (let i = 0; i < part.length; i += 2) {
      const x = part[i]!;
      const y = part[i + 1]!;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
    pages.push({ xy: part, bounds: [x0, y0, x1, y1] });
  }
  return pages;
}

interface Slot {
  readonly geometry: BufferGeometry;
  readonly attribute: BufferAttribute;
  page?: Page;
}

/**
 * Contiguous source blocks share the packed CPU coordinates. Draw visible blocks into the same
 * accumulation texture, reusing a fixed set of VBOs. Panning a sorted or spatially clustered table
 * skips disjoint blocks. At an overview, even if all blocks are visible, old VBOs are overwritten
 * before the draw advances, so residency does not grow with total point count.
 */
export class DensityPages {
  readonly #pages: Page[];
  readonly #pagePoints: number;
  readonly #capacity: number;
  /** Least recently used first. */
  readonly #slots: Slot[] = [];
  readonly #clip = new Matrix4();
  readonly #point = new Vector4();

  constructor(xy: Float32Array, pagePoints = PAGE_POINTS, capacity = PAGE_SLOTS) {
    this.#pages = pagesOf(xy, pagePoints);
    this.#pagePoints = pagePoints;
    this.#capacity = capacity;
  }

  #visible(page: Page, scale: Vector3, offset: Vector3, clipX: number, clipY: number): boolean {
    const [x0, y0, x1, y1] = page.bounds;
    if (!page.bounds.every(Number.isFinite)) return true;
    // Expand before clipping to cover float32 roundoff, including cancellation near a zoom edge.
    const sx0 = x0 * scale.x;
    const sx1 = x1 * scale.x;
    const sy0 = y0 * scale.y;
    const sy1 = y1 * scale.y;
    const dx = 1e-6 * (Math.max(Math.abs(sx0), Math.abs(sx1)) + Math.abs(offset.x));
    const dy = 1e-6 * (Math.max(Math.abs(sy0), Math.abs(sy1)) + Math.abs(offset.y));
    const minX = Math.min(sx0, sx1) + offset.x - dx;
    const minY = Math.min(sy0, sy1) + offset.y - dy;
    const maxX = Math.max(sx0, sx1) + offset.x + dx;
    const maxY = Math.max(sy0, sy1) + offset.y + dy;
    let outside = 15;
    for (let i = 0; i < 4; i++) {
      const p = this.#point
        .set(i & 1 ? maxX : minX, i & 2 ? maxY : minY, offset.z, 1)
        .applyMatrix4(this.#clip);
      if (!(p.w > 0)) return true; // Keep a page crossing the camera plane.
      const x = p.w * clipX;
      const y = p.w * clipY;
      outside &= (p.x < -x ? 1 : p.x > x ? 2 : 0) | (p.y < -y ? 4 : p.y > y ? 8 : 0);
      if (!outside) return true;
    }
    return false;
  }

  #slot(page: Page): Slot {
    const i = this.#slots.findIndex((slot) => slot.page === page);
    if (i >= 0) {
      const slot = this.#slots.splice(i, 1)[0]!;
      this.#slots.push(slot);
      return slot;
    }
    let slot = this.#slots.length === this.#capacity ? this.#slots.shift() : undefined;
    if (!slot) {
      const attribute = new BufferAttribute(new Float32Array(this.#pagePoints * 2), 2).setUsage(
        StreamDrawUsage,
      );
      const geometry = new BufferGeometry();
      geometry.setAttribute('position', attribute);
      // Three's render-list sorting reads the bounding-sphere center even with frustum culling
      // disabled. The pairs have no Z, and the real bounds belong to the page, not the slot.
      geometry.boundingSphere = new Sphere();
      slot = { attribute, geometry };
    }
    (slot.attribute.array as Float32Array).set(page.xy);
    slot.attribute.clearUpdateRanges();
    slot.attribute.addUpdateRange(0, page.xy.length);
    slot.attribute.needsUpdate = true;
    slot.geometry.setDrawRange(0, page.xy.length / 2);
    slot.page = page;
    this.#slots.push(slot);
    return slot;
  }

  draw(
    camera: Camera,
    scale: Vector3,
    offset: Vector3,
    clipX: number,
    clipY: number,
    drawPage: (geometry: BufferGeometry) => void,
  ): void {
    this.#clip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const page of this.#pages) {
      if (this.#visible(page, scale, offset, clipX, clipY)) drawPage(this.#slot(page).geometry);
    }
  }

  dispose(): void {
    for (const slot of this.#slots) slot.geometry.dispose();
    this.#slots.length = 0;
  }
}
