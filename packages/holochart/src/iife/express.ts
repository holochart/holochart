import type { Registrable } from '@mk7s/holochart-runtime';
import * as api from '../exports-express.ts';
import { installFamily } from './family-pack.ts';

export const modules: readonly Registrable[] = [];
installFamily('express', modules, api);
