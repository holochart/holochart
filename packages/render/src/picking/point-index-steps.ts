/*!
 * Cooperative adaptation of Flatbush 4.6.2 packing/partition code.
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
import Flatbush from 'flatbush';
import { hilbert } from './hilbert.ts';
import type { PreparedPointIndex } from './prepared-point-index.ts';

const CHUNK = 4096;

/** Same partial Hilbert partitioning as Flatbush 4.6.2, yielding even within a long partition. */
function* sortSteps(values: Int32Array, tree: Flatbush): Generator<void, void, void> {
  const boxes = tree._boxes,
    indices = tree._indices,
    nodeSize = tree.nodeSize;
  const stack = [0, values.length - 1];
  let work = 0;
  while (stack.length) {
    const r = stack.pop()!,
      l = stack.pop()!;
    if (r - l <= nodeSize && Math.floor(l / nodeSize) >= Math.floor(r / nodeSize)) continue;
    const a = values[l]!,
      b = values[(l + r) >> 1]!,
      c = values[r]!;
    const pivot = a > b !== a > c ? a : b < a !== b < c ? b : c;
    let i = l - 1,
      j = r + 1;
    while (true) {
      do {
        i++;
        if (++work % CHUNK === 0) yield;
      } while (values[i]! < pivot);
      do {
        j--;
        if (++work % CHUNK === 0) yield;
      } while (values[j]! > pivot);
      if (i >= j) break;
      const value = values[i]!;
      values[i] = values[j]!;
      values[j] = value;
      const k = 4 * i,
        m = 4 * j;
      for (let b = 0; b < 4; b++) [boxes[k + b], boxes[m + b]] = [boxes[m + b]!, boxes[k + b]!];
      const index = indices[i]!;
      indices[i] = indices[j]!;
      indices[j] = index;
    }
    stack.push(l, j, j + 1, r);
    if (++work % CHUNK === 0) yield;
  }
}

/** Packing order/arithmetic matches Flatbush.finish; its native finish is never called. */
function* finishSteps(tree: Flatbush): Generator<void, void, void> {
  if (tree._pos >> 2 !== tree.numItems)
    throw new Error(`Added ${tree._pos >> 2} items when expected ${tree.numItems}`);
  const {
    numItems,
    minX,
    minY,
    nodeSize,
    _boxes: boxes,
    _indices: indices,
    _levelBounds: levels,
  } = tree;
  if (numItems <= nodeSize) {
    boxes[tree._pos++] = minX;
    boxes[tree._pos++] = minY;
    boxes[tree._pos++] = tree.maxX;
    boxes[tree._pos++] = tree.maxY;
    return;
  }
  const values = new Int32Array(numItems),
    sx = 65535 / (tree.maxX - minX || 1),
    sy = 65535 / (tree.maxY - minY || 1);
  for (let i = 0, pos = 0; i < numItems; i++) {
    const x0 = boxes[pos++]!,
      y0 = boxes[pos++]!,
      x1 = boxes[pos++]!,
      y1 = boxes[pos++]!;
    values[i] = hilbert((sx * ((x0 + x1) / 2 - minX)) | 0, (sy * ((y0 + y1) / 2 - minY)) | 0);
    if ((i + 1) % CHUNK === 0) yield;
  }
  yield* sortSteps(values, tree);
  let pos = numItems * 4,
    read = 0,
    work = 0;
  for (let level = 0; level < levels.length - 1; level++) {
    const end = levels[level]!;
    while (read < end) {
      const nodeIndex = read;
      let x0 = boxes[read++]!,
        y0 = boxes[read++]!,
        x1 = boxes[read++]!,
        y1 = boxes[read++]!;
      for (let j = 1; j < nodeSize && read < end; j++) {
        x0 = Math.min(x0, boxes[read++]!);
        y0 = Math.min(y0, boxes[read++]!);
        x1 = Math.max(x1, boxes[read++]!);
        y1 = Math.max(y1, boxes[read++]!);
        if (++work % CHUNK === 0) yield;
      }
      indices[pos >> 2] = nodeIndex;
      boxes[pos++] = x0;
      boxes[pos++] = y0;
      boxes[pos++] = x1;
      boxes[pos++] = y1;
      if (++work % CHUNK === 0) yield;
    }
  }
  tree._pos = pos;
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
  const tree = new Flatbush(count, nodeSize);
  let k = 0;
  for (let i = 0; i < length; i++) {
    const px = x[i]!,
      py = y[i]!;
    if (Number.isFinite(px) && Number.isFinite(py)) {
      tree.add(px, py, px, py);
      ids[k++] = i;
    }
    if ((i + 1) % CHUNK === 0) yield;
  }
  yield* finishSteps(tree);
  return { length, count, ids, nodeSize, tree: tree.data as ArrayBuffer };
}
