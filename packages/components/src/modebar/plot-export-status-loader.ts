export function loadPlotExportStatus(
  _document: Document,
): Promise<typeof import('./plot-export-status.ts')> {
  return import('./plot-export-status.ts');
}
