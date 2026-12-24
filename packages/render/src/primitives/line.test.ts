import { describe, expect, it } from 'vitest';
import type { InstancedInterleavedBuffer, InterleavedBufferAttribute, Vector4 } from 'three';
import { createResourceManager } from '../resources.ts';
import type { PrimitiveContext } from '../types.ts';
import { appendPolylines } from './line-append.ts';
import { LinePrimitive } from './line.ts';
import { spliceLine } from './line-splice.ts';

function context(): PrimitiveContext & { invalidations: number } {
  const ctx = {
    resources: createResourceManager(),
    invalidations: 0,
    invalidate() {
      ctx.invalidations++;
    },
  };
  return ctx;
}

function buffer(line: LinePrimitive, name: string): InstancedInterleavedBuffer {
  const attr = line.object.geometry.getAttribute(name) as InterleavedBufferAttribute;
  return attr.data as InstancedInterleavedBuffer;
}

const series = (n: number) => ({
  x: Float64Array.from({ length: n }, (_, i) => i),
  y: Float64Array.from({ length: n }, (_, i) => Math.sin(i)),
});

describe('LinePrimitive (no GPU)', () => {
  it('draws one instance per stream segment in a single mesh', () => {
    const line = new LinePrimitive(context(), series(10));
    expect(line.instanceCount).toBe(9);
    expect(line.object.geometry.instanceCount).toBe(9);
    line.dispose();
  });

  it('style-only updates touch only the affected buffer', () => {
    const colors = (n: number) => new Float32Array(n * 4).fill(0.5);
    const line = new LinePrimitive(context(), { ...series(10), color: colors(10) });
    const v = (n: string) => buffer(line, n).version;
    const before = { p: v('aA'), c: v('aColorA'), w: v('aWidth') };
    line.update({ color: colors(10).fill(1) });
    expect(v('aA')).toBe(before.p);
    expect(v('aColorA')).toBe(before.c + 1);
    expect(v('aWidth')).toBe(before.w);
    line.update({ join: 'round', opacity: 0.5 });
    expect(v('aColorA')).toBe(before.c + 1);
    expect(line.object.material).toBeDefined();
    line.dispose();
  });

  it('keeps one color in a uniform, without a color buffer (E16.9)', () => {
    const line = new LinePrimitive(context(), { ...series(10), color: [0.12, 0.47, 0.71, 0.5] });
    const { geometry, material } = line.object;
    const uColor = () => (material.uniforms.uColor!.value as Vector4).toArray();
    expect(material.defines).toHaveProperty('LINE_UNIFORM_COLOR');
    expect(geometry.getAttribute('aColorA')).toBeUndefined();
    expect(geometry.getAttribute('aColorB')).toBeUndefined();
    expect(uColor()).toEqual([0.12, 0.47, 0.71, 0.5]);
    // A new color is a uniform update: no buffer is touched, no program compiled.
    const versions = () => ['aA', 'aWidth'].map((n) => buffer(line, n).version);
    const [before, program] = [versions(), material.version];
    line.update({ color: [1, 0, 0, 1] });
    expect(uColor()).toEqual([1, 0, 0, 1]);
    expect(versions()).toEqual(before);
    expect(material.version).toBe(program);
    expect(line.object.geometry).toBe(geometry);
    line.dispose();
  });

  it('switches to per-point colors and back: color buffer, program and stream follow', () => {
    const line = new LinePrimitive(context(), series(4));
    const { material } = line.object;
    const version = material.version;
    const perPoint = Float32Array.from([1, 0, 0, 1, 0, 1, 0, 1, 0, 0, 1, 1, 1, 1, 0, 0.5]);
    line.update({ color: perPoint });
    expect(material.defines).not.toHaveProperty('LINE_UNIFORM_COLOR');
    expect(material.version).toBe(version + 1);
    // Stream [S, p0, p1, p2, p3, S]: sentinels get zeros, vertices their point's color.
    const colors = buffer(line, 'aColorA').array as Float32Array;
    expect(Array.from(colors.subarray(0, 8))).toEqual([0, 0, 0, 0, 1, 0, 0, 1]);
    expect(Array.from(colors.subarray(16, 24))).toEqual([1, 1, 0, 0.5, 0, 0, 0, 0]);
    // aColorA reads the stream from vertex 1 (A), aColorB from vertex 2 (B).
    const offset = (n: string) =>
      (line.object.geometry.getAttribute(n) as InterleavedBufferAttribute).offset;
    expect([offset('aColorA'), offset('aColorB')]).toEqual([4, 8]);
    expect(line.instanceCount).toBe(3);
    line.update({ color: [0, 0, 0, 1] });
    expect(material.defines).toHaveProperty('LINE_UNIFORM_COLOR');
    expect(material.version).toBe(version + 2);
    expect(line.object.geometry.getAttribute('aColorA')).toBeUndefined();
    expect(line.instanceCount).toBe(3);
    line.dispose();
  });

  it('grows its buffers when the data outgrows capacity and releases shared geometry', () => {
    const ctx = context();
    const line = new LinePrimitive(ctx, series(4));
    const g0 = line.object.geometry;
    line.update(series(1000));
    expect(line.object.geometry).not.toBe(g0);
    expect(line.instanceCount).toBe(999);
    expect(ctx.resources.stats()).toHaveLength(1);
    line.dispose();
    expect(ctx.resources.stats()).toHaveLength(0);
  });

  it('recomputes the dash phase when the transform changes (throttled)', () => {
    let now = 0;
    const pending: (() => void)[] = [];
    const clock = {
      now: () => now,
      setTimeout: (fn: () => void) => pending.push(fn),
      clearTimeout: () => {},
    };
    const line = new LinePrimitive(
      context(),
      { x: Float64Array.from([0, 1, 2]), y: Float64Array.from([0, 0, 0]), dash: [4, 4] },
      { clock },
    );
    const dist = () => buffer(line, 'aDist').array as Float32Array;
    // stream [S, 0, 1, 2, S]: vertex 2 phase = 1 px at identity transform
    expect(dist()[4]).toBe(1);
    line.setTransform({ scaleX: 3, scaleY: 1, offsetX: 0, offsetY: 0 });
    expect(dist()[4]).toBe(3); // idle → immediate
    now += 10;
    line.setTransform({ scaleX: 5, scaleY: 1, offsetX: 0, offsetY: 0 });
    expect(dist()[4]).toBe(3); // throttled
    now += 100;
    pending.shift()!();
    expect(dist()[4]).toBe(5); // trailing run
    line.dispose();
  });

  it('keeps the dash phase through a pan: no recompute, no upload (E16.9)', () => {
    let now = 0;
    const pending: (() => void)[] = [];
    const clock = {
      now: () => now,
      setTimeout: (fn: () => void) => pending.push(fn),
      clearTimeout: () => {},
    };
    const line = new LinePrimitive(
      context(),
      { x: Float64Array.from([0, 1, 2]), y: Float64Array.from([0, 0, 0]), dash: [4, 4] },
      { clock },
    );
    const version = () => buffer(line, 'aDist').version;
    line.setTransform({ scaleX: 3, scaleY: 2, offsetX: 0, offsetY: 0 });
    const uploaded = version();
    // Offsets only, long after the throttle interval: screen lengths are what they were.
    for (let i = 1; i <= 5; i++) {
      now += 100;
      line.setTransform({ scaleX: 3, scaleY: 2, offsetX: 10 * i, offsetY: -7 * i });
    }
    expect(version()).toBe(uploaded);
    expect(pending).toHaveLength(0);
    // A zoom (either scale) recomputes.
    now += 100;
    line.setTransform({ scaleX: 3, scaleY: 4, offsetX: 50, offsetY: -35 });
    expect(version()).toBe(uploaded + 1);
    now += 100;
    line.setTransform({ scaleX: 6, scaleY: 4, offsetX: 50, offsetY: -35 });
    expect(version()).toBe(uploaded + 2);
    expect((buffer(line, 'aDist').array as Float32Array)[4]).toBe(6);
    line.dispose();
  });

  it('sizes buffers from the exact vertex count (E16.9)', () => {
    const line = new LinePrimitive(context(), series(100_000));
    // [S, 100k points, S]: no power-of-two or gap-per-point over-allocation.
    expect(line.stream.capacity).toBe(100_002);
    line.dispose();
  });
});

/** Deterministic PRNG (mulberry32). */
function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * The drawn stream in data space: `[x, y, valid, width, red]` per live vertex (red from the color
 * buffer of a line with per-point colors, else from the one color).
 */
function drawn(line: LinePrimitive): number[][] {
  const { head, vertexCount, origin } = line.stream;
  const points = buffer(line, 'aA').array as Float32Array;
  const widths = buffer(line, 'aWidth').array as Float32Array;
  const colors = line.object.geometry.getAttribute('aColorA')
    ? (buffer(line, 'aColorA').array as Float32Array)
    : undefined;
  const uniform = (line.object.material.uniforms.uColor!.value as Vector4).x;
  const red = (v: number, valid: number): number => (colors ? colors[v * 4]! : valid ? uniform : 0);
  const out: number[][] = [];
  for (let v = head; v < head + vertexCount; v++) {
    const valid = points[v * 4 + 3]!;
    out.push(
      valid
        ? [points[v * 4]! + origin[0], points[v * 4 + 1]! + origin[1], 1, widths[v]!, red(v, 1)]
        : [0, 0, 0, widths[v]!, red(v, 0)],
    );
  }
  return out;
}

function expectSameStream(a: LinePrimitive, b: LinePrimitive): void {
  const da = drawn(a);
  const db = drawn(b);
  expect(da.length).toBe(db.length);
  for (let i = 0; i < da.length; i++) {
    const [ax, ay, av, aw, ac] = da[i]!;
    const [bx, by, bv, bw, bc] = db[i]!;
    expect(av).toBe(bv);
    expect(aw).toBe(bw);
    expect(ac).toBe(bc);
    // Positions are float32 offsets from different RTC origins.
    expect(Math.abs(ax! - bx!)).toBeLessThan(1e-3);
    expect(Math.abs(ay! - by!)).toBeLessThan(1e-3);
  }
  expect(a.instanceCount).toBe(b.instanceCount);
  expect(a.object.geometry.instanceCount).toBe(b.object.geometry.instanceCount);
}

/** Sum of uploaded floats in the pending update ranges of an attribute's buffer. */
function uploaded(line: LinePrimitive, name: string): number {
  return buffer(line, name).updateRanges.reduce((sum, r) => sum + r.count, 0);
}

/**
 * What the GPU holds of the stream, as three.js uploads it: a whole buffer when it is first drawn,
 * then only its update ranges.
 */
function gpuCopy(line: LinePrimitive) {
  const copies = new Map<object, { data: Float32Array; version: number }>();
  const names = ['aA', 'aWidth'];
  return {
    draw(): void {
      for (const name of names) {
        const source = buffer(line, name);
        const array = source.array as Float32Array;
        const copy = copies.get(source);
        if (!copy) {
          copies.set(source, { data: array.slice(), version: source.version });
          continue;
        }
        if (copy.version === source.version) continue;
        for (const { start, count } of source.updateRanges) {
          copy.data.set(array.subarray(start, start + count), start);
        }
        source.clearUpdateRanges();
        copy.version = source.version;
      }
    },
    /** The live stream must be the same on the GPU as on the CPU. */
    expectCurrent(): void {
      const { head, vertexCount } = line.stream;
      for (const name of names) {
        const source = buffer(line, name);
        const live = [head * source.stride, (head + vertexCount) * source.stride] as const;
        expect(copies.get(source)!.data.slice(...live)).toEqual(
          (source.array as Float32Array).slice(...live),
        );
      }
    },
  };
}

describe('spliceLine (streaming, E7.2)', () => {
  const style = { color: [0.2, 0.4, 0.6, 1] as [number, number, number, number], width: 3 };

  it('appends with a rolling window, uploading only the changed vertices', () => {
    const ctx = context();
    const n = 1000;
    let x = Float64Array.from({ length: n }, (_, i) => i);
    let y = Float64Array.from({ length: n }, (_, i) => Math.sin(i / 10));
    const line = new LinePrimitive(ctx, { x, y, ...style });
    for (let step = 0; step < 50; step++) {
      const k = 10;
      const nx = new Float64Array(n);
      const ny = new Float64Array(n);
      nx.set(x.subarray(k));
      ny.set(y.subarray(k));
      for (let j = 0; j < k; j++) {
        const i = n + step * k + j;
        nx[n - k + j] = i;
        ny[n - k + j] = Math.sin(i / 10);
      }
      buffer(line, 'aA').clearUpdateRanges(); // drawn
      spliceLine(line, nx, ny, { from: k, to: n, at: 0 });
      x = nx;
      y = ny;
      if (step > 0) {
        // Head sentinel + tail (k points + trailing sentinel), in floats (stride 4).
        expect(uploaded(line, 'aA')).toBeLessThanOrEqual(4 * (k + 4));
      }
      expect(
        (line.object.geometry.getAttribute('aPrev') as InterleavedBufferAttribute).offset,
      ).toBe(line.stream.head * 4);
    }
    const fresh = new LinePrimitive(context(), { x, y, ...style });
    expectSameStream(line, fresh);
    line.dispose();
    fresh.dispose();
  });

  it('matches a full rebuild for random edits with gaps, duplicates and both ends', () => {
    const random = rng(7);
    const value = (): number => {
      const r = random();
      if (r < 0.08) return NaN;
      if (r < 0.16) return 5; // frequent exact duplicates
      return Math.round(random() * 20) / 2;
    };
    for (const connectGaps of [false, true]) {
      let x = Float64Array.from({ length: 40 }, value);
      let y = Float64Array.from({ length: 40 }, value);
      const line = new LinePrimitive(context(), { x, y, connectGaps, ...style });
      for (let step = 0; step < 300; step++) {
        const n = x.length;
        const kind = random();
        const dropFront = Math.floor(random() * Math.min(8, n));
        const dropBack = kind < 0.5 ? 0 : Math.floor(random() * Math.min(8, n - dropFront));
        const from = dropFront;
        const to = n - dropBack;
        if (to <= from) continue;
        const addFront = kind < 0.3 ? 0 : Math.floor(random() * 6);
        const addBack = Math.floor(random() * 12);
        const m = addFront + (to - from) + addBack;
        const nx = new Float64Array(m);
        const ny = new Float64Array(m);
        for (let j = 0; j < addFront; j++) [nx[j], ny[j]] = [value(), value()];
        nx.set(x.subarray(from, to), addFront);
        ny.set(y.subarray(from, to), addFront);
        for (let j = addFront + to - from; j < m; j++) [nx[j], ny[j]] = [value(), value()];
        spliceLine(line, nx, ny, { from, to, at: addFront });
        x = nx;
        y = ny;
        const fresh = new LinePrimitive(context(), { x, y, connectGaps, ...style });
        expectSameStream(line, fresh);
        fresh.dispose();
      }
      line.dispose();
    }
    // ~2.5 s alone (600 full rebuilds to compare against); more under a loaded parallel run.
  }, 20_000);

  it('uploads every edit made since the last draw', () => {
    const random = rng(11);
    let next = 0;
    const values = (n: number) => Array.from({ length: n }, () => next++);
    let x = Float64Array.from(values(30));
    const line = new LinePrimitive(context(), { x, y: x, ...style });
    const gpu = gpuCopy(line);
    for (let step = 0; step < 400; step++) {
      const drop = Math.floor(random() * 4);
      const front = values(random() < 0.3 ? 3 : 0);
      const nx = Float64Array.from([...front, ...x.subarray(drop), ...values(1 + (step % 5))]);
      spliceLine(line, nx, nx, { from: drop, to: x.length, at: front.length });
      x = nx;
      if (random() < 0.4) {
        gpu.draw();
        gpu.expectCurrent();
      }
    }
    line.dispose();
  });

  it('keeps few pending uploads while nothing is drawn (a chart out of view)', () => {
    let x = Float64Array.from({ length: 5000 }, (_, i) => i);
    const append = (count: number) => {
      const nx = Float64Array.from({ length: x.length + count }, (_, i) => i);
      spliceLine(line, nx, nx, { from: 0, to: x.length, at: 0 });
      x = nx;
    };
    const line = new LinePrimitive(context(), { x, y: x, ...style });
    append(1);
    const gpu = gpuCopy(line);
    gpu.draw();
    append(1);
    // An edit between two draws uploads only itself, also the first one after the buffers grew.
    expect(uploaded(line, 'aA')).toBeLessThan(40);
    for (let step = 0; step < 1000; step++) append(1);
    expect(buffer(line, 'aA').updateRanges.length).toBeLessThan(100);
    gpu.draw();
    gpu.expectCurrent();
    line.dispose();
  });

  it('prepends with room left at the front', () => {
    let x = Float64Array.from({ length: 200 }, (_, i) => i);
    let y = Float64Array.from({ length: 200 }, (_, i) => i % 7);
    const line = new LinePrimitive(context(), { x, y, ...style });
    for (let step = 1; step <= 40; step++) {
      const c = 5;
      const nx = new Float64Array(x.length + c);
      const ny = new Float64Array(y.length + c);
      for (let j = 0; j < c; j++) [nx[j], ny[j]] = [-step * c + j, j];
      nx.set(x, c);
      ny.set(y, c);
      spliceLine(line, nx, ny, { from: 0, to: x.length, at: c });
      x = nx;
      y = ny;
    }
    const fresh = new LinePrimitive(context(), { x, y, ...style });
    expectSameStream(line, fresh);
    line.dispose();
    fresh.dispose();
  });

  it('falls back to a full update for per-point widths', () => {
    const x = Float64Array.from([0, 1, 2, 3]);
    const y = Float64Array.from([0, 1, 0, 1]);
    const line = new LinePrimitive(context(), { x, y, width: Float32Array.from([1, 2, 3, 4]) });
    const nx = Float64Array.from([1, 2, 3, 4]);
    spliceLine(line, nx, Float64Array.from([1, 0, 1, 0]), { from: 1, to: 4, at: 0 });
    line.update({ width: Float32Array.from([2, 3, 4, 5]) });
    const fresh = new LinePrimitive(context(), {
      x: nx,
      y: Float64Array.from([1, 0, 1, 0]),
      width: Float32Array.from([2, 3, 4, 5]),
    });
    expectSameStream(line, fresh);
  });
});

describe('zoomed far into long data (PERF-5)', () => {
  const T0 = Date.UTC(2025, 0, 1);
  /** 1 px per ms from late in the year on: far from the center of a year of data. */
  const DEEP = { scaleX: 1, scaleY: 1, offsetX: -(T0 + 27_648_000_321), offsetY: 0 };
  const BURST = [321, 421, 558].map((ms) => T0 + 27_648_000_000 + ms);
  const YEAR_X = [T0, ...BURST, T0 + 365 * 86_400_000];

  it('moves the origin into the view and redraws the points there exactly', () => {
    const line = new LinePrimitive(context(), { x: YEAR_X, y: [0, 1, 2, 3, 0] });
    const version = buffer(line, 'aA').version;
    line.setTransform(DEEP);
    expect(buffer(line, 'aA').version).toBe(version + 1);
    const { origin, head } = line.stream;
    const points = buffer(line, 'aA').array;
    const offset = (line.object.material.uniforms['uOffset']!.value as { x: number }).x;
    // One sentinel, then the year's first point.
    const px = [2, 3, 4].map((v) => points[(head + v) * 4]! + offset);
    expect(px).toEqual([0, 100, 237]);
    expect(origin[0]).toBe(-DEEP.offsetX);
    // A pan within reach uploads nothing.
    line.setTransform({ ...DEEP, offsetX: DEEP.offsetX - 500 });
    expect(buffer(line, 'aA').version).toBe(version + 1);
    line.dispose();
  });
});

describe('appendPolylines', () => {
  /** `n` two-point polylines with a color and width each; every 7th has a gap. */
  const segments = (n: number) => {
    const perVertex = (f: (k: number, end: number) => number) =>
      Array.from({ length: 2 * n }, (_, v) => f(v >> 1, v & 1));
    return {
      x: Float64Array.from(perVertex((k) => 1e6 + k)),
      y: Float64Array.from(perVertex((k, end) => (k % 7 === 6 && end ? NaN : k + end))),
      starts: Int32Array.from({ length: Math.max(0, n - 1) }, (_, k) => 2 * (k + 1)),
      color: Float32Array.from({ length: 8 * n }, (_, i) => ((i >> 3) % 5) / 5),
      width: Float32Array.from(perVertex((k) => 1 + (k % 3))),
    };
  };

  it('matches a full rebuild while uploading only the new polylines', () => {
    const line = new LinePrimitive(context(), segments(50));
    let n = 50;
    for (const count of [1, 3, 1, 40, 2, 200, 1]) {
      const { capacity } = line.stream;
      for (const name of ['aA', 'aWidth', 'aColorA']) buffer(line, name).clearUpdateRanges();
      appendPolylines(line, segments(n + count), 2 * n);
      n += count;
      const fresh = new LinePrimitive(context(), segments(n));
      expectSameStream(line, fresh);
      fresh.dispose();
      expect(line.stream.capacity).toBeGreaterThanOrEqual(capacity);
      // Two vertices and a sentinel per polyline.
      for (const [name, stride] of [
        ['aA', 4],
        ['aColorA', 4],
        ['aWidth', 1],
      ] as const) {
        expect(uploaded(line, name)).toBeGreaterThan(0);
        expect(uploaded(line, name)).toBeLessThanOrEqual(3 * count * stride);
      }
    }
    line.dispose();
  });

  it('keeps the upload of an append that was not drawn before the next one', () => {
    const line = new LinePrimitive(context(), segments(50));
    appendPolylines(line, segments(51), 100); // grows the buffers
    buffer(line, 'aA').clearUpdateRanges();
    appendPolylines(line, segments(52), 102);
    appendPolylines(line, segments(53), 104);
    expect(uploaded(line, 'aA')).toBe(2 * 3 * 4);
    line.dispose();
  });

  it('appends exactly after a zoom moved the origin', () => {
    const line = new LinePrimitive(context(), segments(50));
    const before = line.stream.origin[0];
    line.setTransform({ scaleX: 1e6, scaleY: 1, offsetX: -1e6 * (1e6 + 49), offsetY: 0 });
    expect(line.stream.origin[0]).not.toBe(before);
    appendPolylines(line, segments(51), 100);
    const { origin, head, vertexCount } = line.stream;
    // The last polyline's first vertex, before its second one and the sentinel.
    const at = (head + vertexCount - 3) * 4;
    expect(buffer(line, 'aA').array[at]).toBe(Math.fround(1e6 + 50 - origin[0]));
    line.dispose();
  });

  it('extends the phase of dashed lines', () => {
    const line = new LinePrimitive(context(), { ...segments(20), dash: 'dash' });
    appendPolylines(line, segments(25), 40);
    const fresh = new LinePrimitive(context(), { ...segments(25), dash: 'dash' });
    const { vertexCount } = fresh.stream;
    const phases = (l: LinePrimitive) =>
      Array.from((buffer(l, 'aDist').array as Float32Array).subarray(0, 2 * vertexCount));
    expect(phases(line)).toEqual(phases(fresh));
    expect(phases(line).some((v) => v > 0)).toBe(true);
    line.dispose();
    fresh.dispose();
  });

  it('rebuilds when the input does not fit the promise', () => {
    const changed = (n: number) => {
      const s = segments(n);
      return { ...s, y: s.y.map((v) => v + 1) };
    };
    const one: [number, number, number, number] = [1, 0, 0, 1];
    for (const [patch, retained] of [
      [changed(12), 18], // not the previous count
      [{ ...changed(12), starts: segments(12).starts.map((v) => v + 1) }, 20], // no start there
      [{ ...changed(12), color: one }, 20], // another color mode
      [changed(8), 20], // fewer
    ] as const) {
      const line = new LinePrimitive(context(), segments(10));
      appendPolylines(line, patch, retained);
      const fresh = new LinePrimitive(context(), patch);
      expectSameStream(line, fresh);
      line.dispose();
      fresh.dispose();
    }
  });
});
