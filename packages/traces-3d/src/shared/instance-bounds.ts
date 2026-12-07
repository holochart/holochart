import { Box3, Sphere, Vector3, type BufferGeometry } from 'three';

/** Bounds of shader-instanced geometry, in its RTC local coordinate system. */
export function instanceBounds(
  geometry: BufferGeometry,
  positions: Float32Array,
  sizes: Float32Array,
  count: number,
  cone?: { scale: readonly number[]; size: number; anchor: number },
): void {
  const box = new Box3(),
    lo = new Vector3(),
    hi = new Vector3();
  for (let i = 0; i < count; i++) {
    const k = i * 3;
    if (cone) {
      const length =
        Math.hypot(
          cone.scale[0]! * sizes[k]!,
          cone.scale[1]! * sizes[k + 1]!,
          cone.scale[2]! * sizes[k + 2]!,
        ) * Math.abs(cone.size);
      if (
        !(length > 0) ||
        length > 1e30 ||
        Math.abs(positions[k]!) > 1e37 ||
        Math.abs(positions[k + 1]!) > 1e37 ||
        Math.abs(positions[k + 2]!) > 1e37
      )
        continue;
      for (let d = 0; d < 3; d++) {
        const vector = cone.size * sizes[k + d]!;
        const a = -cone.anchor * vector,
          b = (1 - cone.anchor) * vector;
        const radius = (length * 0.25) / Math.abs(cone.scale[d]!);
        lo.setComponent(d, positions[k + d]! + Math.min(a, b) - radius);
        hi.setComponent(d, positions[k + d]! + Math.max(a, b) + radius);
      }
    } else {
      if (!(sizes[k + 2]! > 0) || sizes[k]! > 1e37 || sizes[k + 1]! > 1e37 || sizes[k + 2]! > 1e37)
        continue;
      lo.fromArray(positions, k);
      hi.set(
        positions[k]! + sizes[k]!,
        positions[k + 1]! + sizes[k + 1]!,
        positions[k + 2]! + sizes[k + 2]!,
      );
    }
    box.expandByPoint(lo);
    box.expandByPoint(hi);
  }
  if (box.isEmpty()) box.set(new Vector3(), new Vector3());
  geometry.boundingBox = box;
  geometry.boundingSphere = box.getBoundingSphere(new Sphere());
  geometry.boundingSphere.radius *= 1 + 1e-7;
}
