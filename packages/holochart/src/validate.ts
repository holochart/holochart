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
 * The full bundle (`@mk7s/holochart`) exports the same functions.
 */
import { builtinComponents } from '@mk7s/holochart-components';
import { registerBuiltinColors } from '@mk7s/holochart-core';
import { register } from '@mk7s/holochart-runtime';
import { builtinThemes } from '@mk7s/holochart-themes';

register(...builtinComponents, ...builtinThemes);
registerBuiltinColors();

export { plotSchema, validate } from './exports-validate.ts';
export type { Issue, IssueCode, ValidateOptions } from '@mk7s/holochart-core';
