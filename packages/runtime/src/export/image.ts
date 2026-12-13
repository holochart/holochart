/**
 * Image export (plan E18.1 and V2-D1): `toImage` / `downloadImage`, loaded on demand (a dynamic `import()`
 * from the chart), so pages that never export don't download it.
 *
 * The image is not a screenshot of the live canvas. Like Plotly, the figure is drawn again by an
 * offscreen chart — a detached element with its own canvas — laid out at the requested width ×
 * height and rendered at `scale` pixels per CSS px. That chart is static (no hover labels,
 * selection outlines or modebar, which are DOM and never part of the WebGL frame) and is read back
 * once `ready` says every text label, font and layout image is in, and then destroyed. Traces that
 * draw DOM (ADR-030) paint themselves over the frame on a 2D canvas first (`paintExport`). The live
 * chart is not touched, so nothing flickers and hover, zoom and pending updates carry on.
 *
 * The offscreen chart draws through the shared renderer (ADR-023), so an export does not take a
 * WebGL context when the page already has one, and any number of exports use one between them.
 */
import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';
import type { Chart } from '../chart.ts';
import { figureExportSource } from '../pipeline/export-source.ts';
import { loadRasterExport } from './raster-loader.ts';
import type { DownloadImageOptions, ExportSource, ToImageOptions } from './types.ts';
export { figureExportSource } from '../pipeline/export-source.ts';

export async function chartImage(
  chart: Chart,
  snapshot: Parameters<typeof figureExportSource>,
  options: DownloadImageOptions,
  download?: true,
): Promise<string> {
  chart.emit('beforeexport', undefined);
  try {
    const image = await (download ? downloadImage : renderImage)(
      figureExportSource(...snapshot),
      options,
    );
    chart.emit('afterexport', undefined);
    return image;
  } catch (error) {
    chart.emit('exportfail', error);
    throw error;
  }
}

/** A positive finite size, or `undefined`. */
function size(value: unknown, what: string): number | undefined {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 1) {
    throw new RangeError(`toImage: ${what} must be a number ≥ 1 (got ${String(value)})`);
  }
  return Math.round(value);
}

/** The figure the offscreen chart draws: requested size, optionally without backgrounds. */
function exportFigure(
  figure: FigureInput,
  width: number,
  height: number,
  transparent: boolean,
  projection: number,
): FigureInput {
  const input = isPlainObject(figure.layout) ? figure.layout : {};
  const layout: Record<string, unknown> = { ...input, width, height };
  if (projection) {
    const title = input['title'];
    layout['template'] = 'slide';
    layout['effects'] = {
      ...(isPlainObject(input['effects']) && input['effects']),
      preset: 'presentation',
    };
    layout['font'] = { size: projection };
    layout['title'] = {
      ...(isPlainObject(title) ? title : { text: title }),
      font: { size: projection + 8 },
    };
  }
  if (transparent) {
    layout['paper_bgcolor'] = 'rgba(0,0,0,0)';
    // The default look paints the plot area in the paper color; keep only a background the
    // figure asked for itself.
    if (input['plot_bgcolor'] === undefined) layout['plot_bgcolor'] = 'rgba(0,0,0,0)';
  }
  const config = isPlainObject(figure.config) ? figure.config : {};
  return {
    ...figure,
    layout,
    // Static: no hover layer, interaction or modebar; fixed size.
    config: { ...config, staticPlot: true, displayModeBar: false, responsive: false },
  };
}

/**
 * Render `source` offscreen and encode it (see the module comment). Resolves to a data URL, or
 * the bare base64 data with `imageDataOnly`.
 *
 * @throws (rejects) `RangeError` for invalid sizes or scale, or when the image is larger than
 * the GPU can draw; `Error` for an unknown format or one the browser cannot encode.
 */
export async function renderImage(source: ExportSource, options: ToImageOptions): Promise<string> {
  const format = options.format ?? 'png';
  if (format === 'pptx') return renderDeckImages([source], options);
  if (
    format !== 'png' &&
    format !== 'jpeg' &&
    format !== 'webp' &&
    format !== 'svg' &&
    format !== 'pdf'
  ) {
    throw new Error(
      `toImage: unsupported format '${String(format)}' (png, jpeg, webp, svg, pdf or pptx)`,
    );
  }
  const preset = options.preset;
  const slideWidth = preset === 'slide-16:9' ? 1920 : preset === 'slide-4:3' ? 1440 : 0;
  const width = size(options.width, 'width') ?? (slideWidth || source.width);
  const height = size(options.height, 'height') ?? (slideWidth ? 1080 : source.height);
  const scale = options.scale ?? 1;
  if (typeof scale !== 'number' || !Number.isFinite(scale) || scale <= 0) {
    throw new RangeError(`toImage: scale must be a positive number (got ${String(scale)})`);
  }
  const transparent = options.transparent === true && format !== 'jpeg';
  const figure = exportFigure(
    source.figure,
    width,
    height,
    transparent,
    slideWidth ? (options.projection === 'large' ? 32 : 24) : 0,
  );
  if (format === 'svg') {
    const { renderSvg } = await import('./svg.ts');
    return renderSvg(source, figure, {
      width,
      height,
      scale,
      imageDataOnly: options.imageDataOnly === true,
    });
  }
  if (format === 'pdf') {
    const [{ renderSvgDocument }, { renderPdf }] = await Promise.all([
      import('./svg.ts'),
      import('./pdf.ts'),
    ]);
    const svg = await renderSvgDocument(source, figure, { width, height, scale }, 'pdf');
    return renderPdf(svg, width, height, options.imageDataOnly === true);
  }
  const { renderRaster } = await loadRasterExport(source.document);
  const quality = format === 'webp' && options.losslessWebp ? 1 : undefined;
  return renderRaster(source, figure, format, width, height, scale, options.imageDataOnly, quality);
}

export async function renderDeckImages(sources: readonly ExportSource[], options: ToImageOptions) {
  if (options.format !== 'pptx') throw new Error('An array of figures needs format: pptx');
  const { renderDeck } = await import('./pptx.ts');
  return renderDeck(sources, options, renderImage);
}

/**
 * Export like {@link renderImage} and save the file through a temporary download link. Resolves
 * to the file name (`<filename>.<format>`), like Plotly's `downloadImage`.
 */
export async function downloadImage(
  source: ExportSource,
  options: DownloadImageOptions,
): Promise<string> {
  const format = options.format ?? 'png';
  const url = await renderImage(source, { ...options, format, imageDataOnly: false });
  const base =
    typeof options.filename === 'string' && options.filename !== '' ? options.filename : 'newplot';
  const name = `${base}.${format}`;
  const doc = source.document;
  const link = doc.createElement('a');
  link.href = url;
  link.download = name;
  link.style.display = 'none';
  (doc.body ?? doc.documentElement).appendChild(link);
  link.click();
  link.remove();
  return name;
}
