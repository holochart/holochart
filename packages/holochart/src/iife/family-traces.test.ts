import { financeTraces } from '@mk7s/holochart-traces-finance';
import { hierTraces } from '@mk7s/holochart-traces-hier';
import { sciTraces } from '@mk7s/holochart-traces-sci';
import { statsTraces } from '@mk7s/holochart-traces-stats';
import type { Registrable } from '@mk7s/holochart-runtime';
import { expect, it } from 'vitest';
import { FAMILY_TRACES } from './family-traces.ts';

const types = (modules: readonly Registrable[]): string[] =>
  modules.flatMap((module) => ('type' in module ? [module.type] : []));

it('lists every trace each on-demand family registers', () => {
  expect(FAMILY_TRACES).toEqual({
    stats: types(statsTraces),
    sci: types(sciTraces),
    hier: types(hierTraces),
    finance: types(financeTraces),
  });
});
