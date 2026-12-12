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
    const prefix = `data:image/${format};base64,`;
    const url = image.toDataURL(`image/${format}`);
    if (!url.startsWith(prefix)) throw new Error(`toImage: this browser cannot encode ${format}`);
    let data = url.slice(prefix.length);
    const description = await chart.describe?.().catch(() => undefined);
    if (description?.label) {
      const { label, overview } = description;
      const caption = overview ? `${label} ${overview}` : label;
      const decoded = atob(data);
      const bytes = new Uint8Array(decoded.length);
      for (let i = 0; i < bytes.length; i++) bytes[i] = decoded.charCodeAt(i);
      const metadata = addRasterMetadata(bytes, format, label, caption, image.width, image.height);
      if (metadata !== bytes) data = encodeBase64(metadata);
    }
    return imageDataOnly ? data : prefix + data;
  } finally {
    chart?.destroy();
  }
}
