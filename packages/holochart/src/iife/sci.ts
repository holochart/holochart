import * as api from '../exports-sci.ts';
import { withScientificView3D } from '../view3d/scientific.ts';
import { installFamily } from './family-pack.ts';

export const modules = withScientificView3D(api.sciTraces);
installFamily('sci', modules, api);
