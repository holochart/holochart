import type { FigureInput } from '@mk7s/holochart-core';
import { encodeBase64 } from './binary.ts';
import { checkDrawingBuffer, composite } from './canvas.ts';
import { addRasterMetadata } from './raster-metadata.ts';
import type { ExportChart, ExportSource } from './types.ts';

/** Draw the static figure and insert its description into the encoded image container. */
export async function renderRaster(
  source: ExportSource,
  figure: FigureInput,
  format: 'png' | 'jpeg' | 'webp',
  width: number,
  height: number,
  scale: number,
  imageDataOnly: boolean | undefined,
  quality?: number,
): Promise<string> {
  const host = source.document.createElement('div');
  host.style.cssText = `width:${width}px;height:${height}px;`;
  let chart: ExportChart | undefined;
  try {
    chart = source.create(host, figure, scale);
    await chart.ready;
    const painters = chart.painters?.() ?? [];
    const root = chart.three.root;
    // Read back without yielding between the draw and the canvas copy.
    root.renderNow();
    checkDrawingBuffer(root);
    const image = await composite(source.document, root.canvas, width, painters);
    const mime = `image/${format}`;
    const prefix = `data:${mime};base64,`;
    let url = image.toDataURL(mime, quality);
    if (!url.startsWith(prefix)) throw new Error(`toImage: this browser cannot encode ${format}`);
    const description = await chart.describe?.().catch(() => undefined);
    if (description?.label) {
      const { label, overview } = description;
      const caption = overview ? `${label} ${overview}` : label;
      const decoded = atob(url.slice(prefix.length));
      const bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
      const metadata = addRasterMetadata(bytes, format, label, caption, image.width, image.height);
      if (metadata !== bytes) url = prefix + encodeBase64(metadata);
    }
    return imageDataOnly ? url.slice(prefix.length) : url;
  } finally {
    chart?.destroy();
  }
}
