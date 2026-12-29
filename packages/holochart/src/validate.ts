/**
 * `@mk7s/holochart/validate`: checks figures against the schema, for pages built on
 * `@mk7s/holochart/core`. It registers every component, theme and named color scale, which the core
 * otherwise loads when a figure uses them, so the check knows every layout attribute. Trace types
 * are the ones the page imports.
 *
 * ```ts
 * import { registry } from '@mk7s/holochart/core';
 * import '@mk7s/holochart/scatter';
 * import { validate } from '@mk7s/holochart/validate';
 *
 * const issues = validate([{ type: 'scatter', y: [1, 3, 2] }], {}, registry.core);
 * ```
 *
 * `repairFigure` applies the fixes those issues carry. The full bundle (`@mk7s/holochart`) exports
 * `validate` and `plotSchema` too, but not `repairFigure`, which would add its code to every page.
 */
import { builtinComponents } from '@mk7s/holochart-components';
import { registerBuiltinColors } from '@mk7s/holochart-core';
import { fxComponent, register } from '@mk7s/holochart-runtime';
import { builtinThemes } from '@mk7s/holochart-themes';

register(...builtinComponents, fxComponent, ...builtinThemes);
registerBuiltinColors();

export { plotSchema, validate } from './exports-validate.ts';
export type { Issue, IssueCode, ValidateOptions } from '@mk7s/holochart-core';
export { repairFigure } from '@mk7s/holochart-core/diagnostics';
export type {
  RepairableFigure,
  RepairOptions,
  RepairResult,
} from '@mk7s/holochart-core/diagnostics';
