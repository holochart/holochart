import * as api from '../exports-contourcarpet.ts';
import { installFamily } from './family-pack.ts';

export const modules = [api.contourcarpet];
installFamily('contourcarpet', modules, api);
