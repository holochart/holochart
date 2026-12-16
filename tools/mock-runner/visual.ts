import pixelmatch from 'pixelmatch';
import { PNG } from 'pngjs';
import type { MockResult } from './report.ts';

export const PIXEL_THRESHOLD = 0.1;
export const DIFFERENT_PIXEL_LIMIT = 0.02;

export interface VisualScore {
  width: number;
  height: number;
  differentPixels: number;
  ratio: number;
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
  return { width, height, differentPixels, ratio: differentPixels / (width * height) };
}

function row(name: string, results: readonly MockResult[]): string {
  const scored = results.filter((result) => result.visual !== undefined);
  const passed = scored.filter((result) => result.visual!.ratio <= DIFFERENT_PIXEL_LIMIT).length;
  const rate = ((100 * passed) / results.length).toFixed(1);
  return `| ${name} | ${results.length} | ${passed} | ${scored.length - passed} | ${results.length - scored.length} | ${rate}% |`;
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
  return [
    `## Visual compatibility with Plotly.js ${plotlyVersion}`,
    '',
    `Passes have at most ${100 * DIFFERENT_PIXEL_LIMIT}% differing chart pixels in a first-frame comparison.`,
    `Pixelmatch uses a ${PIXEL_THRESHOLD} per-pixel color threshold and excludes detected antialiasing.`,
    'A mock counts once for every trace type it contains. Mixed-trace scores describe the whole figure.',
    'Unscored cases include unsupported traces, render errors, dimension mismatches and capture errors.',
    '',
    '| Trace type | Mocks | Within tolerance | Over tolerance | Unscored | Pass rate |',
    '| --- | ---: | ---: | ---: | ---: | ---: |',
    row('All mocks', results),
    ...[...byTrace.keys()].sort().map((type) => row(`\`${type}\``, byTrace.get(type)!)),
    '',
  ].join('\n');
}
