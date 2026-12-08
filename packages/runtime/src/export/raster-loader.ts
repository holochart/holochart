type RasterExport = typeof import('./raster.ts');

let supplied: RasterExport | undefined;

/** Hosts may inline the classic raster companion when networking is unavailable. @internal */
export function provideRasterExport(module: unknown): void {
  if (module && typeof (module as Partial<RasterExport>).renderRaster === 'function') {
    supplied = module as RasterExport;
  }
}

export async function loadRasterExport(_document: Document): Promise<RasterExport> {
  return supplied ?? import('./raster.ts');
}
