import { VERSIONED_VIEWER_ASSETS, VIEWER_ASSET_VERSION } from './viewer-asset-path.ts';

// https://developers.cloudflare.com/pages/platform/limits/#files
export const PAGES_FREE_FILE_LIMIT = 20_000;
export const PAGES_ASSET_BYTE_LIMIT = 25 * 1024 * 1024;
export const LEAN_PAGE_REWRITE = '/holochart/assets/:page.lean.js /holochart/assets/:page.js 200';
export const SHARING_PAGES = ['v/', 'playground/'];
export const SHARING_VIEWER_SCRIPTS = [
  'frame.js',
  'plotly-frame.js',
  'plotly-strict.min.js',
  'holochart.iife.min.js',
  'holochart-a11y.iife.min.js',
  'holochart-keyboard.iife.min.js',
  'holochart-table.iife.min.js',
  'holochart-sankey.iife.min.js',
  'holochart-presentation.iife.min.js',
  'holochart-raster.iife.min.js',
  'holochart-selection.iife.min.js',
  'holochart-colorbar.iife.min.js',
  'holochart-legend.iife.min.js',
  'holochart-objects.iife.min.js',
  'holochart-controls.iife.min.js',
  'holochart-density.iife.min.js',
  'holochart-animation.iife.min.js',
  'holochart-datasets.iife.min.js',
  'holochart-editing.iife.min.js',
  'holochart-svg-export.js',
  'holochart-pptx-export.js',
];

/** Catch stale full builds before uploading them, including when --skip-build is used. */
export function missingSharingAssets(files: ReadonlySet<string>, version?: unknown): string[] {
  const directory =
    typeof version === 'string' && VIEWER_ASSET_VERSION.test(version)
      ? VERSIONED_VIEWER_ASSETS + '/' + version
      : '';
  return [
    ...SHARING_PAGES.map((route) => `${route}index.html`),
    ...(directory
      ? SHARING_VIEWER_SCRIPTS.map((file) => directory + '/' + file)
      : ['viewer-assets/version.json (valid version required)']),
  ].filter((file) => !files.has(file));
}

const leanPage = /^assets\/[^/]+\.lean\.js$/;

/** VitePress hydrates with a lean page chunk, then uses the full chunk on navigation. */
export function leanPagesToOmit(
  files: ReadonlySet<string>,
  limit = PAGES_FREE_FILE_LIMIT,
): Set<string> {
  if (files.size <= limit) return new Set();
  const lean = [...files].filter((file) => leanPage.test(file));
  // The wildcard rewrite must not shadow a file which lacks a full counterpart.
  if (lean.some((file) => !files.has(file.replace(/\.lean\.js$/, '.js')))) return new Set();
  return new Set(lean);
}
