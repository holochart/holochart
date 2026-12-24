/**
 * Appending whole polylines to a {@link LinePrimitive} (price bars streaming in): only the new
 * polylines are built and uploaded.
 *
 * `LinePrimitive.splice` streams a single polyline with one style; this is for many separate ones
 * (`starts`) with per-point colors and widths. It is a function next to the class, reading its
 * private state, and an export of the optional `line-append` entry, so that charts which never append
 * polylines don't ship it (the classic core script holds everything `index.ts` exports).
 */
import type { InstancedInterleavedBuffer } from 'three';
import {
  fillLineColors,
  fillLineWidths,
  lineCursor,
  writeLinePoint,
  writeLineSentinel,
  type LineCursor,
  type LineStreamArrays,
} from './line-buffers.ts';
import type { LineData, LinePrimitive } from './line.ts';

/**
 * Equivalent to `line.update(data)`, given that `data` is the previous input with whole polylines
 * added after its `retained` vertices: the coordinates, `starts`, colors and widths before them are
 * unchanged (the caller guarantees it), and the first new polyline starts at `retained`. `starts`
 * ascends. New vertices use the RTC origin the line already has, and buffers grow with room to
 * spare. Input that does not fit (3D, another vertex count, a switch between one color and
 * per-point colors) is a full update.
 * @experimental
 * @example
 * ```ts
 * const line = new LinePrimitive(ctx, { x: [0, 1, 2, 3], y: [0, 1, 0, 1], starts: [2] });
 * // A third two-point segment after the four vertices already drawn.
 * const [x, y] = [[0, 1, 2, 3, 4, 5], [0, 1, 0, 1, 0, 1]];
 * appendPolylines(line, { x, y, starts: [2, 4], color: [0, 0, 0, 1], width: 2 }, 4);
 * ```
 */
export function appendPolylines(
  line: LinePrimitive,
  data: Pick<LineData, 'x' | 'y' | 'color' | 'width'> & { starts: ArrayLike<number> },
  retained: number,
): void {
  const current = line['data'];
  const layout = line['layout'];
  const old = line['buffers'];
  const firstStart = current.starts?.length ?? 0;
  if (
    !layout ||
    !old ||
    current.z ||
    retained <= 0 ||
    retained !== Math.min(current.x.length, current.y.length) ||
    data.starts[firstStart] !== retained ||
    data.color instanceof Float32Array !== line['vertexColors']
  ) {
    line.update(data);
    return;
  }
  // One color is a uniform.
  if (!line['vertexColors']) line.update({ color: data.color });
  Object.assign(current, data);

  const { origin, sourceBase, head, vertexCount } = layout;
  const { x, y, starts } = data;
  const n = Math.min(x.length, y.length);
  /** Continue the stream, which ends with a sentinel (nothing is written without `out`). */
  const write = (at: number, out?: LineStreamArrays): number => {
    const c: LineCursor = { ...lineCursor(at), started: true };
    let next = firstStart;
    for (let i = retained; i < n; i++) {
      if (starts[next] === i) {
        writeLineSentinel(c, out);
        next++;
      }
      const connect = current.connectGaps === true;
      writeLinePoint(c, out, i + sourceBase, x[i]!, y[i]!, 0, connect, origin);
    }
    writeLineSentinel(c, out);
    return c.at;
  };

  let start = head + vertexCount;
  const added = write(start) - start;
  let b = old;
  if (start + added > old.capacity) {
    // Move the live stream to the start of larger buffers.
    b = line['allocate'](2 * (vertexCount + added) + 64);
    b.source.set(old.source.subarray(head, start));
    b.points.set(old.points.subarray(head * 4, start * 4));
    b.widths.set(old.widths.subarray(head, start));
    if (old.colors) b.colors!.set(old.colors.subarray(head * 4, start * 4));
    line.object.geometry = b.geometry;
    old.release();
    line['buffers'] = b;
    layout.source = b.source;
    layout.points = b.points;
    layout.head = 0;
    start = vertexCount;
  }
  write(start, b);
  const tail = { vertexCount: added, source: b.source.subarray(start), sourceBase };
  fillLineWidths(tail, data.width, b.widths.subarray(start));
  if (b.colors) fillLineColors(tail, data.color, b.colors.subarray(start * 4));
  // Earlier ranges stay: a previous append may not have been drawn yet.
  const upload = (buffer: InstancedInterleavedBuffer | undefined): void => {
    if (!buffer) return;
    if (added > 0) buffer.addUpdateRange(start * buffer.stride, added * buffer.stride);
    buffer.needsUpdate = true;
  };
  upload(b.pointsBuffer);
  upload(b.widthBuffer);
  upload(b.colorBuffer);
  layout.vertexCount += added;
  layout.instanceCount = Math.max(0, layout.vertexCount - 3);
  b.geometry.instanceCount = layout.instanceCount;
  // The phase of a dashed line depends on its widths; a solid one has none.
  if (current.dash !== 'solid') line['updateDash']();
  line['ctx'].invalidate();
}
