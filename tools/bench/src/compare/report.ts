/**
 * Medians, the "where Holochart is behind" list, and the Markdown page of the comparison
 * benchmark (`cli.ts`). Pure functions of the report object, so they are unit-tested
 * (`report.test.ts`) and the page can be regenerated from the JSON alone.
 */
import { LIBRARY_LABELS } from './scenarios.ts';
import type { LibraryId, RunFailure, RunResult } from './types.ts';

export interface Machine {
  gpu: string;
  browser: string;
  os: string;
  cpu: string;
  memoryGB: number;
  loadBefore: number[];
  loadAfter: number[];
  commit: string;
  holochartBuild: string;
  date: string;
}

export interface TransferRow {
  library: LibraryId;
  dimension: '2D' | '3D';
  files: { path: string; bytes: number; gzip: number; brotli: number }[];
}

export interface LibraryRuns {
  library: LibraryId;
  runs: (RunResult | RunFailure)[];
}

export interface ScenarioReport {
  id: string;
  title: string;
  libraries: LibraryRuns[];
  skipped: Partial<Record<LibraryId, string>>;
  /** Requested stream duration, including any scenario or command-line override. */
  streamMs?: number;
}

export interface CompareReport {
  machine: Machine;
  settings: { runs: number; dragMs: number; wheelMs: number; streamMs: number; flags: string[] };
  versions: Record<LibraryId, string>;
  transfer: TransferRow[];
  notes: string[];
  scenarios: ScenarioReport[];
}

/** Medians over a library's successful runs of one scenario. `null` where not measured. */
export interface Summary {
  ok: number;
  failed: number;
  error: string | null;
  firstDrawMs: number | null;
  heapMB: number | null;
  contextsLost: number | null;
  dragFps: number | null;
  dragP95Ms: number | null;
  dragSettleMs: number | null;
  wheelFps: number | null;
  wheelSettleMs: number | null;
  hoverMs: number | null;
  streamFps: number | null;
  streamSamples: number | null;
  appendMs: number | null;
  scrollFps: number | null;
  scrollP95Ms: number | null;
}

export function isFailure(run: RunResult | RunFailure): run is RunFailure {
  return 'error' in run;
}

export function median(values: readonly (number | null | undefined)[]): number | null {
  const nums = values.filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (nums.length === 0) return null;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? (sorted[mid] as number)
    : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
}

export function summarize(runs: readonly (RunResult | RunFailure)[]): Summary {
  const ok = runs.filter((r): r is RunResult => !isFailure(r));
  const failures = runs.filter(isFailure);
  return {
    ok: ok.length,
    failed: failures.length,
    error: failures[0]?.error ?? null,
    firstDrawMs: median(ok.map((r) => r.mount.firstDrawMs)),
    heapMB: median(ok.map((r) => r.mount.heapMB)),
    contextsLost: median(ok.map((r) => r.mount.contextsLost)),
    dragFps: median(ok.map((r) => r.drag?.fps)),
    dragP95Ms: median(ok.map((r) => r.drag?.frameMs.p95)),
    dragSettleMs: median(ok.map((r) => r.dragSettleMs)),
    wheelFps: median(ok.map((r) => r.wheel?.fps)),
    wheelSettleMs: median(ok.map((r) => r.wheelSettleMs)),
    hoverMs: median(ok.map((r) => median(r.hover?.samplesMs ?? []))),
    streamFps: median(ok.map((r) => r.stream?.frames.fps)),
    streamSamples: median(ok.map((r) => r.stream?.samples)),
    appendMs: median(ok.map((r) => r.stream?.appendMs.p50)),
    scrollFps: median(ok.map((r) => r.scroll?.fps)),
    scrollP95Ms: median(ok.map((r) => r.scroll?.frameMs.p95)),
  };
}

type Direction = 'lower' | 'higher';

interface Metric {
  key: keyof Summary;
  label: string;
  better: Direction;
  unit: string;
  /** Holochart counts as behind only past this ratio and this absolute gap. */
  ratio: number;
  gap: number;
}

const METRICS: readonly Metric[] = [
  { key: 'firstDrawMs', label: 'first draw', better: 'lower', unit: 'ms', ratio: 1.1, gap: 20 },
  { key: 'dragFps', label: 'drag fps', better: 'higher', unit: 'fps', ratio: 1.05, gap: 3 },
  {
    key: 'dragSettleMs',
    label: 'settle after drag',
    better: 'lower',
    unit: 'ms',
    ratio: 1.1,
    gap: 30,
  },
  { key: 'wheelFps', label: 'wheel-zoom fps', better: 'higher', unit: 'fps', ratio: 1.05, gap: 3 },
  { key: 'hoverMs', label: 'hover event latency', better: 'lower', unit: 'ms', ratio: 1.1, gap: 1 },
  {
    key: 'wheelSettleMs',
    label: 'settle after wheel',
    better: 'lower',
    unit: 'ms',
    ratio: 1.1,
    gap: 30,
  },
  { key: 'heapMB', label: 'JS heap growth', better: 'lower', unit: 'MB', ratio: 1.2, gap: 10 },
  {
    key: 'contextsLost',
    label: 'WebGL contexts lost',
    better: 'lower',
    unit: '',
    ratio: 1,
    gap: 0.5,
  },
  { key: 'streamFps', label: 'streaming fps', better: 'higher', unit: 'fps', ratio: 1.05, gap: 3 },
  {
    key: 'appendMs',
    label: 'append call (p50)',
    better: 'lower',
    unit: 'ms',
    ratio: 1.2,
    gap: 0.5,
  },
];

function fmt(value: number | null, unit: string): string {
  if (value === null) return '–';
  const digits = Math.abs(value) >= 100 || unit === '' ? 0 : 1;
  return `${value.toFixed(digits)}${unit ? ` ${unit}` : ''}`;
}

/**
 * Every metric where another library's median beats Holochart's by more than the metric's
 * threshold, as sentences. The comparison page lists them first: a benchmark that only shows wins
 * is not believed (backlogv3 decision 2).
 */
export function behind(report: CompareReport): string[] {
  const lines: string[] = [];
  for (const scenario of report.scenarios) {
    const holo = scenario.libraries.find((l) => l.library === 'holochart');
    if (!holo) continue;
    const mine = summarize(holo.runs);
    if (mine.ok === 0) {
      lines.push(`${scenario.title}: Holochart did not finish (${mine.error ?? 'no result'}).`);
      continue;
    }
    for (const metric of METRICS) {
      const own = mine[metric.key] as number | null;
      if (own === null) continue;
      let best: { library: LibraryId; value: number } | null = null;
      for (const other of scenario.libraries) {
        if (other.library === 'holochart') continue;
        const value = summarize(other.runs)[metric.key] as number | null;
        if (value === null) continue;
        const better =
          metric.better === 'lower'
            ? value < (best?.value ?? Infinity)
            : value > (best?.value ?? -Infinity);
        if (better) best = { library: other.library, value };
      }
      if (!best) continue;
      const worse =
        metric.better === 'lower'
          ? own > best.value * metric.ratio && own - best.value > metric.gap
          : own * metric.ratio < best.value && best.value - own > metric.gap;
      if (worse) {
        lines.push(
          `${scenario.title}, ${metric.label}: Holochart ${fmt(own, metric.unit)}, ` +
            `${LIBRARY_LABELS[best.library]} ${fmt(best.value, metric.unit)}.`,
        );
      }
    }
  }
  return lines;
}

function kB(bytes: number): string {
  return `${(bytes / 1000).toFixed(0)} kB`;
}

function cell(summary: Summary, key: keyof Summary, unit: string): string {
  return fmt(summary[key] as number | null, unit);
}

export function renderMarkdown(report: CompareReport): string {
  const out: string[] = [];
  const m = report.machine;
  out.push('# Holochart, plotly.js and d3 compared');
  out.push('');
  out.push(
    'The same charts, from the same generated data, drawn by each library and moved with the same ' +
      'real mouse input (backlogv3 V3-W1). `pnpm bench:compare` writes this page and ' +
      '`comparison.json` next to it. **Generated: rerun the script instead of editing.**',
  );
  out.push('');
  for (const note of report.notes) out.push(`> **Note:** ${note}`, '>');
  if (report.notes.length) out.pop();
  if (report.notes.length) out.push('');

  out.push('## Where Holochart is behind');
  out.push('');
  const lost = behind(report);
  if (lost.length === 0) out.push('Nowhere on this machine, within the thresholds in `report.ts`.');
  else for (const line of lost) out.push(`- ${line}`);
  out.push('');

  out.push('## Machine and versions');
  out.push('');
  out.push('| Item | Value |', '| --- | --- |');
  out.push(`| GPU (WebGL renderer) | ${m.gpu} |`);
  out.push(`| Browser | ${m.browser} |`);
  out.push(`| OS | ${m.os} |`);
  out.push(`| CPU | ${m.cpu} |`);
  out.push(`| Memory | ${m.memoryGB} GB |`);
  out.push(
    `| Load average (1 / 5 / 15 min) | before ${m.loadBefore.map((l) => l.toFixed(2)).join(' / ')}, after ${m.loadAfter.map((l) => l.toFixed(2)).join(' / ')} |`,
  );
  out.push(`| Commit | ${m.commit} |`);
  out.push(`| Holochart script build | ${m.holochartBuild} |`);
  out.push(`| Date | ${m.date} |`);
  for (const id of Object.keys(report.versions) as LibraryId[]) {
    out.push(`| ${LIBRARY_LABELS[id]} | ${report.versions[id]} |`);
  }
  out.push(
    `| Runs | ${report.settings.runs} per library and scenario (medians below), each in a fresh browser; drag ${report.settings.dragMs} ms, wheel ${report.settings.wheelMs} ms, default stream ${report.settings.streamMs} ms |`,
  );
  out.push('');

  out.push('## Bytes loaded');
  out.push('');
  out.push(
    'Every file the page fetched for the library: scripts, workers and fonts. Compressed sizes ' +
      'are gzip -9 and brotli -11 of each file.',
  );
  out.push('');
  out.push(
    '| Library | Charts | Files | Raw | gzip | brotli |',
    '| --- | --- | --- | --- | --- | --- |',
  );
  for (const row of report.transfer) {
    const sum = (k: 'bytes' | 'gzip' | 'brotli'): number => row.files.reduce((a, f) => a + f[k], 0);
    out.push(
      `| ${LIBRARY_LABELS[row.library]} | ${row.dimension} | ${row.files.map((f) => `\`${f.path.split('/').at(-1)}\``).join(', ')} | ${kB(sum('bytes'))} | ${kB(sum('gzip'))} | ${kB(sum('brotli'))} |`,
    );
  }
  out.push('');

  out.push('## Results');
  out.push('');
  out.push(
    '- **First draw**: from the library call to the second animation frame after it finished, ' +
      'plus `gl.finish()` on every WebGL context. Data generation is excluded.',
  );
  out.push(
    '- **Drag** and **wheel**: Playwright mouse input in the plot (a pan in 2D, an orbit in 3D; ' +
      'then wheel zoom), with fps from animation-frame intervals. Headless Chromium paces frames ' +
      'at 60 Hz, so 60 fps is the ceiling.',
  );
  out.push(
    '- **Settle**: from the last input until 500 ms pass with no frame over 25 ms. A library that ' +
      'moves a cached image during the drag and redraws on release shows a fast drag and a slow ' +
      'settle.',
  );
  out.push(
    '- **JS heap**: growth from before data generation to after the first draw, after garbage ' +
      'collection; it includes the generated data, the same for every library. GPU memory is not ' +
      'counted.',
  );
  out.push('');

  for (const scenario of report.scenarios) {
    out.push(`### ${scenario.title}`);
    out.push('');
    const stream =
      scenario.streamMs !== undefined ||
      scenario.libraries.some((l) => l.runs.some((r) => !isFailure(r) && r.stream !== null));
    const dashboard = scenario.id.startsWith('dashboard');
    if (stream) {
      if (scenario.streamMs !== undefined) {
        out.push(`Requested duration is ${scenario.streamMs / 1000} s.`, '');
      }
      out.push(
        '| Library | First draw | Streaming fps | Samples | Append call p50 | JS heap |',
        '| --- | --- | --- | --- | --- | --- |',
      );
    } else if (dashboard) {
      out.push(
        '| Library | First draw (all charts) | Scroll fps (p95 frame) | WebGL contexts lost | JS heap |',
        '| --- | --- | --- | --- | --- |',
      );
    } else {
      out.push(
        '| Library | First draw | Drag fps (p95 frame) | Settle after drag | Wheel fps | Settle after wheel | JS heap |',
        '| --- | --- | --- | --- | --- | --- | --- |',
      );
    }
    for (const lib of scenario.libraries) {
      const s = summarize(lib.runs);
      const name = LIBRARY_LABELS[lib.library];
      if (s.ok === 0) {
        const cols = stream ? 5 : dashboard ? 4 : 6;
        out.push(`| ${name} | did not finish: ${s.error ?? 'no result'} ${'| '.repeat(cols - 1)}|`);
        continue;
      }
      const flag = s.failed ? ` (${s.failed} of ${s.ok + s.failed} runs failed)` : '';
      if (stream) {
        out.push(
          `| ${name}${flag} | ${cell(s, 'firstDrawMs', 'ms')} | ${cell(s, 'streamFps', 'fps')} | ${cell(s, 'streamSamples', '')} | ${cell(s, 'appendMs', 'ms')} | ${cell(s, 'heapMB', 'MB')} |`,
        );
      } else if (dashboard) {
        out.push(
          `| ${name}${flag} | ${cell(s, 'firstDrawMs', 'ms')} | ${cell(s, 'scrollFps', 'fps')} (${cell(s, 'scrollP95Ms', 'ms')}) | ${cell(s, 'contextsLost', '')} | ${cell(s, 'heapMB', 'MB')} |`,
        );
      } else {
        out.push(
          `| ${name}${flag} | ${cell(s, 'firstDrawMs', 'ms')} | ${cell(s, 'dragFps', 'fps')} (${cell(s, 'dragP95Ms', 'ms')}) | ${cell(s, 'dragSettleMs', 'ms')} | ${cell(s, 'wheelFps', 'fps')} | ${cell(s, 'wheelSettleMs', 'ms')} | ${cell(s, 'heapMB', 'MB')} |`,
        );
      }
    }
    for (const [lib, reason] of Object.entries(scenario.skipped)) {
      out.push('');
      out.push(`Not run: ${LIBRARY_LABELS[lib as LibraryId]}. ${reason}`);
    }
    const hoverRows = scenario.libraries.flatMap(({ library, runs }) => {
      const hover = runs.flatMap((run) => (!isFailure(run) && run.hover ? [run.hover] : []));
      if (hover.length === 0) return [];
      const hits = hover.reduce((n, run) => n + run.samplesMs.length, 0);
      const attempts = hover.reduce((n, run) => n + run.attempts, 0);
      const startup = median(hover.map((run) => run.firstResponseMs));
      return [
        `| ${LIBRARY_LABELS[library]} | ${cell(summarize(runs), 'hoverMs', 'ms')} | ${hits} / ${attempts} | ${startup === null ? '—' : `${startup.toFixed(2)} ms`} |`,
      ];
    });
    if (hoverRows.length) {
      out.push(
        '',
        'Hover latency measures from pointer dispatch to the chart hover event. Probes target initial data positions, visible colored marks in 3D scenes, or the first chart on a dashboard. First response includes startup and pointer retries. D3 emits the event after hit testing without drawing a tooltip.',
        '',
        '| Library | Warm hover event latency | Warm probes answered | First hover response |',
        '| --- | --- | --- | --- |',
        ...hoverRows,
      );
    }
    const gpuRows = scenario.libraries.flatMap(({ library, runs }) => {
      const measured = runs.flatMap((run) =>
        !isFailure(run) && run.gpuMemory ? [run.gpuMemory] : [],
      );
      const regions = new Set(measured.flatMap((run) => Object.keys(run)));
      return [...regions].sort().flatMap((region) => {
        const values = measured.flatMap((run) => (run[region] ? [run[region]] : []));
        if (!values.some(({ beforeBytes, firstDrawBytes }) => beforeBytes || firstDrawBytes))
          return [];
        const mib = (bytes: number[]) => `${(median(bytes)! / 2 ** 20).toFixed(2)} MiB`;
        return [
          `| ${LIBRARY_LABELS[library]} | ${region} | ${mib(values.map((r) => r.beforeBytes))} | ${mib(values.map((r) => r.firstDrawBytes))} | ${mib(values.map((r) => r.firstDrawBytes - r.beforeBytes))} |`,
        ];
      });
    });
    if (gpuRows.length) {
      out.push(
        '',
        'Linux DRM resident buffer memory for the browser GPU process includes its compositor and driver buffers. Change is the median difference within each run.',
        '',
        '| Library | DRM region | Before draw | First draw | Change |',
        '| --- | --- | --- | --- | --- |',
        ...gpuRows,
      );
    }
    out.push('');
  }

  out.push('## Not measured yet');
  out.push('');
  out.push(
    '- Hover latency for chart families without event probes, selection, and GPU memory where the driver does not expose resident buffer counters.\n' +
      '- Machines other than this one: an integrated-graphics laptop and a phone (backlogv3 V3-W1).\n' +
      '- ECharts and Chart.js, which the "Why Holochart" feature matrix compares without numbers.',
  );
  out.push('');
  return out.join('\n');
}
