/**
 * Entry of the raster export companion IIFE (`holochart-raster.iife.min.js`, BW-34): canvas
 * export, CSV saving and the plot-export status. It reaches into the runtime and components
 * sources, so it lives outside `packages/holochart/src` (whose `rootDir` it would break), like
 * the share and selection add-on entries.
 */
export { renderRaster } from '../../packages/runtime/src/export/raster.ts';
export { saveCsv } from '../../packages/runtime/src/export/csv-save.ts';
export { watchPlotExport } from '../../packages/components/src/modebar/plot-export-status.ts';
