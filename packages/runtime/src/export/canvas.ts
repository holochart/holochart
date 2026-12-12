import type { ExportChart, ExportPainter } from './types.ts';

declare const __HOLOCHART_CLASSIC_EXPORT__: boolean;

/** Tile maps and their underlays use the ESM build. */
export const exportUnderlays = typeof __HOLOCHART_CLASSIC_EXPORT__ === 'undefined';

export function checkDrawingBuffer(root: ExportChart['three']['root']): void {
  const canvas = root.canvas;
  const gl = root.renderer.getContext?.() as
    | { readonly drawingBufferWidth?: number; readonly drawingBufferHeight?: number }
    | null
    | undefined;
  if (
    typeof gl?.drawingBufferWidth === 'number' &&
    typeof gl.drawingBufferHeight === 'number' &&
    (gl.drawingBufferWidth < canvas.width || gl.drawingBufferHeight < canvas.height)
  ) {
    throw new RangeError(
      `toImage: ${canvas.width}×${canvas.height} px is larger than this GPU can draw ` +
        `(${gl.drawingBufferWidth}×${gl.drawingBufferHeight}); lower width, height or scale`,
    );
  }
}

/** Compose the Holochart frame and the DOM layers that paint into the export.
 * Each painter uses container CSS px and is clipped to its rect. Read the frame in the task
 * that drew it. SVG and PDF pass `layersOnly` to render DOM layers separately from the figure.
 */
export async function composite(
  document: Document,
  frame: HTMLCanvasElement,
  width: number,
  painters: readonly ExportPainter[],
  layersOnly = false,
): Promise<HTMLCanvasElement> {
  if (painters.length === 0) return frame;
  const out = document.createElement('canvas');
  out.width = frame.width;
  out.height = frame.height;
  const g = out.getContext('2d');
  if (!g) throw new Error('toImage: this browser cannot draw a 2D canvas');
  const k = frame.width / width;
  if (!layersOnly) {
    g.drawImage(frame, 0, 0);
    if (exportUnderlays) {
      const underlays = painters.filter((painter) => painter.underlay);
      if (underlays.length) {
        const behind = await composite(document, frame, width, underlays, true);
        g.globalCompositeOperation = 'destination-over';
        g.drawImage(behind, 0, 0);
        g.globalCompositeOperation = 'source-over';
        painters = painters.filter((painter) => !painter.underlay);
      }
    }
  }
  for (const { rect, paint } of painters) {
    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    g.beginPath();
    g.rect(rect.x, rect.y, rect.width, rect.height);
    g.clip();
    try {
      await paint(g, rect);
    } finally {
      g.restore();
    }
  }
  return out;
}
