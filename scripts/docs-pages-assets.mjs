// https://developers.cloudflare.com/pages/platform/limits/#files
export const PAGES_FREE_FILE_LIMIT = 20_000;
export const PAGES_ASSET_BYTE_LIMIT = 25 * 1024 * 1024;
export const LEAN_PAGE_REWRITE = '/holochart/assets/:page.lean.js /holochart/assets/:page.js 200';
const leanPage = /^assets\/[^/]+\.lean\.js$/;

/** VitePress hydrates with a lean page chunk, then uses the full chunk on navigation. */
export function leanPagesToOmit(files, limit = PAGES_FREE_FILE_LIMIT) {
  if (files.size <= limit) return new Set();
  const lean = [...files].filter((file) => leanPage.test(file));
  // The wildcard rewrite must not shadow a file which lacks a full counterpart.
  if (lean.some((file) => !files.has(file.replace(/\.lean\.js$/, '.js')))) return new Set();
  return new Set(lean);
}
