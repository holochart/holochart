import * as api from '../exports-hier.ts';
import { withHierarchyView3D } from '../view3d/hierarchy.ts';
import { installFamily } from './family-pack.ts';

export const modules = withHierarchyView3D(api.hierTraces);
installFamily('hier', modules, api);
