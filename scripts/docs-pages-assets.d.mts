export const PAGES_FREE_FILE_LIMIT: number;
export const PAGES_ASSET_BYTE_LIMIT: number;
export const LEAN_PAGE_REWRITE: string;
export const SHARING_PAGES: readonly string[];
export const SHARING_VIEWER_SCRIPTS: readonly string[];
export function missingSharingAssets(files: ReadonlySet<string>, version: unknown): string[];
export function leanPagesToOmit(files: ReadonlySet<string>, limit?: number): Set<string>;
