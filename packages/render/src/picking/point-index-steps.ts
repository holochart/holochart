/*!
 * Cooperative adaptation of Flatbush 4.10's packing code.
 *
 * ISC License
 *
 * Copyright (c) 2022, Vladimir Agafonkin
 *
 * Permission to use, copy, modify, and/or distribute this software for any purpose
 * with or without fee is hereby granted, provided that the above copyright notice
 * and this permission notice appear in all copies.
 *
 * THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH
 * REGARD TO THIS SOFTWARE INCLUDING ALL IMPLIED WARRANTIES OF MERCHANTABILITY AND
 * FITNESS. IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY SPECIAL, DIRECT,
 * INDIRECT, OR CONSEQUENTIAL DAMAGES OR ANY DAMAGES WHATSOEVER RESULTING FROM LOSS
 * OF USE, DATA OR PROFITS, WHETHER IN AN ACTION OF CONTRACT, NEGLIGENCE OR OTHER
 * TORTIOUS ACTION, ARISING OUT OF OR IN CONNECTION WITH THE USE OR PERFORMANCE OF
 * THIS SOFTWARE.
 */
import { hilbert } from './hilbert.ts';
import type { PreparedPointIndex } from './prepared-point-index.ts';

const CHUNK = 4096;
const HILBERT_MAX = 65535;

/** First two bytes of Flatbush's serialized format: magic, then version 3 with Float64Array boxes. */
const FORMAT = [0xfb, (3 << 4) + 8] as const;
const HEADER_BYTES = 8;

/** The Hilbert grid column (or row) of a point, from the range of all of them. */
function* cells(values: Float64Array): Generator<void, (i: number) => number, void> {
  let min = Infinity,
    max = -Infinity;
  for (let i = 0; i < values.length; i++) {
    min = Math.min(min, values[i]!);
    max = Math.max(max, values[i]!);
    if ((i + 1) % CHUNK === 0) yield;
  }
  const scale = HILBERT_MAX / (max - min || 1);
  // Flatbush takes the middle of a box. Adding first matters: it overflows for huge values.
  return (i) => (scale * ((values[i]! + values[i]!) / 2 - min)) | 0;
}

/** Point numbers ordered by `keys`, equal keys in their original order (a stable radix sort). */
function* sortedOrder(keys: Uint32Array): Generator<void, Uint32Array, void> {
  const n = keys.length;
  let order = new Uint32Array(n),
    next = new Uint32Array(n);
  for (let i = 0; i < n; i++) {
    order[i] = i;
    if ((i + 1) % CHUNK === 0) yield;
  }
  for (const shift of [0, 11, 22]) {
    // starts[d + 1] counts digit d, so the running sum leaves each digit's first position in place.
    const starts = new Uint32Array(2049);
    for (let i = 0; i < n; i++) {
      starts[((keys[i]! >>> shift) & 2047) + 1]!++;
      if ((i + 1) % CHUNK === 0) yield;
    }
    for (let d = 1; d < 2049; d++) starts[d]! += starts[d - 1]!;
    for (let i = 0; i < n; i++) {
      const id = order[i]!;
      next[starts[(keys[id]! >>> shift) & 2047]!++] = id;
      if ((i + 1) % CHUNK === 0) yield;
    }
    [order, next] = [next, order];
  }
  return order;
}

/**
 * The bytes that `Flatbush.finish` leaves for these points, ready for `Flatbush.from`. It writes the
 * serialized format instead of driving a Flatbush, whose private fields change between releases.
 */
function* packSteps(
  x: Float64Array,
  y: Float64Array,
  nodeSize: number,
): Generator<void, ArrayBuffer, void> {
  const count = x.length;
  // Where each level of the tree ends, in nodes: the points first, the root last.
  const levels = [count];
  let nodes = count;
  for (let n = count; ;) {
    n = Math.ceil(n / nodeSize);
    nodes += n;
    levels.push(nodes);
    if (n === 1) break;
  }
  const IndexArray = nodes < 16384 ? Uint16Array : Uint32Array;
  const boxBytes = nodes * 4 * Float64Array.BYTES_PER_ELEMENT;
  const data = new ArrayBuffer(HEADER_BYTES + boxBytes + nodes * IndexArray.BYTES_PER_ELEMENT);
  new Uint8Array(data, 0, 2).set(FORMAT);
  new Uint16Array(data, 2, 1)[0] = nodeSize;
  new Uint32Array(data, 4, 1)[0] = count;
  const boxes = new Float64Array(data, HEADER_BYTES, nodes * 4);
  const indices = new IndexArray(data, HEADER_BYTES + boxBytes, nodes);

  // Points that fit in one node keep their order, as in Flatbush.
  let order: Uint32Array | undefined;
  if (count > nodeSize) {
    const cellX = yield* cells(x),
      cellY = yield* cells(y);
    const keys = new Uint32Array(count);
    for (let i = 0; i < count; i++) {
      keys[i] = hilbert(cellX(i), cellY(i));
      if ((i + 1) % CHUNK === 0) yield;
    }
    order = yield* sortedOrder(keys);
  }
  for (let i = 0; i < count; i++) {
    const id = order ? order[i]! : i;
    indices[i] = id;
    boxes[4 * i] = boxes[4 * i + 2] = x[id]!;
    boxes[4 * i + 1] = boxes[4 * i + 3] = y[id]!;
    if ((i + 1) % CHUNK === 0) yield;
  }

  let node = count,
    read = 0,
    work = 0;
  for (const end of levels.slice(0, -1)) {
    while (read < end) {
      indices[node] = 4 * read;
      let x0 = Infinity,
        y0 = Infinity,
        x1 = -Infinity,
        y1 = -Infinity;
      for (const stop = Math.min(read + nodeSize, end); read < stop; read++) {
        x0 = Math.min(x0, boxes[4 * read]!);
        y0 = Math.min(y0, boxes[4 * read + 1]!);
        x1 = Math.max(x1, boxes[4 * read + 2]!);
        y1 = Math.max(y1, boxes[4 * read + 3]!);
        if (++work % CHUNK === 0) yield;
      }
      boxes[4 * node] = x0;
      boxes[4 * node + 1] = y0;
      boxes[4 * node + 2] = x1;
      boxes[4 * node + 3] = y1;
      node++;
    }
  }
  return data;
}

/** Pure bounded preparation over immutable coordinates for calc workers and sliced fallback. @experimental */
export function* preparePointIndexSteps(
  x: ArrayLike<number>,
  y: ArrayLike<number>,
  nodeSize = 16,
): Generator<void, PreparedPointIndex, void> {
  if (!Number.isInteger(nodeSize) || nodeSize < 2 || nodeSize > 65535)
    throw new RangeError('Point index node size must be an integer between 2 and 65535');
  const length = Math.min(x.length, y.length);
  let count = 0;
  for (let i = 0; i < length; i++) {
    if (Number.isFinite(x[i]) && Number.isFinite(y[i])) count++;
    if ((i + 1) % CHUNK === 0) yield;
  }
  const ids = new Uint32Array(count);
  if (!count) return { length, count, ids, nodeSize };
  // Copied, so that every later step sees the same coordinates.
  const px = new Float64Array(count),
    py = new Float64Array(count);
  let k = 0;
  for (let i = 0; i < length; i++) {
    if (Number.isFinite(x[i]) && Number.isFinite(y[i])) {
      px[k] = x[i]!;
      py[k] = y[i]!;
      ids[k++] = i;
    }
    if ((i + 1) % CHUNK === 0) yield;
  }
  if (k !== count) throw new Error(`Added ${k} points when expected ${count}`);
  return { length, count, ids, nodeSize, tree: yield* packSteps(px, py, nodeSize) };
}
