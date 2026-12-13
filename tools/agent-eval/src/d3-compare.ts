import { execFile } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { D3, ensureVendored, resolveServed, vendorUrl } from '../../bench/src/compare/libraries.ts';
import { cacheAsset } from './asset-cache.ts';
import type { CheckResult } from './checks.ts';
import type { D3Geometry, D3Observation } from './d3-browser.ts';
import type { EvalTask } from './tasks.ts';

export const D3_TASK_IDS: ReadonlySet<string> = new Set([
  'line-valve-hold-steps',
  'line-valve-dashes',
  'bar-queue-explicit-order',
]);

const image =
  'mcr.microsoft.com/playwright:v1.65.1-noble@sha256:1507cbfc550a63a6b7396791ca4f00df17beb56342d2447b3f106c306f525579';

function observe(args: readonly string[], code: string): Promise<D3Observation> {
  return new Promise((resolve, reject) => {
    const child = execFile(
      'docker',
      args,
      { timeout: 30_000, maxBuffer: 1_000_000 },
      (error, stdout, stderr) => {
        if (error) {
          reject(new Error(stderr.trim().slice(0, 400) || error.message, { cause: error }));
          return;
        }
        try {
          resolve(JSON.parse(stdout) as D3Observation);
        } catch (error) {
          reject(new Error('D3 browser did not return an observation', { cause: error }));
        }
      },
    );
    child.stdin?.on('error', reject);
    child.stdin?.end(JSON.stringify({ code }));
  });
}

type Point = D3Geometry['lines'][number]['points'][number];
const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

function distanceToSegment(point: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) return distance(point, a);
  const projected = ((point.x - a.x) * dx + (point.y - a.y) * dy) / lengthSquared;
  const t = Math.max(0, Math.min(1, projected));
  return distance(point, { x: a.x + t * dx, y: a.y + t * dy });
}

function gradeLine(task: EvalTask, geometry: D3Geometry): CheckResult[] {
  const line = geometry.lines[0];
  if (geometry.lineCount !== 1 || !line?.stroked || !line.points.length) {
    return [{ name: 'types', pass: false, detail: 'expected one visible SVG line path' }];
  }
  const sourceX = task.dataset.columns['minute']!.map(Number);
  const sourceY = task.dataset.columns['percent']!.map(Number);
  const minX = Math.min(...line.points.map((p) => p.x));
  const maxX = Math.max(...line.points.map((p) => p.x));
  const minY = Math.min(...line.points.map((p) => p.y));
  const maxY = Math.max(...line.points.map((p) => p.y));
  const sourceLeft = Math.min(...sourceX);
  const sourceBottom = Math.min(...sourceY);
  const xSpan = Math.max(...sourceX) - sourceLeft;
  const ySpan = Math.max(...sourceY) - sourceBottom;
  const fit = sourceX.map((x, i) => ({
    x: minX + ((x - sourceLeft) * (maxX - minX)) / xSpan,
    y: maxY - ((sourceY[i]! - sourceBottom) * (maxY - minY)) / ySpan,
  }));
  const step = task.expect.properties?.['data.0.line.shape'] === 'hv';
  const expected = step
    ? fit.flatMap((point, index) =>
        index === 0 ? [point] : [{ x: point.x, y: fit[index - 1]!.y }, point],
      )
    : fit;
  const tolerance = Math.max(2, Math.hypot(maxX - minX, maxY - minY) * 0.003);
  const distinctAxes = maxX - minX >= 20 && maxY - minY >= 20;
  const matchesVertices = fit.every((point) =>
    line.points.some((sample) => distance(point, sample) <= tolerance),
  );
  const segments = expected.slice(1).map((end, index) => [expected[index]!, end] as const);
  const followsSegments = line.points.every((sample) =>
    segments.some(([start, end]) => distanceToSegment(sample, start, end) <= tolerance),
  );
  return [
    { name: 'types', pass: true, detail: 'drew one SVG line path' },
    {
      name: 'columns',
      pass: distinctAxes && matchesVertices,
      detail: 'all valve readings must map to their measured minutes',
    },
    {
      name: 'properties',
      pass: followsSegments && (step || (line.dashed && Math.abs(line.strokeWidth - 4) < 0.05)),
      detail: step
        ? 'hold each sample until the next minute'
        : 'draw a dashed 4 px line through the readings',
    },
  ];
}

function gradeBars(task: EvalTask, geometry: D3Geometry): CheckResult[] {
  const categories = task.dataset.columns['queue']!;
  const jobs = task.dataset.columns['jobs']!.map(Number);
  if (geometry.barCount !== categories.length || geometry.bars.some(({ painted }) => !painted)) {
    return [{ name: 'types', pass: false, detail: 'expected one visible SVG bar per queue' }];
  }
  const bars = [...geometry.bars].sort((a, b) => b.y - a.y);
  const baseline = bars[0]!.x;
  const maxWidth = Math.max(...bars.map(({ width }) => width));
  const maxJobs = Math.max(...jobs);
  const order = bars.map(
    ({ y, height }) =>
      geometry.labels.find(
        (label) =>
          categories.includes(label.text) && Math.abs(label.y - (y + height / 2)) < height / 2,
      )?.text,
  );
  return [
    { name: 'types', pass: true, detail: 'drew one SVG bar per queue' },
    {
      name: 'columns',
      pass:
        maxWidth >= 20 &&
        bars.every(
          (bar, index) =>
            bar.height >= 2 &&
            Math.abs(bar.x - baseline) <= 2 &&
            Math.abs(
              bar.width - (jobs[categories.indexOf(order[index] ?? '')]! / maxJobs) * maxWidth,
            ) <= 2,
        ),
      detail: 'horizontal bar lengths must match the jobs for their visible queue labels',
    },
    {
      name: 'properties',
      pass: order.every(
        (label, index) => label === task.expect.properties?.[`layout.yaxis.categoryarray.${index}`],
      ),
      detail: 'queue order from bottom to top must be Low, Normal, High',
    },
  ];
}

/** Grade D3 code from observed SVG marks in a Chromium sandbox and a network-disabled container. */
export async function createD3Grader() {
  ensureVendored(D3);
  const script = resolveServed(vendorUrl(D3));
  if (!script) throw new Error('Could not resolve the pinned D3 browser bundle');
  const seccomp = await cacheAsset(
    'playwright-1.65.1-seccomp.json',
    'https://raw.githubusercontent.com/microsoft/playwright/v1.65.1/utils/docker/seccomp_profile.json',
    'cc3e61cabda6bbc1e53e54d27ba4d55a9d3be829b6dd1a596f4a7b31b1cc7849',
  );
  const require = createRequire(import.meta.url);
  const requireTest = createRequire(require.resolve('@playwright/test/package.json'));
  const requirePlaywright = createRequire(requireTest.resolve('playwright/package.json'));
  const core = path.dirname(requirePlaywright.resolve('playwright-core/package.json'));
  const browser = fileURLToPath(new URL('./d3-browser.ts', import.meta.url));
  const mount = (source: string, target: string) =>
    `type=bind,src=${source},dst=${target},readonly`;
  const args = [
    'run',
    '--rm',
    '-i',
    '--init',
    '--network',
    'none',
    '--user',
    'pwuser',
    '--cap-drop',
    'ALL',
    '--cap-add',
    'SYS_CHROOT',
    '--security-opt',
    'no-new-privileges',
    '--security-opt',
    `seccomp=${seccomp}`,
    '--read-only',
    '--tmpfs',
    '/tmp:rw,nosuid,nodev,size=256m',
    '--env',
    'HOME=/tmp',
    '--pids-limit',
    '192',
    '--memory',
    '768m',
    '--shm-size',
    '128m',
    '--mount',
    mount(script, '/d3.js'),
    '--mount',
    mount(browser, '/d3-browser.ts'),
    '--mount',
    mount(core, '/playwright-core'),
    image,
    'node',
    '/d3-browser.ts',
  ];
  const preflight = await observe(args, 'd3.select("#chart").append("svg");');
  if (preflight.error) throw new Error(`Could not start the D3 sandbox: ${preflight.error}`);
  return async (task: EvalTask, answer: unknown): Promise<CheckResult[]> => {
    if (typeof answer !== 'string' || !answer.trim() || answer.length > 64_000) {
      return [
        {
          name: 'answer',
          pass: false,
          detail: 'expected a JavaScript code block up to 64,000 characters',
        },
      ];
    }
    try {
      const observation = await observe(args, answer);
      if (!('geometry' in observation))
        return [{ name: 'renders', pass: false, detail: observation.error }];
      const checks =
        task.family === 'bar'
          ? gradeBars(task, observation.geometry)
          : gradeLine(task, observation.geometry);
      return [...checks, { name: 'renders', pass: true, detail: 'captured the D3 browser output' }];
    } catch (error) {
      return [
        {
          name: 'renders',
          pass: false,
          detail: error instanceof Error ? error.message : String(error),
        },
      ];
    }
  };
}
