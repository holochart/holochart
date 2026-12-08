import { expect, it } from 'vitest';
import { coverageJobSummary } from '../../scripts/coverage-job-summary.mjs';

function record(covered: number, total: number) {
  const metric = { covered, total };
  return { lines: metric, functions: metric, branches: metric, statements: metric };
}

it('aggregates covered items, not file percentages, and supports Windows paths', () => {
  const summary = coverageJobSummary({
    total: record(5, 7),
    '/repo/packages/components/src/a.ts': record(1, 2),
    'C:\\repo\\packages\\components\\src\\b.ts': record(4, 5),
    '/repo/packages/express/src/empty.ts': record(0, 0),
  });
  expect(summary).toContain('| Workspace | 71.43% | 71.43% | 71.43% | 71.43% |');
  expect(summary).toContain('| components | 71.43% | 71.43% | 71.43% | 71.43% |');
  expect(summary).toContain('| express | — | — | — | — |');
});
