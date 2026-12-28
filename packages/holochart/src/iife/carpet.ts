import * as api from '../exports-carpet.ts';
import { installFamily } from './family-pack.ts';

export const modules = api.carpetTraces;
installFamily('carpet', modules, api);
