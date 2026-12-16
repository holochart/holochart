/** Types for `index.mjs`, for the repository's tests. */
export interface ScaffoldOptions {
  type: string;
  dir?: string;
  package?: string;
  title?: string;
  force?: boolean;
}
export const BUILT_IN: ReadonlySet<string>;
export function parseArgs(argv: readonly string[]): ScaffoldOptions & { help?: boolean };
export function tokens(options: ScaffoldOptions): Record<string, string>;
export function scaffold(options: ScaffoldOptions): {
  dir: string;
  written: string[];
  values: Record<string, string>;
};
