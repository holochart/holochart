import type { Registrable } from '@mk7s/holochart-runtime';
import { funnel, waterfall } from '@mk7s/holochart-traces-finance';
import { extrudedFunnel } from './funnel.ts';
import { extrudedWaterfall } from './waterfall.ts';

export function withFinanceView3D(modules: readonly Registrable[]): Registrable[] {
  return modules.map((m) =>
    m === funnel ? extrudedFunnel : m === waterfall ? extrudedWaterfall : m,
  );
}
