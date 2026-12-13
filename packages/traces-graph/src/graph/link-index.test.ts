import { describe, expect, it, vi } from 'vitest';
import { buildLinkGeometry, distanceToLink, type LinkGeometry } from './geometry.ts';
import {
  buildLinkIndex,
  expandLinkIndex,
  linkIndexOf,
  retainLinkIndex,
  useLinkIndex,
} from './link-index.ts';
import { prepareLinkIndexSteps } from './link-index-build.ts';
import { createLinkIndexHost, graphLinkIndexInWorker } from '../worker/link-index-client.ts';

/** A seeded generator of numbers in [0, 1). */
function random(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** The geometry of a random graph: straight links, curved ones, or links with long routes. */
function geometryOf(
  nodes: number,
  links: number,
  seed: number,
  shape: 'straight' | 'curved' | 'local' = 'straight',
  scale: readonly [number, number] = [1, 1],
): LinkGeometry {
  const next = random(seed);
  const x = Float64Array.from({ length: nodes }, () => next() * 1000);
  const y = Float64Array.from({ length: nodes }, () => next() * 600);
  const source = new Int32Array(links);
  const target = new Int32Array(links);
  for (let k = 0; k < links; k++) {
    const a = Math.floor(next() * nodes);
    // Local links join nodes that are close in index and, here, anywhere in space: sort first.
    const b =
      shape === 'local'
        ? Math.min(nodes - 1, a + 1 + Math.floor(next() * 3))
        : Math.floor(next() * nodes);
    source[k] = a;
    target[k] = b === a ? (a + 1) % nodes : b;
  }
  if (shape === 'local') {
    // Nodes along a path that wanders: neighbours in index are neighbours in space.
    for (let i = 1; i < nodes; i++) {
      x[i] = Math.min(1000, Math.max(0, x[i - 1]! + (next() - 0.5) * 30));
      y[i] = Math.min(600, Math.max(0, y[i - 1]! + (next() - 0.5) * 30));
    }
  }
  return buildLinkGeometry({
    x,
    y,
    hidden: new Uint8Array(nodes),
    source,
    target,
    halfWidth: new Float64Array(nodes).fill(4),
    halfHeight: new Float64Array(nodes).fill(4),
    box: false,
    curve: new Float32Array(links).fill(shape === 'curved' ? 0.25 : 0),
    loop: new Int32Array(links).fill(-1),
    arrowEnd: false,
    arrowStart: false,
    arrowSize: new Float32Array(links),
    scaleX: scale[0],
    scaleY: scale[1],
  });
}

/** The links within `reach` px of a point by measuring every one (the scan the index replaces). */
function scan(
  geometry: LinkGeometry,
  px: number,
  py: number,
  reach: number,
  transform: { scaleX: number; scaleY: number; offsetX: number; offsetY: number },
): { within: number[]; best: number; distance: number } {
  const links = geometry.offsets.length - 1;
  const within: number[] = [];
  let best = -1;
  let distance = Infinity;
  for (let k = 0; k < links; k++) {
    const d2 = distanceToLink(geometry, k, px, py, transform);
    if (d2 > reach * reach) continue;
    within.push(k);
    const d = Math.sqrt(d2);
    if (d < distance || (d === distance && k > best)) {
      distance = d;
      best = k;
    }
  }
  return { within, best, distance };
}

const CASES = [
  ['a hairball of long links', 300, 4000, 'straight', [1, 1]],
  ['short links', 3000, 6000, 'local', [1, 1]],
  ['curved links', 400, 1500, 'curved', [1, 1]],
  ['axes of very different scales', 500, 2500, 'straight', [0.02, 37]],
  ['a reversed axis', 500, 2500, 'straight', [-2, 1.5]],
] as const;

describe('buildLinkIndex', () => {
  it('finds curved links after every vertex moves on a frame with a reversed axis', () => {
    const reference = geometryOf(400, 1500, 6, 'curved', [-2, 1.5]);
    const moving = {
      ...reference,
      x: reference.x.map((x, i) => x + 3 * Math.sin(i)),
      y: reference.y.map((y, i) => y + 4 * Math.cos(i)),
    };
    const transform = { scaleX: -2, scaleY: 1.5, offsetX: 13, offsetY: -4 };
    const reach = 7;
    const rx = reach / Math.abs(transform.scaleX),
      ry = reach / Math.abs(transform.scaleY);
    const grid = expandLinkIndex(reference, moving, buildLinkIndex(reference), rx, ry);
    expect(grid).toBeDefined();
    const next = random(12);
    let hits = 0;
    for (let i = 0; i < 80; i++) {
      const k = Math.floor(next() * moving.x.length);
      const x = moving.x[k]! + next(),
        y = moving.y[k]! + next();
      const px = x * transform.scaleX + transform.offsetX;
      const py = y * transform.scaleY + transform.offsetY;
      const exact = scan(moving, px, py, reach, transform);
      const candidates = new Set(grid!.near(x, y, rx, ry));
      expect(exact.within.every((link) => candidates.has(link))).toBe(true);
      hits += exact.within.length;
    }
    expect(hits).toBeGreaterThan(80);
  });

  it('rejects a reference when path boundaries or a gap change', () => {
    const reference = {
      x: Float64Array.of(0, 1, 2, 3, 4),
      y: Float64Array.of(0, NaN, 0, 0, 0),
      offsets: Uint32Array.of(0, 3, 5),
    };
    const index = buildLinkIndex(reference);
    expect(
      expandLinkIndex(reference, { ...reference, offsets: Uint32Array.of(0, 2, 5) }, index, 1, 1),
    ).toBeUndefined();
    expect(
      expandLinkIndex(reference, { ...reference, y: new Float64Array(5) }, index, 1, 1),
    ).toBeUndefined();
  });

  it('rebuilds the grid when too many links changed', () => {
    const baseline = geometryOf(1500, 2000, 2, 'local');
    const originalQuery = vi.spyOn(linkIndexOf(baseline), 'near');
    const next = { ...baseline, x: baseline.x.map((x) => x + 1200) };
    retainLinkIndex(
      baseline,
      next,
      Array.from({ length: 129 }, (_, i) => i),
    );
    const expected = buildLinkIndex(next).near(1250, 300, 10, 10);
    expect(linkIndexOf(next).near(1250, 300, 10, 10)).toEqual(expected);
    expect(originalQuery).not.toHaveBeenCalled();
  });

  it('yields within a single long route, and adopts a transferable grid in sliced fallback', async () => {
    const x = Float64Array.from({ length: 12_000 }, (_, i) => i);
    const y = Float64Array.from(x, (i) => i % 17);
    const geometry = { x, y, offsets: new Uint32Array([0, x.length]) };
    const steps = prepareLinkIndexSteps(geometry);
    let yields = 0;
    for (const _ of steps) yields++;
    expect(yields).toBeGreaterThan(5);
    const worker = createLinkIndexHost(undefined, () => {
      throw new Error('worker blocked in this test');
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    try {
      const grid = await graphLinkIndexInWorker(geometry, new AbortController().signal, worker);
      expect(worker.thread).toBe('main');
      expect(x.byteLength).toBe(96_000);
      const adopted = useLinkIndex(structuredClone(grid), 1);
      expect([...adopted.near(4800, 4800 % 17, 1, 1)]).toEqual([0]);
      expect(adopted.near(-500, 0, 1, 1)).toHaveLength(0);

      const abort = new AbortController();
      const pending = graphLinkIndexInWorker(geometry, abort.signal, worker);
      abort.abort();
      await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
      expect(worker.pending).toBe(0);
    } finally {
      worker.dispose();
      warn.mockRestore();
    }
  });

  for (const [name, nodes, links, shape, scale] of CASES) {
    it(`finds every link within reach of a point, as measuring each does: ${name}`, () => {
      const geometry = geometryOf(nodes, links, 7, shape, scale);
      const index = buildLinkIndex(geometry);
      const transform = { scaleX: scale[0], scaleY: scale[1], offsetX: 13, offsetY: -4 };
      const next = random(99);
      let hits = 0;
      for (let q = 0; q < 400; q++) {
        // In linear coordinates anywhere in the box, and a little outside.
        const xl = (next() * 1.1 - 0.05) * 1000;
        const yl = (next() * 1.1 - 0.05) * 600;
        const px = xl * transform.scaleX + transform.offsetX;
        const py = yl * transform.scaleY + transform.offsetY;
        const reach = 2 + next() * 10;
        const expected = scan(geometry, px, py, reach, transform);
        const near = index.near(
          xl,
          yl,
          reach / Math.abs(transform.scaleX),
          reach / Math.abs(transform.scaleY),
        );
        const candidates = new Set(near);
        // Each link once.
        expect(candidates.size).toBe(near.length);
        for (const k of expected.within) expect(candidates.has(k)).toBe(true);
        // And so the nearest link among the candidates is the nearest link.
        let best = -1;
        let distance = Infinity;
        for (const k of near) {
          const d2 = distanceToLink(geometry, k, px, py, transform);
          if (d2 > reach * reach) continue;
          const d = Math.sqrt(d2);
          if (d < distance || (d === distance && k > best)) {
            distance = d;
            best = k;
          }
        }
        expect(best).toBe(expected.best);
        if (expected.best >= 0) hits++;
      }
      // The queries were not all misses.
      expect(hits).toBeGreaterThan(20);
    });
  }

  it('looks at a small share of the links of a graph of short links', () => {
    const geometry = geometryOf(5000, 10_000, 3, 'local');
    const index = buildLinkIndex(geometry);
    let looked = 0;
    const next = random(5);
    for (let q = 0; q < 200; q++) looked += index.near(next() * 1000, next() * 600, 6, 6).length;
    // On average well under a hundredth of the links.
    expect(looked / 200).toBeLessThan(100);
  });

  it('keeps the entries of a hairball in proportion to its links', () => {
    const geometry = geometryOf(300, 20_000, 11);
    const index = buildLinkIndex(geometry);
    // A long link is in a few cells, not in hundreds.
    expect(index.entries / 20_000).toBeLessThan(40);
    expect(index.columns * index.rows).toBeGreaterThan(1);
  });

  it('answers nothing for a geometry without segments, and for a point far outside', () => {
    const empty = buildLinkIndex(geometryOf(10, 0, 1));
    expect(empty.near(0, 0, 100, 100)).toHaveLength(0);
    const index = buildLinkIndex(geometryOf(50, 200, 1));
    expect(index.near(5000, 5000, 5, 5)).toHaveLength(0);
    expect(index.near(-500, 300, 5, 5)).toHaveLength(0);
  });

  it('skips links that are not drawn', () => {
    const nodes = 20;
    const hidden = new Uint8Array(nodes);
    hidden[0] = 1;
    const geometry = buildLinkGeometry({
      x: Float64Array.from({ length: nodes }, (_, i) => i * 10),
      y: new Float64Array(nodes),
      hidden,
      source: Int32Array.from({ length: nodes - 1 }, (_, i) => i),
      target: Int32Array.from({ length: nodes - 1 }, (_, i) => i + 1),
      halfWidth: new Float64Array(nodes).fill(2),
      halfHeight: new Float64Array(nodes).fill(2),
      box: false,
      curve: new Float32Array(nodes - 1),
      loop: new Int32Array(nodes - 1).fill(-1),
      arrowEnd: false,
      arrowStart: false,
      arrowSize: new Float32Array(nodes - 1),
      scaleX: 1,
      scaleY: 1,
    });
    const index = buildLinkIndex(geometry);
    // Link 0 has a hidden end: over where it would be, only link 1 is near (it starts at x = 10).
    expect(Array.from(index.near(5, 0, 2, 2))).not.toContain(0);
    expect(Array.from(index.near(15, 0, 2, 2))).toContain(1);
  });
});
