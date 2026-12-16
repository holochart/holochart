import {
  BufferAttribute,
  BufferGeometry,
  Matrix4,
  Sphere,
  StreamDrawUsage,
  Vector4,
  type Camera,
} from 'three';
import { densityPointRadius } from './density-data.ts';
import type { DensitySites } from './density-layer.ts';

interface Page {
  readonly start: number;
  readonly end: number;
  readonly bounds: readonly [number, number, number, number];
}

interface Slot {
  readonly geometry: BufferGeometry;
  readonly positions: BufferAttribute;
  radii?: BufferAttribute;
  page?: Page;
}

/** Contiguous source blocks share four reusable GPU slots, with up to 64 MiB across positions,
 * weights and per-point radii. Only blocks near the current view are packed and uploaded. */
export class DensityPages {
  readonly #pageSize: number;
  readonly #slots: Slot[] = [];
  readonly #projection = new Matrix4();
  readonly #corner = new Vector4();
  #pages: Page[] = [];
  #sites?: DensitySites;
  #radii?: ArrayLike<unknown>;

  constructor(pageSize = 1024 * 1024) {
    this.#pageSize = pageSize;
  }

  update(sites: DensitySites, radius: number | ArrayLike<unknown>): void {
    const radii = typeof radius === 'number' ? undefined : radius;
    if (this.#sites === sites && this.#radii === radii) return;
    this.#radii = radii;
    if (this.#sites === sites && !radii) return;
    for (const slot of this.#slots) slot.page = undefined;
    if (this.#sites === sites) return;
    this.#sites = sites;
    this.#pages = [];
    const { x, y, weight } = sites;
    for (let start = 0; start < x.length; start += this.#pageSize) {
      const end = Math.min(x.length, start + this.#pageSize);
      let x0 = Infinity;
      let y0 = Infinity;
      let x1 = -Infinity;
      let y1 = -Infinity;
      for (let i = start; i < end; i++) {
        const u = x[i]!,
          v = y[i]!;
        if (!Number.isFinite(u + v) || !((weight?.[i] ?? 1) > 0)) continue;
        x0 = Math.min(x0, u);
        y0 = Math.min(y0, v);
        x1 = Math.max(x1, u);
        y1 = Math.max(y1, v);
      }
      if (x0 !== Infinity) this.#pages.push({ start, end, bounds: [x0, y0, x1, y1] });
    }
  }

  draw(
    camera: Camera,
    clipX: number,
    clipY: number,
    emit: (geometry: BufferGeometry, x: number, y: number) => void,
  ): void {
    this.#projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    for (const page of this.#pages) {
      if (this.#visible(page, clipX, clipY)) {
        const [x, y] = page.bounds;
        emit(this.#slot(page).geometry, x, y);
      }
    }
  }

  #visible(page: Page, clipX: number, clipY: number): boolean {
    const [x0, y0, x1, y1] = page.bounds;
    // The slot stores coordinates relative to its origin as Float32. Keep the bounds
    // conservative at the camera edge after rounding and the projection's matrix multiply.
    const dx = 1e-7 * Math.max(1, x1 - x0);
    const dy = 1e-7 * Math.max(1, y1 - y0);
    let outside = 15;
    for (let i = 0; i < 4; i++) {
      const p = this.#corner
        .set(i & 1 ? x1 + dx : x0 - dx, i & 2 ? y1 + dy : y0 - dy, 0, 1)
        .applyMatrix4(this.#projection);
      if (!(p.w > 0)) return true;
      const x = p.w * clipX;
      const y = p.w * clipY;
      outside &= (p.x < -x ? 1 : p.x > x ? 2 : 0) | (p.y < -y ? 4 : p.y > y ? 8 : 0);
      if (!outside) return true;
    }
    return false;
  }

  #slot(page: Page): Slot {
    const index = this.#slots.findIndex((slot) => slot.page === page);
    if (index >= 0) {
      const [slot] = this.#slots.splice(index, 1);
      this.#slots.push(slot!);
      return slot!;
    }
    const unused = this.#slots.findIndex((slot) => !slot.page);
    let slot = unused >= 0 ? this.#slots.splice(unused, 1)[0] : undefined;
    if (!slot && this.#slots.length === 4) slot = this.#slots.shift();
    if (!slot) {
      const positions = new BufferAttribute(new Float32Array(this.#pageSize * 3), 3).setUsage(
        StreamDrawUsage,
      );
      const geometry = new BufferGeometry().setAttribute('position', positions);
      geometry.boundingSphere = new Sphere();
      slot = { geometry, positions };
    }
    const { x, y, weight } = this.#sites!;
    const [cx, cy] = page.bounds;
    const radii = this.#radii;
    if (radii && !slot.radii) {
      slot.radii = new BufferAttribute(new Float32Array(this.#pageSize), 1).setUsage(
        StreamDrawUsage,
      );
      slot.geometry.setAttribute('pointRadius', slot.radii);
    }
    let count = 0;
    for (let i = page.start; i < page.end; i++) {
      const u = x[i]!,
        v = y[i]!,
        z = weight?.[i] ?? 1;
      if (!Number.isFinite(u + v) || !(z > 0)) continue;
      slot.positions.setXYZ(count, u - cx, v - cy, z);
      if (radii) slot.radii!.setX(count, densityPointRadius(radii[i]));
      count++;
    }
    upload(slot.positions, 3 * count);
    if (radii) upload(slot.radii!, count);
    slot.geometry.setDrawRange(0, count);
    slot.page = page;
    this.#slots.push(slot);
    return slot;
  }

  dispose(): void {
    for (const slot of this.#slots) slot.geometry.dispose();
    this.#slots.length = 0;
  }
}

function upload(attribute: BufferAttribute, count: number): void {
  attribute.clearUpdateRanges();
  attribute.addUpdateRange(0, count);
  attribute.needsUpdate = true;
}
