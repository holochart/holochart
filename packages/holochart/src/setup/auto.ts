/** What `@mk7s/holochart/auto` registers: `/core`'s modules, and a hook that loads trace types too. */
import { registry } from '@mk7s/holochart-runtime';
import { autoOnDemand } from '../on-demand/auto.ts';
import './core.ts';

registry.onDemand = autoOnDemand;
