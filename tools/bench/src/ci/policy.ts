/** Performance regression policy for the same-machine SwiftShader comparison (V2-C1). */
export const ADOPTED_BUDGETS = {
  'scatter.calc.100k': 0.1,
  'scatter.calc.1m': 0.1,
  'histogram2d.calc.100k': 0.1,
  'scatter.pan.1m': 0.1,
  'cartesian.layout.1m': 0.1,
} as const;
export type CaseId = keyof typeof ADOPTED_BUDGETS;
export const BUDGETS: Record<CaseId, number> = { ...ADOPTED_BUDGETS };
export interface BudgetChange {
  id: CaseId;
  from: number;
  to: number;
  date: string;
  cause: string;
}
/** Append only; explain the measured feature cost before relaxing a regression budget. */
export const BUDGET_CHANGES: readonly BudgetChange[] = [];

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
