import * as api from '../exports-smith.ts';
import { installFamily } from './family-pack.ts';

export const modules = api.smithTraces;
installFamily('smith', modules, api);
