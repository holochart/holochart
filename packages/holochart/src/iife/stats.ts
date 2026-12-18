import * as api from '../exports-stats.ts';
import { installFamily } from './family-pack.ts';

export * as library from './stats-shared.ts';
export const modules = api.statsTraces;
installFamily('stats', modules, api);
