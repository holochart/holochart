import * as api from '../exports-finance.ts';
import { withFinanceView3D } from '../view3d/finance.ts';
import { installFamily } from './family-pack.ts';

export const modules = withFinanceView3D(api.financeTraces);
installFamily('finance', modules, api);
