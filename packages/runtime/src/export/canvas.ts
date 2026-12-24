import type { ExportChart, ExportPainter } from './types.ts';

export function checkDrawingBuffer(root: ExportChart['three']['root']): void {
  const canvas = root.canvas;
  const gl = root.renderer.getContext?.() as
    | { readonly drawingBufferWidth?: number; readonly drawingBufferHeight?: number }
    | null
    | undefined;
  // A renderer without a drawing buffer (the CPU one) has no such limit.
  const { drawingBufferWidth: width = Infinity, drawingBufferHeight: height = Infinity } = gl ?? {};
  if (width < canvas.width || height < canvas.height) {
    throw new RangeError(
      `toImage: ${canvas.width}×${canvas.height} px is larger than this GPU can draw ` +
        `(${width}×${height}); lower width, height or scale`,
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
    // First: the next task may no longer read the frame.
    g.drawImage(frame, 0, 0);
    const underlays = painters.filter((painter) => painter.underlay);
    if (underlays.length) {
      const behind = await composite(document, frame, width, underlays, true);
      behind.getContext('2d')!.drawImage(out, 0, 0);
      const overlays = painters.filter((painter) => !painter.underlay);
      return composite(document, behind, width, overlays);
    }
  }
  for (const { rect, paint } of painters) {
    g.save();
    g.setTransform(k, 0, 0, k, 0, 0);
    g.beginPath();
    g.rect(rect.x, rect.y, rect.width, rect.height);
    g.clip();
    await paint(g, rect);
    g.restore();
  }
  return out;
}
