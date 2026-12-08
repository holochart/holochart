import type { ExportChart, ExportPainter } from './types.ts';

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

/**
 * The frame with what trace views draw outside it (their DOM layers, ADR-030) painted on top: a 2D
 * canvas holding a copy of `frame`, in container CSS px, each painter clipped to its rect. `frame`
 * itself when nothing paints. The copy is taken before the first await, in the task that drew it.
 */
export async function composite(
  document: Document,
  frame: HTMLCanvasElement,
  width: number,
  painters: readonly ExportPainter[],
  overlayOnly = false,
): Promise<HTMLCanvasElement> {
  if (painters.length === 0) return frame;
  const out = document.createElement('canvas');
  out.width = frame.width;
  out.height = frame.height;
  const g = out.getContext('2d');
  if (!g) throw new Error('toImage: this browser cannot draw a 2D canvas');
  if (!overlayOnly) g.drawImage(frame, 0, 0);
  const k = frame.width / width;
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
