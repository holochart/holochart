import { describe, expect, it } from 'vitest';
import { BUDGET_CHANGES, BUDGETS, checkBudgets, type BudgetChange, type CaseId } from './policy.ts';
import { compare, markdown, median, pool, turns, validateReport, type CiReport } from './report.ts';

function report(time = 20): CiReport {
  return {
    version: 1,
    backend: 'swiftshader',
    date: '2026-10-11',
    commit: 'test',
    machine: {
      cpu: 'same',
      os: 'linux',
      arch: 'x64',
      browser: 'chromium',
      renderer: 'SwiftShader',
    },
    cases: (Object.keys(BUDGETS) as CaseId[]).map((id) => ({
      id,
      samples: [time, time + 0.1, time - 0.1, time, time],
    })),
  };
}

describe('performance budget ledger', () => {
  it('accepts adoption and requires a named, chained cause for a relaxation', () => {
    expect(checkBudgets()).toEqual([]);
    const budgets = { ...BUDGETS, 'scatter.pan.1m': 0.15 };
    expect(checkBudgets(budgets)).toEqual(['Budget scatter.pan.1m needs a ledger entry']);
    const entry: BudgetChange = {
      id: 'scatter.pan.1m',
      from: 0.1,
      to: 0.15,
      date: '2026-10-11',
      cause:
        'A measured new clipping stage adds 4 ms to 1M-point pan on the same SwiftShader runner.',
    };
    const ledger = (change: BudgetChange) => [...BUDGET_CHANGES, change];
    expect(checkBudgets(budgets, ledger(entry))).toEqual([]);
    expect(checkBudgets(budgets, ledger({ ...entry, from: 0.2, cause: 'decision' }))).toHaveLength(
      2,
    );
    expect(checkBudgets(budgets, ledger({ ...entry, to: NaN, date: 'today' }))).toHaveLength(2);
  });
});
describe('same-machine performance comparison', () => {
  it('uses a median so one slow sample cannot determine a verdict', () => {
    expect(median([1, 9, 2, 8, 3])).toBe(3);
    expect(median([1, 4, 2, 3])).toBe(2.5);
    const head = report();
    head.cases[0]!.samples[0] = 1000;
    expect(compare(head, report()).every((c) => c.status === 'pass')).toBe(true);
  });
  it('measures both sides once a round and swaps who goes first', () => {
    expect([0, 1, 2].map(turns)).toEqual([
      ['base', 'head'],
      ['head', 'base'],
      ['base', 'head'],
    ]);
  });
  it('pools the pages of one side, so one slow page cannot determine a verdict', () => {
    const slow = pool([report(20), report(26), report(20)]);
    expect(slow.cases.map((c) => c.samples.length)).toEqual(slow.cases.map(() => 15));
    expect(() => validateReport(slow)).not.toThrow();
    expect(compare(report(26), report(20)).every((c) => c.status === 'fail')).toBe(true);
    expect(compare(slow, report(20)).every((c) => c.status === 'pass')).toBe(true);
    // A real regression is slow on every page.
    const slower = pool([report(25), report(26), report(25)]);
    expect(compare(slower, report(20)).every((c) => c.status === 'fail')).toBe(true);
    expect(() => pool([])).toThrow('No performance reports');
    // Extra rounds measure only the cases over budget.
    const again = report();
    again.cases.length = 1;
    expect(pool([report(), again]).cases.map((c) => c.samples.length)).toEqual([10, 5, 5, 5, 5]);
  });
  it('fails at the budget of each case and flags sub-millisecond changes', () => {
    // 10% by default; histogram2d allows 20% (see BUDGET_CHANGES).
    const at10 = compare(report(22), report(20));
    for (const c of at10) expect(c.status).toBe(BUDGETS[c.id] <= 0.1 ? 'fail' : 'pass');
    expect(at10.some((c) => c.status === 'pass')).toBe(true);
    expect(compare(report(24), report(20)).every((c) => c.status === 'fail')).toBe(true);
    expect(compare(report(1.25), report(1)).every((c) => c.status === 'warn')).toBe(true);
    expect(compare(report(19), report(20)).every((c) => c.status === 'pass')).toBe(true);
  });
  it('never compares different machines or missing baselines', () => {
    const base = report();
    base.machine.renderer = 'different GPU';
    expect(compare(report(), base).every((c) => c.status === 'unmeasured')).toBe(true);
    expect(compare(report()).every((c) => c.status === 'unmeasured')).toBe(true);
    expect(markdown(report(), compare(report(), report()))).toContain('scatter.pan.1m');
    expect(markdown(report(), compare(report()))).toContain('No baseline');
  });
  it('rejects malformed, incomplete and non-finite measurement sets', () => {
    for (const value of [
      null,
      'data',
      { ...report(), version: 2 },
      { ...report(), backend: 'hardware' },
      { ...report(), machine: {} },
      { ...report(), cases: [] },
      { ...report(), cases: [report().cases[0]] },
    ])
      expect(() => validateReport(value)).toThrow();
    for (const samples of [
      [1, 2],
      [1, 2, NaN, 4, 5],
      [1, 2, Infinity, 4, 5],
      [1, 2, 0, 4, 5],
    ]) {
      const value = report();
      value.cases[0]!.samples = samples;
      expect(() => validateReport(value)).toThrow();
    }
    const duplicate = report();
    duplicate.cases[1]!.id = duplicate.cases[0]!.id;
    expect(() => validateReport(duplicate)).toThrow();
  });
});
