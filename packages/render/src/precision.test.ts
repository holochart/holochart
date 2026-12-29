import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import {
  emulateShaderWorld,
  HIDDEN_POSITION as HIDDEN64,
  originInView,
  originNear,
  rtcAxisOrigin,
  rtcOffset,
} from './precision.ts';
import { IDENTITY_TRANSFORM } from './types.ts';
import { rtcEncodePositions } from './markers/encode-positions.ts';

const HIDDEN_POSITION = Math.fround(HIDDEN64);

describe('RTC origin', () => {
  it('is the center of the finite range', () => {
    expect(rtcAxisOrigin([1, 5, NaN, 3], 4)).toBe(3);
    expect(rtcAxisOrigin([NaN, Infinity, -Infinity], 3)).toBe(0);
    expect(rtcAxisOrigin(null, 3)).toBe(0);
    expect(rtcAxisOrigin([10, 20, 1000], 2)).toBe(15);
  });
});

describe('RTC encoding', () => {
  it('subtracts the origin and hides non-finite points', () => {
    const out = new Float32Array(9);
    rtcEncodePositions(out, 0, 3, 0, [10, 20, 0], [11, NaN, 9], [22, 1, 18], null);
    expect([...out]).toEqual([
      1,
      2,
      0,
      HIDDEN_POSITION,
      HIDDEN_POSITION,
      HIDDEN_POSITION,
      -1,
      -2,
      0,
    ]);
  });

  it('hides items past the end of a source array and honors source offsets', () => {
    const out = new Float32Array(9);
    rtcEncodePositions(out, 1, 3, 1, [0, 0, 0], [5], [6], [7]);
    expect([...out.subarray(3)]).toEqual([
      5,
      6,
      7,
      HIDDEN_POSITION,
      HIDDEN_POSITION,
      HIDDEN_POSITION,
    ]);
  });
});

describe('precision (E16.4)', () => {
  // 2026-06-01T00:00:00Z in ms, one sample per ms for an hour.
  const T0 = Date.UTC(2026, 5, 1);
  const HOUR = 3_600_000;

  /** Pixel positions for a 1-second window [w0, w0 + 1000) mapped onto 1000 px. */
  function project(
    t: number,
    w0: number,
    origin: number,
  ): { exact: number; rtc: number; naive: number } {
    const scale = 1000 / 1000; // px per ms
    const offset = -w0 * scale;
    const exact = t * scale + offset;
    const rtc = emulateShaderWorld(
      Math.fround(t - origin),
      scale,
      rtcOffset(offset, origin, scale),
    );
    const naive = emulateShaderWorld(Math.fround(t), scale, offset);
    return { exact, rtc, naive };
  }

  it('renders ms timestamps in 2026 zoomed to a 1 s window exactly (sub-pixel)', () => {
    const origin = rtcAxisOrigin([T0, T0 + HOUR], 2);
    for (const w0 of [T0, T0 + HOUR / 2, T0 + HOUR - 1000]) {
      for (let k = 0; k <= 1000; k += 7) {
        const { exact, rtc } = project(w0 + k, w0, origin);
        expect(Math.abs(rtc - exact)).toBeLessThan(0.25);
      }
      // Adjacent milliseconds stay 1 px apart.
      const a = project(w0 + 500, w0, origin).rtc;
      const b = project(w0 + 501, w0, origin).rtc;
      expect(b - a).toBeCloseTo(1, 1);
    }
  });

  it('would fail without RTC (documents why it exists)', () => {
    const { exact, naive } = project(T0 + 1234, T0 + 1000, 0);
    // float32 cannot even represent individual ms at 1.78e12 (ulp = 131072 ms).
    expect(Math.abs(naive - exact)).toBeGreaterThan(100);
  });

  it('keeps sub-pixel error for random windows over a one-hour series', () => {
    const origin = rtcAxisOrigin([T0, T0 + HOUR], 2);
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: HOUR - 1000 }),
        fc.integer({ min: 0, max: 1000 }),
        (start, k) => {
          const w0 = T0 + start;
          const { exact, rtc } = project(w0 + k, w0, origin);
          return Math.abs(rtc - exact) < 0.25;
        },
      ),
    );
  });
});

describe('originNear', () => {
  const home: [number, number, number] = [0, 0, 0];
  const view = (x: number, y: number) => ({ scaleX: 1, offsetX: -x, scaleY: 1, offsetY: -y });

  it('leaves home for a distant view, stays while near it, and comes back axis by axis', () => {
    expect(originNear(home, home, view(1000, 0))).toBe(home);
    const there = originNear(home, home, view(1e9, 2e9));
    expect(there).toEqual([1e9, 2e9, 0]);
    expect(originNear(home, there, view(1e9 + 500, 2e9))).toEqual(there);
    expect(originNear(home, there, view(1e9, 10))).toEqual([1e9, 0, 0]);
    expect(originNear(home, there, view(5, 10))).toBe(home);
  });
});

describe('originInView', () => {
  const T0 = Date.UTC(2025, 0, 1);
  const YEAR = 365 * 86_400_000;
  /** `width` ms from `start` on 1000 px. */
  const view = (start: number, width: number) => ({
    scaleX: 1000 / width,
    offsetX: (-start * 1000) / width,
    scaleY: 1,
    offsetY: 0,
  });

  it('keeps the origin while it is near enough to the view', () => {
    const origin: [number, number, number] = [T0 + YEAR / 2, 5, 0];
    expect(originInView(origin, view(T0, YEAR))).toBe(origin);
    expect(originInView(origin, view(T0, YEAR / 100))).toBe(origin);
    expect(originInView([NaN, 0, 0], view(T0, 1000))).toEqual([NaN, 0, 0]);
  });

  it('leaves a primitive without a transform alone', () => {
    const origin: [number, number, number] = [T0, 0, 0];
    expect(originInView(origin, IDENTITY_TRANSFORM)).toBe(origin);
  });

  it('moves only the distant axes, once', () => {
    const t = view(T0, 1000);
    const moved = originInView([T0 + YEAR / 2, 5, 0], t);
    expect(moved[0]).toBeCloseTo(T0, 2);
    expect(moved.slice(1)).toEqual([5, 0]);
    expect(originInView(moved, t)).toBe(moved);
  });

  it('is not thrown off by one enormous value', () => {
    const t = { scaleX: 100, offsetX: -200, scaleY: 100, offsetY: -200 };
    expect(originInView([-5e99, 5e11, 0], t)).toEqual([2, 2, 0]);
  });

  it('draws any window of a year, down to 10 ms, within a tenth of a pixel', () => {
    fc.assert(
      fc.property(
        fc.integer({ min: 0, max: YEAR }),
        fc.double({ min: 1, max: Math.log10(YEAR), noNaN: true }),
        fc.double({ min: 0, max: 1, noNaN: true }),
        (start, digits, at) => {
          const width = 10 ** digits;
          const t = view(T0 + start, width);
          const [origin] = originInView([T0 + YEAR / 2, 0, 0], t);
          const x = T0 + start + at * width;
          const offset = rtcOffset(t.offsetX, origin, t.scaleX);
          const px = emulateShaderWorld(x - origin, t.scaleX, offset);
          return Math.abs(px - ((x - T0 - start) * 1000) / width) < 0.1;
        },
      ),
    );
  });
});
