/** Opt-in figure repair and heuristic diagnostics. Schema validation stays in the core entry. */
export { validate } from './validate.ts';
export type { ValidateOptions } from './validate.ts';
export { applyPatch, toPointer } from './patch.ts';
export { repairFigure } from './repair.ts';
export type { RepairableFigure, RepairOptions, RepairResult } from './repair.ts';
export { findSuspicious } from './suspicious.ts';
