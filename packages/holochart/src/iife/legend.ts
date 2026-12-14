import type { ComponentView } from '@mk7s/holochart-runtime';
import { companion } from './companion.ts';

/** The classic host supplies the module. The component supplies the constructor arguments. */
interface LegendViewModule {
  LegendView: new (...args: never[]) => ComponentView;
}

const loader = companion<LegendViewModule>('legend', 'HolochartLegend');

export const provideLegendView = loader.provide;
export const loadLegendView = loader.load;
