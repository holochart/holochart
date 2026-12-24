/**
 * Schema tools that read every registered module: exports of the full bundle and the script-tag
 * build. `@mk7s/holochart/core` has them in an entry of their own (`validate.ts`), because its
 * components load on demand and a check needs them all.
 */
export { plotSchema, validate } from '@mk7s/holochart-core';
