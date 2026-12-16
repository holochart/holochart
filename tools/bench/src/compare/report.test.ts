import { describe, expect, it } from 'vitest';
import { behind, median, renderMarkdown, summarize, type CompareReport } from './report.ts';
import type { RunResult } from './types.ts';

const frames = (fps: number) => ({
  frames: 60,
  durationMs: 1000,
  fps,
  frameMs: { mean: 1000 / fps, p50: 1000 / fps, p95: 1000 / fps, max: 1000 / fps },
  longFrames: 0,
});

function run(firstDrawMs: number, fps: number, heapMB = 10): RunResult {
  return {
    mount: { generateMs: 1, firstDrawMs, heapMB, contextsLost: 0, webglCanvases: 1 },
    drag: frames(fps),
    dragSettleMs: 10,
    wheel: frames(fps),
    wheelSettleMs: 10,
    stream: null,
    fetched: [{ path: '/holochart/holochart.iife.min.js', bytes: 1000 }],
  };
}

function fixture(): CompareReport {
  return {
    machine: {
      gpu: 'gpu',
      browser: 'browser',
      os: 'os',
      cpu: 'cpu',
      memoryGB: 1,
      loadBefore: [0, 0, 0],
      loadAfter: [0, 0, 0],
      commit: 'abc',
      holochartBuild: 'build',
      date: '2026-12-06',
    },
    settings: { runs: 3, dragMs: 3000, wheelMs: 2000, streamMs: 5000, flags: [] },
    versions: { holochart: '1', plotly: '2' } as CompareReport['versions'],
    transfer: [
      {
        library: 'holochart',
        dimension: '2D',
        files: [{ path: '/holochart/holochart.iife.min.js', bytes: 1000, gzip: 400, brotli: 300 }],
      },
    ],
    notes: ['A note.'],
    scenarios: [
      {
        id: 'scatter-10k',
        title: 'Scatter',
        libraries: [
          { library: 'holochart', runs: [run(300, 60), run(200, 60), run(250, 60)] },
          { library: 'plotly', runs: [run(100, 30), run(120, 30), { error: 'boom' }] },
        ],
        skipped: { 'd3-svg': 'Too big.' },
      },
    ],
  };
}

describe('comparison report', () => {
  it('shows median within-run GPU memory changes and omits unused regions', () => {
    const first = run(250, 60);
    const second = run(250, 60);
    const third = run(250, 60);
    const mib = 2 ** 20;
    first.gpuMemory = {
      vram: { beforeBytes: 30 * mib, firstDrawBytes: 50 * mib },
      cpu: { beforeBytes: 0, firstDrawBytes: 0 },
    };
    second.gpuMemory = { vram: { beforeBytes: 10 * mib, firstDrawBytes: 30 * mib } };
    third.gpuMemory = { vram: { beforeBytes: 40 * mib, firstDrawBytes: 35 * mib } };
    const report = fixture();
    report.scenarios[0]!.libraries[0]!.runs = [first, second, third];
    const markdown = renderMarkdown(report);
    expect(markdown).toContain('| Holochart | vram | 30.00 MiB | 35.00 MiB | 20.00 MiB |');
    expect(markdown).not.toContain('| Holochart | cpu |');
  });

  it('medians ignore missing values and average the middle pair', () => {
    expect(median([3, null, 1, 2])).toBe(2);
    expect(median([4, 1, 3, 2])).toBe(2.5);
    expect(median([null, undefined, NaN])).toBeNull();
  });

  it('summarizes successful runs and counts failures', () => {
    const s = summarize(fixture().scenarios[0]!.libraries[1]!.runs);
    expect(s).toMatchObject({ ok: 2, failed: 1, error: 'boom', firstDrawMs: 110, dragFps: 30 });
  });

  it('lists where Holochart is behind, and only past the thresholds', () => {
    const lines = behind(fixture());
    expect(lines).toEqual(['Scatter, first draw: Holochart 250 ms, plotly.js 110 ms.']);
    // Faster frames for Holochart are not listed; a smaller first-draw gap is within the noise.
    const close = fixture();
    close.scenarios[0]!.libraries[1]!.runs = [run(240, 30)];
    expect(behind(close)).toEqual([]);
  });

  it('renders the losses, the skipped libraries and the failures', () => {
    const md = renderMarkdown(fixture());
    expect(md).toContain('## Where Holochart is behind');
    expect(md).toContain('- Scatter, first draw: Holochart 250 ms, plotly.js 110 ms.');
    expect(md).toContain('Not run: d3 (SVG). Too big.');
    expect(md).toContain('| plotly.js (1 of 3 runs failed) | 110 ms | 30.0 fps');
    expect(md).toContain('| Holochart | 2D | `holochart.iife.min.js` | 1 kB | 0 kB | 0 kB |');
    expect(md).toContain('> **Note:** A note.');
  });

  it('records the stream duration and sample count while accepting older run results', () => {
    const report = fixture();
    const sample = run(300, 60);
    const old = run(300, 60);
    const appendMs = { mean: 1, p50: 1, p95: 1, max: 1 };
    sample.stream = { frames: frames(50), appendMs, samples: 60_000 };
    old.stream = { frames: frames(50), appendMs };
    report.scenarios.push({
      id: 'stream-1k-60s',
      title: 'Sustained stream',
      streamMs: 60_000,
      libraries: [{ library: 'holochart', runs: [sample, old] }],
      skipped: {},
    });
    expect(renderMarkdown(report)).toContain('Requested duration is 60 s.');
    expect(renderMarkdown(report)).toContain('| 50.0 fps | 60000 |');
  });

  it('reports hover latency alongside the number of probes answered', () => {
    const report = fixture();
    const measured = run(300, 60);
    measured.hover = { samplesMs: [2, 4], attempts: 2, firstResponseMs: 497.2 };
    const missed = run(300, 60);
    missed.hover = { samplesMs: [], attempts: 1 };
    report.scenarios[0]!.libraries[0]!.runs = [measured, missed];
    const md = renderMarkdown(report);
    expect(md).toContain('| Holochart | 3.0 ms | 2 / 3 | 497.20 ms |');
    expect(md).not.toContain('| plotly.js | – | 0 / 0 |');
  });
});
