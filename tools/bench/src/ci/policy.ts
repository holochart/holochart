/** Performance regression policy for the same-machine SwiftShader comparison (V2-C1). */
export const ADOPTED_BUDGETS = {
  'scatter.calc.100k': 0.1,
  'scatter.calc.1m': 0.1,
  'histogram2d.calc.100k': 0.1,
  'scatter.pan.1m': 0.1,
  'cartesian.layout.1m': 0.1,
} as const;
export type CaseId = keyof typeof ADOPTED_BUDGETS;
/** The budgets in force: those adopted, with every change of the ledger below. */
export const BUDGETS: Record<CaseId, number> = { ...ADOPTED_BUDGETS };
export interface BudgetChange {
  id: CaseId;
  from: number;
  to: number;
  date: string;
  cause: string;
}
/** Append only; explain the measured feature cost before relaxing a regression budget. */
export const BUDGET_CHANGES: readonly BudgetChange[] = [
  {
    id: 'histogram2d.calc.100k',
    from: 0.1,
    to: 0.2,
    date: '2026-12-16',
    cause:
      'Noise, not a feature cost (LAND-2): garbage collection adds 9 to 12 ms samples to this 5 ms case. Run alternately on one machine with 8 warm-ups and 21 samples, the base median moved 11% between runs (5.4 and 6.0 ms) with no code change; 7 samples failed PR #63 twice at +43% while three runs passed.',
  },
  {
    id: 'histogram2d.calc.100k',
    from: 0.2,
    to: 0.1,
    date: '2026-12-29',
    cause:
      'Base and head measured in turns took the noise away (PERF-4): over the last CI run of 62 pull requests, #148 to #213, the median change was 2.2%, and the one rise above 10% was 0.35 ms, below the 1 ms floor.',
  },
];

export function checkBudgets(budgets = BUDGETS, changes = BUDGET_CHANGES): string[] {
  const errors: string[] = [];
  const expected: Record<CaseId, number> = { ...ADOPTED_BUDGETS };
  for (const change of changes) {
    if (!Object.hasOwn(expected, change.id) || expected[change.id] !== change.from)
      errors.push(`Invalid ledger chain: ${change.id}`);
    if (
      !Number.isFinite(change.to) ||
      change.to < 0 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(change.date) ||
      change.cause.trim().length < 40
    )
      errors.push(`Unexplained budget change: ${change.id}`);
    expected[change.id] = change.to;
  }
  for (const id of Object.keys(expected) as CaseId[]) {
    if (budgets[id] !== expected[id]) errors.push(`Budget ${id} needs a ledger entry`);
  }
  return errors;
}
