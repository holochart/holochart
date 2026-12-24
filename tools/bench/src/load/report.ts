/**
 * PL-M1: the page-load report, its same-machine comparison with a baseline, the start-up request
 * check against the ledger in `policy.ts`, and the Markdown for the PR comment.
 */
import { checkLedger, LOAD_BUDGET, STARTUP_REQUESTS, type RequestKey } from './policy.ts';
import {
  DELIVERIES,
  FIGURES,
  GATED_PROFILE,
  PROFILES,
  VISITS,
  type CaseId,
  type Delivery,
  type FigureId,
  type ProfileId,
  type Visit,
} from './scenarios.ts';

/** Milliseconds from navigation start, split at the page's marks. */
export interface Phases {
  /** From navigation start until the first script Holochart needs is requested. */
  html: number;
  /** From that request until the last script needed to run Holochart has arrived. */
  download: number;
  /** From the scripts' arrival to the first line after them (parse, compile, evaluate). */
  parseRun: number;
  /** `createChart()` itself. */
  create: number;
  /** From `createChart()` returning to `chart.ready`. */
  ready: number;
  /** From `chart.ready` to the second animation frame after it. */
  frame: number;
  /** Navigation start to that frame. */
  total: number;
}

export const PHASES = [
  'html',
  'download',
  'parseRun',
  'create',
  'ready',
  'frame',
  'total',
] as const;

export interface LoadSample {
  phases: Phases;
  /** Encoded bytes of every response but the page itself. */
  transferBytes: number;
  /** Main-thread tasks over 50 ms before the chart was drawn. */
  longTasks: { count: number; totalMs: number; maxMs: number };
  /** Cumulative layout shift before the chart was drawn. */
  cls: number;
  /** Normalized request (see {@link normalizeRequest}) → how many times it was made. */
  requests: Record<string, number>;
  /** Response body bytes by request, in initiation order. Null means unavailable, e.g. a blob. */
  requestBytes?: Record<string, (number | null)[]>;
  /** WebGL2 program links on the chart's renderer by the measured frame. */
  shaderLinks?: number;
}

export interface LoadCase {
  id: CaseId;
  samples: LoadSample[];
}

export interface Machine {
  cpu: string;
  os: string;
  arch: string;
  browser: string;
  renderer: string;
}

export interface ProfileSummary {
  case: CaseId;
  totalMs: number;
  packages: [string, number][];
  files: [string, number][];
}

export interface LoadReport {
  version: 1;
  kind: 'page-load';
  commit: string;
  date: string;
  machine: Machine;
  cases: LoadCase[];
  profile?: ProfileSummary;
}

/**
 * A request as the ledger names it: a same-origin path without its query, with bundler content
 * hashes replaced by `[hash]`; `blob:` and `data:` URLs by their resource type; other origins
 * by host, so they always stand out.
 */
export function normalizeRequest(url: string, resourceType: string, origin: string): string {
  if (url.startsWith('blob:')) return `blob:${resourceType}`;
  if (url.startsWith('data:')) return `data:${resourceType}`;
  const parsed = new URL(url);
  if (parsed.origin !== origin) return `external:${parsed.host}`;
  const pathname = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
  // The ESM app's script chunks are counted, not named: their names follow the bundler's
  // chunking, which changes whenever modules move. More chunks still fail the check.
  if (/^esm\/assets\/[^/]+\.m?js$/.test(pathname)) return 'esm/assets/*.js';
  const slash = pathname.lastIndexOf('/') + 1;
  const name = pathname.slice(slash);
  const split = /^(.*?)((?:\.(?:m?js|map|json|otf|ttf|woff2?|wasm|css|png|svg))*)$/.exec(name)!;
  let stem = split[1]!;
  const extension = split[2]!;
  // Content hashes: 8 base64url characters after a dash, one per build step that added one
  // (`name-<package hash>-<app hash>.js`).
  let hashed = false;
  while (stem.length > 9 && /-[A-Za-z0-9_-]{8}$/.test(stem)) {
    stem = stem.slice(0, -9);
    hashed = true;
  }
  return `${pathname.slice(0, slash)}${stem}${hashed ? '-[hash]' : ''}${extension}`;
}

export function median(values: readonly number[]): number {
  if (!values.length) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}

/** The parts of a case id. */
export function parseCaseId(id: string): {
  delivery: Delivery;
  figure: FigureId;
  profile: ProfileId;
  visit: Visit;
} {
  const [delivery, figure, profile, visit, ...rest] = id.split('.');
  if (
    rest.length ||
    !delivery ||
    !figure ||
    !profile ||
    !visit ||
    !Object.hasOwn(DELIVERIES, delivery) ||
    !Object.hasOwn(FIGURES, figure) ||
    !Object.hasOwn(PROFILES, profile) ||
    !Object.hasOwn(VISITS, visit)
  )
    throw new Error(`Unknown page-load case: ${id}`);
  return {
    delivery: delivery as Delivery,
    figure: figure as FigureId,
    profile: profile as ProfileId,
    visit: visit as Visit,
  };
}

const isMs = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && v >= 0;

export function validateReport(value: unknown): asserts value is LoadReport {
  if (!value || typeof value !== 'object') throw new Error('Invalid page-load report');
  const r = value as LoadReport;
  if (
    r.version !== 1 ||
    r.kind !== 'page-load' ||
    typeof r.commit !== 'string' ||
    typeof r.date !== 'string'
  )
    throw new Error('Unsupported page-load report');
  const keys = ['cpu', 'os', 'arch', 'browser', 'renderer'] as const;
  if (!r.machine || keys.some((k) => typeof r.machine[k] !== 'string' || !r.machine[k]))
    throw new Error('Missing benchmark machine identity');
  if (!Array.isArray(r.cases) || !r.cases.length) throw new Error('No page-load cases');
  if (new Set(r.cases.map((c) => c.id)).size !== r.cases.length)
    throw new Error('Duplicate page-load cases');
  for (const c of r.cases) {
    parseCaseId(c.id);
    if (!Array.isArray(c.samples) || c.samples.length < 3)
      throw new Error(`Too few samples: ${c.id}`);
    for (const s of c.samples) {
      const bad = [
        ...(s?.phases ? PHASES.filter((p) => !isMs(s.phases[p])) : ['phases']),
        ...(isMs(s?.transferBytes) ? [] : ['transferBytes']),
        ...(isMs(s?.cls) ? [] : ['cls']),
        ...(s?.shaderLinks === undefined ||
        (Number.isSafeInteger(s.shaderLinks) && s.shaderLinks >= 0)
          ? []
          : ['shaderLinks']),
        ...(s?.longTasks && [s.longTasks.count, s.longTasks.totalMs, s.longTasks.maxMs].every(isMs)
          ? []
          : ['longTasks']),
        ...(s?.requests && Object.values(s.requests).every((n) => Number.isSafeInteger(n) && n >= 1)
          ? []
          : ['requests']),
        ...(s?.requestBytes === undefined ||
        (s.requests &&
          Object.entries(s.requestBytes).length === Object.keys(s.requests).length &&
          Object.entries(s.requestBytes).every(
            ([key, sizes]) =>
              Array.isArray(sizes) &&
              sizes.length === s.requests[key] &&
              sizes.every((size) => size === null || (Number.isSafeInteger(size) && size >= 0)),
          ))
          ? []
          : ['requestBytes']),
      ];
      if (bad.length)
        throw new Error(
          `Invalid page-load sample: ${c.id} (${bad.join(', ')}: ${JSON.stringify(s)})`,
        );
    }
  }
}

/** The most times each request was made in any sample, so a request that comes and goes counts. */
export function requestsOf(c: LoadCase): Map<string, number> {
  const out = new Map<string, number>();
  for (const s of c.samples)
    for (const [key, n] of Object.entries(s.requests)) out.set(key, Math.max(out.get(key) ?? 0, n));
  return new Map([...out].sort((a, b) => a[0].localeCompare(b[0])));
}

export type Status = 'pass' | 'warn' | 'fail' | 'unmeasured' | 'report';

export interface TimingComparison {
  id: CaseId;
  phases: Phases;
  baseTotal: number | null;
  /** Head minus base median total, ms. */
  deltaMs: number | null;
  /** Relative change of the median total. */
  delta: number | null;
  status: Status;
  reason: string;
}

export interface RequestFinding {
  /** `<delivery>.<figure>`. */
  key: RequestKey;
  request: string;
  expected: number;
  observed: number;
  status: 'fail' | 'warn';
  reason: string;
}

function medianPhases(c: LoadCase): Phases {
  const out = {} as Phases;
  for (const p of PHASES) out[p] = median(c.samples.map((s) => s.phases[p]));
  return out;
}

function sameMachine(a: Machine, b: Machine): boolean {
  return (Object.keys(a) as (keyof Machine)[]).every((k) => a[k] === b[k]);
}

/**
 * Head against base, per case. Only the gated profile has a verdict: a regression fails when
 * the median total grows by at least {@link LOAD_BUDGET}'s milliseconds and its ratio, and is
 * flagged when it crosses only one of them.
 */
export function compareTimings(head: LoadReport, base?: LoadReport): TimingComparison[] {
  validateReport(head);
  if (base) validateReport(base);
  const comparable = base !== undefined && sameMachine(head.machine, base.machine);
  return head.cases.map((c) => {
    const phases = medianPhases(c);
    const gated = parseCaseId(c.id).profile === GATED_PROFILE;
    const baseCase = comparable ? base.cases.find((b) => b.id === c.id) : undefined;
    if (!baseCase)
      return {
        id: c.id,
        phases,
        baseTotal: null,
        deltaMs: null,
        delta: null,
        status: 'unmeasured',
        reason: !base
          ? 'No baseline: recording only'
          : comparable
            ? 'Not in the baseline'
            : 'Different machine or browser: no regression verdict',
      };
    const baseTotal = median(baseCase.samples.map((s) => s.phases.total));
    const deltaMs = phases.total - baseTotal;
    const delta = phases.total / baseTotal - 1;
    if (!gated)
      return {
        id: c.id,
        phases,
        baseTotal,
        deltaMs,
        delta,
        status: 'report',
        reason: 'Throttled profile: reported, not gated',
      };
    const overMs = deltaMs >= LOAD_BUDGET.ms;
    const overRatio = delta >= LOAD_BUDGET.ratio - 1e-9;
    const status = overMs && overRatio ? 'fail' : overMs || overRatio ? 'warn' : 'pass';
    return {
      id: c.id,
      phases,
      baseTotal,
      deltaMs,
      delta,
      status,
      reason:
        status === 'fail'
          ? `Slower by ≥ ${LOAD_BUDGET.ms} ms and ≥ ${LOAD_BUDGET.ratio * 100}%`
          : status === 'warn'
            ? `Over one of ${LOAD_BUDGET.ms} ms or ${LOAD_BUDGET.ratio * 100}%; flagged for review`
            : 'Within budget',
    };
  });
}

/**
 * Start-up requests of each first-visit case against the ledger: a request the ledger doesn't
 * name, or made more often than it says, fails; one that is gone or made less often is flagged
 * so the ledger can be tightened.
 */
export function checkRequests(
  head: LoadReport,
  ledger: Readonly<
    Record<string, readonly { request: string; count: number }[]>
  > = STARTUP_REQUESTS,
): RequestFinding[] {
  const findings: RequestFinding[] = [];
  const byPage = new Map<RequestKey, Map<string, number>>();
  for (const c of head.cases) {
    const { delivery, figure, visit } = parseCaseId(c.id);
    const key: RequestKey = `${delivery}.${figure}`;
    if (visit !== 'first') continue;
    let observed = byPage.get(key);
    if (!observed) byPage.set(key, (observed = new Map()));
    for (const [request, n] of requestsOf(c))
      observed.set(request, Math.max(observed.get(request) ?? 0, n));
  }
  for (const [key, observed] of byPage) {
    const expected = new Map((ledger[key] ?? []).map((e) => [e.request, e.count]));
    for (const [request, n] of observed) {
      const want = expected.get(request) ?? 0;
      if (n > want)
        findings.push({
          key,
          request,
          expected: want,
          observed: n,
          status: 'fail',
          reason: want
            ? 'Made more often than the ledger allows'
            : 'New start-up request: name its cause in the ledger',
        });
    }
    for (const [request, want] of expected) {
      const n = observed.get(request) ?? 0;
      if (n < want)
        findings.push({
          key,
          request,
          expected: want,
          observed: n,
          status: 'warn',
          reason: n ? 'Made less often: lower the ledger count' : 'Gone: remove it from the ledger',
        });
    }
  }
  return findings;
}

/** Whether the comparison should fail the job. */
export function failed(
  timings: readonly TimingComparison[],
  requests: readonly RequestFinding[],
  withBaseline: boolean,
): boolean {
  if (checkLedger().length) return true;
  if (timings.some((t) => t.status === 'fail') || requests.some((r) => r.status === 'fail'))
    return true;
  // A baseline that misses a gated case means the comparison didn't run.
  return (
    withBaseline &&
    timings.some((t) => t.status === 'unmeasured' && parseCaseId(t.id).profile === GATED_PROFILE)
  );
}

const ms = (v: number | null) => (v === null ? '—' : Math.round(v).toLocaleString('en-US'));
const kB = (bytes: number) => `${(bytes / 1024).toFixed(1)} kB`;

/** Names the cases that were loaded more often than the rest, because they looked too slow. */
function repeated(head: LoadReport): string[] {
  const usual = Math.min(...head.cases.map((c) => c.samples.length));
  const more = head.cases.filter((c) => c.samples.length > usual);
  if (!more.length) return [];
  const list = more.map((c) => `${c.id} (${c.samples.length})`).join(', ');
  return [`Loaded ${usual} times each; again while over budget: ${list}.`, ''];
}

export function markdown(
  head: LoadReport,
  timings: readonly TimingComparison[],
  requests: readonly RequestFinding[],
): string {
  const byId = new Map(head.cases.map((c) => [c.id, c]));
  const lines = [
    '<!-- holochart-page-load-report -->',
    '### Page load (PL-M1)',
    '',
    `Commit: ${head.commit}. ${head.machine.browser}, WebGL renderer: ${head.machine.renderer}.`,
    'Medians in ms from navigation start. Budgets apply to the desktop profile only; a software',
    'WebGL renderer makes the drawing phases slower than a real GPU would.',
    '',
    'Shader links count the chart renderer through the measured frame.',
    '',
    ...repeated(head),
    '| Case | HTML | Download | Parse + run | `createChart` | To `ready` | Frame | Total | Base | Change | Long tasks | CLS | Transfer | Shader links | Status |',
    '| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | --- |',
  ];
  for (const t of timings) {
    const c = byId.get(t.id)!;
    const long = median(c.samples.map((s) => s.longTasks.count));
    const longMax = median(c.samples.map((s) => s.longTasks.maxMs));
    const cls = Math.max(...c.samples.map((s) => s.cls));
    const transfer = median(c.samples.map((s) => s.transferBytes));
    const shaderLinks = c.samples.flatMap((s) => s.shaderLinks ?? []);
    const change =
      t.deltaMs === null || t.delta === null
        ? '—'
        : `${t.deltaMs >= 0 ? '+' : ''}${ms(t.deltaMs)} (${(t.delta * 100).toFixed(1)}%)`;
    lines.push(
      `| ${t.id} | ${ms(t.phases.html)} | ${ms(t.phases.download)} | ${ms(t.phases.parseRun)} | ${ms(t.phases.create)} | ${ms(t.phases.ready)} | ${ms(t.phases.frame)} | ${ms(t.phases.total)} | ${ms(t.baseTotal)} | ${change} | ${long} (max ${ms(longMax)}) | ${cls.toFixed(3)} | ${kB(transfer)} | ${shaderLinks.length ? median(shaderLinks) : '—'} | ${t.status}: ${t.reason} |`,
    );
  }
  lines.push('', '#### Start-up requests', '');
  if (!requests.length) lines.push('Every first-visit request matches the ledger in `policy.ts`.');
  else {
    lines.push(
      '| Page | Request | Ledger | Observed | Status |',
      '| --- | --- | ---: | ---: | --- |',
    );
    for (const r of requests)
      lines.push(
        `| ${r.key} | \`${r.request}\` | ${r.expected} | ${r.observed} | ${r.status}: ${r.reason} |`,
      );
  }
  const ledgerErrors = checkLedger();
  if (ledgerErrors.length)
    lines.push('', '**Ledger errors:**', ...ledgerErrors.map((e) => `- ${e}`));
  if (head.profile) {
    const p = head.profile;
    const share = (v: number) => `${((100 * v) / p.totalMs).toFixed(1)}%`;
    lines.push(
      '',
      `#### Where the main thread went: ${p.case}`,
      '',
      'Self time of one profiled load, attributed through source maps. The sampler slows the',
      'page, so read the shares.',
      '',
      '| Package or frame | Share |',
      '| --- | ---: |',
      ...p.packages.map(([name, v]) => `| ${name} | ${share(v)} |`),
      '',
      '| Source file | Share |',
      '| --- | ---: |',
      ...p.files.map(([name, v]) => `| ${name} | ${share(v)} |`),
    );
  }
  lines.push('');
  return lines.join('\n');
}
