import { describe, expect, it } from 'vitest';
import { evaluate, renderMarkdown, type Report } from './report.ts';
import type { RunResult } from './types.ts';

function sample(total: number): RunResult {
  return {
    example: 'field',
    renderer: 'hardware',
    canvas: { width: 640, height: 400, dpr: 1 },
    mountMs: total + 100,
    firstDrawMs: total - 1,
    generateMs: 100,
    finishMs: 1,
    heapMB: null,
    pan: null,
    zoom: null,
  };
}
function fixture(): Report {
  return {
    machine: {
      gpu: 'hardware',
      browser: 'test',
      os: 'test',
      cpu: 'test',
      memoryGB: 1,
      loadBefore: [0, 0, 0],
      loadAfter: [0, 0, 0],
      commit: 'test',
      date: '2026-10-12',
    },
    settings: { runs: 3, warmupMs: 0, durationMs: 0, dpr: 1, flags: [] },
    notes: [],
    scenarios: [
      {
        scenario: {
          example: 'field',
          label: 'field',
          drive: { kind: 'none' },
          targets: [
            { story: 'C2', goal: 'adds < 50 ms', metric: 'firstDraw', value: 50, baseline: 'tiny' },
          ],
        },
        runs: [sample(100), sample(110), sample(200)],
      },
      {
        scenario: { example: 'tiny', label: 'tiny', drive: { kind: 'none' }, targets: [] },
        runs: [sample(60), sample(65), sample(70)],
      },
    ],
  };
}
describe('GPU target reporting', () => {
  it('compares medians including queued GPU work and retains total/baseline evidence', () => {
    const report = fixture(),
      target = evaluate(report)[0]!;
    expect(target).toMatchObject({ measured: 45, met: true, unit: 'ms' });
    expect(target.basis).toContain('110.0 ms total − 65.0 ms tiny');
    expect(renderMarkdown(report)).toContain('110.0 ms total − 65.0 ms tiny');
    report.scenarios[0]!.runs = [sample(115)];
    expect(evaluate(report)[0]).toMatchObject({ measured: 50, met: false });
  });
  it('does not silently pass a relative target with a missing or empty baseline', () => {
    const report = fixture();
    report.scenarios.pop();
    expect(evaluate(report)[0]).toMatchObject({ measured: null, met: null });
    const empty = fixture();
    empty.scenarios[1]!.runs = [];
    expect(evaluate(empty)[0]).toMatchObject({ measured: null, met: null });
  });
  it('rejects mismatched canvases and timing that includes data generation', () => {
    for (const mismatch of ['width', 'height', 'dpr'] as const) {
      const report = fixture();
      report.scenarios[1]!.runs[0]!.canvas[mismatch]++;
      expect(evaluate(report)[0]).toMatchObject({ measured: null, met: null });
    }
    for (const index of [0, 1]) {
      const report = fixture();
      report.scenarios[index]!.runs[0]!.firstDrawMs = null;
      expect(evaluate(report)[0]).toMatchObject({ measured: null, met: null });
    }
  });
  it('keeps absolute targets unchanged and excludes separate diagnostic profiles', () => {
    const report = { ...fixture(), profiles: [{ result: { totalMs: 1 } }] };
    delete report.scenarios[0]!.scenario.targets[0]!.baseline;
    expect(evaluate(report)[0]).toMatchObject({ measured: 110, met: false });
    report.scenarios[0]!.runs[0]!.firstDrawMs = null;
    expect(evaluate(report)[0]!.basis).toContain('includes data generation');
  });
});
