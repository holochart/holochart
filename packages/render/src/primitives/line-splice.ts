/**
 * Streaming edits at the ends of a {@link LinePrimitive}'s polyline: only the new vertices are built
 * and uploaded.
 *
 * It is a function next to the class, reading its private state, and an export of the optional
 * `line-splice` entry, so that charts ship it with their streaming code and not up front.
 */
import type { NumericArray } from './common.ts';
import {
  addRange,
  fillLineWidths,
  lineCursor,
  LineStep,
  writeLinePoint,
  writeLineSentinel,
} from './line-buffers.ts';
import type { LinePrimitive } from './line.ts';

/**
 * Which part of new input equals the previous input (see {@link spliceLine}): input
 * vertices `[at, at + (to - from))` of the new `x`/`y` are vertices `[from, to)` of the previous.
 *
 * @experimental
 * @example
 * ```ts
 * // A rolling window of 100 points drops its first 2 and gains 2 at the end.
 * const retain: LineRetain = { from: 2, to: 100, at: 0 };
 * ```
 */
export interface LineRetain {
  readonly from: number;
  readonly to: number;
  readonly at: number;
}

/**
 * Source serial base of streaming rebuilds: far from 0 so prepends (which number new vertices
 * below the retained ones) never reach the sentinel value -1.
 */
const STREAM_BASE = 1 << 30;
/** Retained inputs examined for the head junction before giving up (duplicates, gaps). */
const JUNCTION_LIMIT = 64;

/**
 * Streaming geometry update (E7.2): equivalent to `line.update({ x, y })`, given that input vertices
 * `[retain.at, retain.at + retain.to - retain.from)` of `x`/`y` equal vertices
 * `[retain.from, retain.to)` of the previous input (the caller guarantees it). Only the vertex
 * stream before and after that range is rebuilt and uploaded; the retained vertices stay where
 * they are in the buffers and the live range slides.
 *
 * Falls back to a full update for 3D (`z`), multiple polylines (`starts`), per-point colors or
 * widths, or when the buffers have no room at the growing end (then the stream is rebuilt with
 * slack for the next edits). Dashed lines recompute their phase (O(n) CPU, one small upload).
 *
 * @experimental
 * @example
 * ```ts
 * const line = new LinePrimitive(ctx, { x: [0, 1, 2], y: [1, 3, 2] });
 * // Append one point: the three points already drawn stay as they are.
 * spliceLine(line, [0, 1, 2, 3], [1, 3, 2, 4], { from: 0, to: 3, at: 0 });
 * ```
 */
export function spliceLine(
  line: LinePrimitive,
  x: NumericArray,
  y: NumericArray,
  retain: LineRetain,
): void {
  if (!trySplice(line, x, y, retain)) {
    line['data'].x = x;
    line['data'].y = y;
    // Room for the next edits at the end the stream grows toward.
    line['rebuild'](retain.at > retain.from ? -1 : 1, STREAM_BASE, 1);
    line['updateDash']();
  }
  line['ctx'].invalidate();
}

function trySplice(
  line: LinePrimitive,
  x: NumericArray,
  y: NumericArray,
  retain: LineRetain,
): boolean {
  const layout = line['layout'];
  const b = line['buffers'];
  const data = line['data'];
  if (!layout || !b || data.z || data.starts) return false;
  if (typeof data.width !== 'number' || data.color instanceof Float32Array) return false;
  const oldN = Math.min(data.x.length, data.y.length);
  const newN = Math.min(x.length, y.length);
  const { from, to, at } = retain;
  if (!(from >= 0 && to > from && to <= oldN && at >= 0 && at + (to - from) <= newN)) {
    return false;
  }
  const base = layout.sourceBase;
  const newBase = base + from - at;
  if (newBase < 0) return false;
  const source = b.source;
  const end0 = layout.head + layout.vertexCount;
  const connect = data.connectGaps === true;
  const origin = layout.origin;

  // Head: rebuild [sentinel, new vertices before the retained range, …] until the builder
  // emits a retained vertex that the old stream also has — from there on both builders are in
  // the same state, so the old stream stays valid.
  let v = layout.head;
  const cursor = lineCursor();
  // Each input writes at most one vertex.
  const room = at + JUNCTION_LIMIT + 4;
  const scratch = { source: new Int32Array(room), points: new Float32Array(4 * room) };
  writeLineSentinel(cursor, scratch);
  for (let j = 0; j < at; j++) {
    writeLinePoint(cursor, scratch, j + newBase, x[j]!, y[j]!, 0, connect, origin);
  }
  let converged = -1;
  for (let i = from; i < to && i < from + JUNCTION_LIMIT; i++) {
    const serial = i + base;
    while (v < end0 && source[v]! < serial) v++;
    const j = at + i - from;
    const step = writeLinePoint(cursor, scratch, j + newBase, x[j]!, y[j]!, 0, connect, origin);
    if (step === LineStep.Vertex && v < end0 && source[v] === serial) {
      cursor.at--; // the old stream already holds this vertex at `v`
      converged = i;
      break;
    }
  }
  if (converged < 0) return false;
  const headCount = cursor.at;
  const head = v - headCount;
  if (head < 0) return false;

  // Tail: resume after the last retained vertex the old stream drew.
  let u = end0 - 1;
  while (u > v && !(source[u]! >= 0 && source[u]! < to + base)) u--;
  const rOld = source[u]! - base;
  const rNew = at + rOld - from;
  const tail = lineCursor(u + 1);
  tail.started = true;
  tail.lastValid = true;
  tail.lx = x[rNew]!;
  tail.ly = y[rNew]!;
  // Count first: the tail must fit before the end of the buffers.
  const probe = { ...tail };
  for (let j = rNew + 1; j < newN; j++) {
    writeLinePoint(probe, undefined, 0, x[j]!, y[j]!, 0, connect, origin);
  }
  writeLineSentinel(probe, undefined);
  if (probe.at > b.capacity) return false;

  for (let j = rNew + 1; j < newN; j++) {
    writeLinePoint(tail, b, j + newBase, x[j]!, y[j]!, 0, connect, origin);
  }
  writeLineSentinel(tail, b);
  const end = tail.at;
  b.source.set(scratch.source.subarray(0, headCount), head);
  b.points.set(scratch.points.subarray(0, headCount * 4), head * 4);

  data.x = x;
  data.y = y;
  layout.head = head;
  layout.vertexCount = end - head;
  layout.instanceCount = Math.max(0, layout.vertexCount - 3);
  layout.sourceBase = newBase;

  // One color (a uniform) and one width: fill the widths of the rewritten vertices only.
  const buffers = [b.pointsBuffer, b.widthBuffer];
  for (const [start, count] of [
    [head, headCount],
    [u + 1, end - u - 1],
  ] as const) {
    const view = { vertexCount: count, source: source.subarray(start), sourceBase: newBase };
    fillLineWidths(view, data.width, b.widths.subarray(start));
    for (const buffer of buffers) addRange(buffer, start, count);
  }
  for (const buffer of buffers) {
    // The ranges of earlier splices stay, as they may not be drawn yet. When there are many (a
    // chart scrolled out of view draws no frames), upload the live stream instead.
    if (buffer.updateRanges.length > 64) {
      buffer.clearUpdateRanges();
      addRange(buffer, head, end - head);
    }
    buffer.needsUpdate = true;
  }
  line['bind'](b, head);
  b.geometry.instanceCount = layout.instanceCount;
  if (line['dashPattern'].length > 0) {
    line['throttle'].cancel();
    line['recomputeDashDistances']();
  }
  return true;
}
