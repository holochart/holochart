import { BUDGETS, checkBudgets, type CaseId } from './policy.ts';

export interface CiReport {
  version: 1;
  commit: string;
  date: string;
  backend: 'swiftshader';
  machine: { cpu: string; os: string; arch: string; browser: string; renderer: string };
  cases: { id: CaseId; samples: number[] }[];
}
export interface Comparison {
  id: CaseId;
  headMs: number;
  baseMs: number | null;
  delta: number | null;
  status: 'pass' | 'warn' | 'fail' | 'unmeasured';
  reason: string;
}
/**
 * Who is measured first and second in a round (from 0). It alternates, so neither side always runs
 * on the warmer machine.
 */
export function turns(round: number): readonly ('base' | 'head')[] {
  return round % 2 ? ['head', 'base'] : ['base', 'head'];
}
/**
 * One report with the samples of several runs of the same checkout. The first run has every case;
 * later ones may have measured only some again.
 */
export function pool(reports: readonly CiReport[]): CiReport {
  const [first, ...rest] = reports;
  if (!first) throw new Error('No performance reports to pool');
  return {
    ...first,
    cases: first.cases.map((c) => ({
      id: c.id,
      samples: [first, ...rest].flatMap(
        (r) => r.cases.find((other) => other.id === c.id)?.samples ?? [],
      ),
    })),
  };
}
export function median(values: readonly number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle]! : (sorted[middle - 1]! + sorted[middle]!) / 2;
}
export function validateReport(value: unknown): asserts value is CiReport {
  if (!value || typeof value !== 'object') throw new Error('Invalid performance report');
  const r = value as CiReport;
  if (
    r.version !== 1 ||
    r.backend !== 'swiftshader' ||
    typeof r.commit !== 'string' ||
    typeof r.date !== 'string'
  )
    throw new Error('Unsupported performance report');
  if (
    !r.machine ||
    Object.values(r.machine).length !== 5 ||
    Object.values(r.machine).some((v) => typeof v !== 'string' || !v) ||
    ['cpu', 'os', 'arch', 'browser', 'renderer'].some((key) => !Object.hasOwn(r.machine, key))
  )
    throw new Error('Missing benchmark machine identity');
  const expected = Object.keys(BUDGETS);
  if (
    !Array.isArray(r.cases) ||
    r.cases.length !== expected.length ||
    new Set(r.cases.map((c) => c.id)).size !== expected.length
  )
    throw new Error('Incomplete benchmark case set');
  for (const c of r.cases) {
    if (
      !Object.hasOwn(BUDGETS, c.id) ||
      !Array.isArray(c.samples) ||
      c.samples.length < 5 ||
      c.samples.some((v) => !Number.isFinite(v) || v <= 0)
    )
      throw new Error(`Invalid benchmark samples: ${c.id}`);
  }
}
export function compare(head: CiReport, base?: CiReport): Comparison[] {
  validateReport(head);
  if (base) validateReport(base);
  const policyErrors = checkBudgets();
  if (policyErrors.length) throw new Error(policyErrors.join('\n'));
  const comparable =
    base &&
    (Object.keys(head.machine) as (keyof CiReport['machine'])[]).every(
      (key) => head.machine[key] === base.machine[key],
    );
  return head.cases.map((c) => {
    const headMs = median(c.samples);
    const baseCase = comparable ? base.cases.find((b) => b.id === c.id) : undefined;
    if (!baseCase)
      return {
        id: c.id,
        headMs,
        baseMs: null,
        delta: null,
        status: 'unmeasured',
        reason: base
          ? 'Different machine/browser: no regression verdict'
          : 'No baseline: recording only',
      };
    const baseMs = median(baseCase.samples);
    const delta = headMs / baseMs - 1;
    const over = delta > 0 && delta >= BUDGETS[c.id] - 1e-9;
    const status = !over ? 'pass' : headMs - baseMs < 1 ? 'warn' : 'fail';
    return {
      id: c.id,
      headMs,
      baseMs,
      delta,
      status,
      reason:
        status === 'warn'
          ? 'Over 10%, but below the 1 ms noise floor; flagged for review'
          : over
            ? 'Regression exceeds ledger budget'
            : 'Within regression budget',
    };
  });
}
export function markdown(head: CiReport, comparisons: readonly Comparison[], rounds = 1): string {
  return [
    '<!-- holochart-performance-report -->',
    '### SwiftShader performance',
    '',
    `Commit: ${head.commit}. Medians in ms, without warmups, after ${rounds} ${rounds === 1 ? 'round' : 'rounds'} (from the third on, only the cases over budget).`,
    '',
    '| Case | Base | Head | Change | Status |',
    '| --- | ---: | ---: | ---: | --- |',
    ...comparisons.map(
      (c) =>
        `| ${c.id} | ${c.baseMs?.toFixed(2) ?? '—'} | ${c.headMs.toFixed(2)} | ${c.delta === null ? '—' : `${(c.delta * 100).toFixed(1)}%`} | ${c.status}: ${c.reason} |`,
    ),
    '',
    'This CPU/SwiftShader subset does not establish hardware FPS, B2 input latency, or pixel parity.',
    '',
  ].join('\n');
}
