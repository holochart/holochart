import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import type { MockResult } from './report.ts';

export const PIXEL_THRESHOLD = 0.1;
export const DIFFERENT_PIXEL_LIMIT = 0.02;

/** How far (in px) a mark may be from its counterpart in the other picture. */
export const MARK_DISTANCE = 3;
/** Largest difference of a color channel (0 to 255) between matching marks. */
export const MARK_COLOR_TOLERANCE = 48;
/** Smallest difference of a color channel from the background that counts as a mark. */
const MARK_CONTRAST = 16;
/** Share of matching marks from which two charts count as the same picture. */
export const SAME_PICTURE = 0.9;

export interface VisualScore {
  width: number;
  height: number;
  /** Share of both pictures' marks found in the other one (see `markAgreement`). */
  agreement: number;
  differentPixels: number;
  ratio: number;
}

type Pixels = Pick<PNG, 'data' | 'width' | 'height'>;

function channelDistance(a: Uint8Array, i: number, b: Uint8Array, j: number): number {
  return Math.max(
    Math.abs(a[i]! - b[j]!),
    Math.abs(a[i + 1]! - b[j + 1]!),
    Math.abs(a[i + 2]! - b[j + 2]!),
  );
}

/** The most common color, as three channels. */
function background({ data }: Pixels): Uint8Array {
  const counts = new Map<number, number>();
  let best = 0;
  let most = 0;
  for (let i = 0; i < data.length; i += 4) {
    const color = (data[i]! << 16) | (data[i + 1]! << 8) | data[i + 2]!;
    const count = (counts.get(color) ?? 0) + 1;
    counts.set(color, count);
    if (count > most) [best, most] = [color, count];
  }
  return Uint8Array.of(best >> 16, (best >> 8) & 255, best & 255);
}

/** Counts the marks of `from`, and those with a similar color nearby in `to`. */
function matchMarks(from: Pixels, to: Pixels, bg: Uint8Array): { marks: number; matched: number } {
  const { width, height } = from;
  let marks = 0;
  let matched = 0;
  const near = (x: number, y: number, i: number): boolean => {
    if (channelDistance(from.data, i, to.data, i) <= MARK_COLOR_TOLERANCE) {
      // A faint mark is also close to the background, so its counterpart must be a mark.
      if (channelDistance(to.data, i, bg, 0) > MARK_CONTRAST) return true;
    }
    for (let v = Math.max(0, y - MARK_DISTANCE); v <= Math.min(height - 1, y + MARK_DISTANCE); v++)
      for (
        let u = Math.max(0, x - MARK_DISTANCE);
        u <= Math.min(width - 1, x + MARK_DISTANCE);
        u++
      ) {
        const j = 4 * (v * width + u);
        if (
          channelDistance(from.data, i, to.data, j) <= MARK_COLOR_TOLERANCE &&
          channelDistance(to.data, j, bg, 0) > MARK_CONTRAST
        )
          return true;
      }
    return false;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = 4 * (y * width + x);
      if (channelDistance(from.data, i, bg, 0) <= MARK_CONTRAST) continue;
      marks++;
      if (near(x, y, i)) matched++;
    }
  return { marks, matched };
}

/**
 * The share of marks (pixels unlike the reference's background) that have a mark of a similar
 * color within `MARK_DISTANCE` in the other picture, counted both ways. Empty space doesn't
 * count, so a missing trace lowers the score however small the chart's marks are.
 */
export function markAgreement(actual: Pixels, reference: Pixels): number {
  const bg = background(reference);
  const there = matchMarks(reference, actual, bg);
  const back = matchMarks(actual, reference, bg);
  const marks = there.marks + back.marks;
  return marks === 0 ? 1 : (there.matched + back.matched) / marks;
}

export function scoreImages(actual: Buffer, reference: Buffer): VisualScore {
  const a = PNG.sync.read(actual);
  const b = PNG.sync.read(reference);
  const { width, height } = a;
  if (width !== b.width || height !== b.height)
    throw new Error(`Chart sizes differ (${width}×${height} versus ${b.width}×${b.height})`);
  const differentPixels = pixelmatch(a.data, b.data, undefined, width, height, {
    threshold: PIXEL_THRESHOLD,
  });
  return {
    width,
    height,
    agreement: markAgreement(a, b),
    differentPixels,
    ratio: differentPixels / (width * height),
  };
}

function median(sorted: readonly number[]): number {
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

const percent = (share: number): string => `${(100 * share).toFixed(1)}%`;

function row(name: string, results: readonly MockResult[]): string {
  const scores = results
    .flatMap(({ visual }) => (visual ? [visual.agreement] : []))
    .sort((a, b) => a - b);
  const n = scores.length;
  const same = scores.filter((score) => score >= SAME_PICTURE).length;
  return `| ${name} | ${results.length} | ${n} | ${same} | ${n ? percent(same / n) : '–'} | ${n ? percent(median(scores)) : '–'} |`;
}

export function visualSummary(results: readonly MockResult[], plotlyVersion: string): string {
  const byTrace = new Map<string, MockResult[]>();
  for (const result of results) {
    for (const type of new Set(result.traceTypes ?? [])) {
      const matching = byTrace.get(type) ?? [];
      matching.push(result);
      byTrace.set(type, matching);
    }
  }
  const compared = results.flatMap(({ visual }) => visual ?? []);
  const close = compared.filter(({ ratio }) => ratio <= DIFFERENT_PIXEL_LIMIT).length;
  return [
    `## Visual comparison with Plotly.js ${plotlyVersion}`,
    '',
    "A figure without a template is drawn with `template: 'none'`, Plotly's own look, in Holochart.",
    `The score is the share of marks (pixels unlike the background) in both pictures that have a mark of a similar color within ${MARK_DISTANCE} px in the other one.`,
    `From ${100 * SAME_PICTURE}% on, two charts count as the same picture. Rates are shares of the compared mocks.`,
    'A mock counts once for every trace type it contains, with the score of the whole figure.',
    'Mocks with unsupported trace types, render errors, different sizes or a failed reference are not compared.',
    `By the stricter pixel count, ${close} of ${compared.length} compared mocks differ in at most ${100 * DIFFERENT_PIXEL_LIMIT}% of all pixels.`,
    '',
    '| Trace type | Mocks | Compared | Same picture | Rate | Median score |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    row('All mocks', results),
    ...[...byTrace.keys()].sort().map((type) => row(`\`${type}\``, byTrace.get(type)!)),
    '',
  ].join('\n');
}
