/**
 * Which case to load when, for two checkouts on one machine: in turns, so a machine that gets
 * faster or slower meanwhile changes both alike, and again when a case looks too slow, because
 * loads of identical code differ by more than the budget now and then
 * (docs/perf/ci-benchmarks.md has the numbers).
 */
import { turns } from '../ci/report.ts';
import type { CaseId, CaseSpec } from './scenarios.ts';

export type Side = 'base' | 'head';

export interface Rounds {
  specs: readonly CaseSpec[];
  /** Without a base there is nothing to repeat a case for. */
  withBase: boolean;
  /** Rounds over every case. */
  samples: number;
  /** Rounds in all, for the cases that keep looking too slow. */
  maxSamples: number;
  /** Loads the case once and keeps the sample. */
  take(side: Side, spec: CaseSpec): Promise<void>;
  /** The cases over their budget, with the samples kept so far. */
  overBudget(): readonly CaseId[];
  /** Called after each round. */
  onRound?(round: number, specs: readonly CaseSpec[]): void;
}

/**
 * Takes one sample per side of every case, `samples` times; then of the cases over budget, until
 * none is or `maxSamples` is reached. Returns the number of rounds.
 */
export async function measureInTurns(options: Rounds): Promise<number> {
  const { specs, withBase, samples, maxSamples, take, overBudget, onRound } = options;
  let round = 0;
  let again = specs;
  while (again.length > 0) {
    // Rounds over every case, so slow drift in the machine spreads across cases evenly.
    for (const spec of again)
      for (const side of withBase ? turns(round) : (['head'] as const)) await take(side, spec);
    round++;
    onRound?.(round, again);
    if (round < samples) continue;
    if (!withBase || round >= maxSamples) break;
    const over = new Set(overBudget());
    again = specs.filter((s) => over.has(s.id));
  }
  return round;
}
