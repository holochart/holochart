import {
  patternsReady,
  type Primitive,
  type RenderRoot,
  type VectorEmitter,
  type Viewport,
} from '@mk7s/holochart-render';
import type { FigureInput } from '@mk7s/holochart-core';
import type { Object3D } from 'three';
import { checkDrawingBuffer, composite, exportUnderlays } from './canvas.ts';
import { encodeBase64 } from './binary.ts';
import {
  SvgEmitter,
  SvgFonts,
  background,
  svgFontStyles,
  xml,
  type SvgFontFace,
} from './svg-primitives.ts';
import type { ExportSource } from './types.ts';

interface SvgSize {
  readonly width: number;
  readonly height: number;
  readonly scale: number;
}

export interface SvgExportDocument {
  readonly markup: string;
  readonly fonts: readonly SvgFontFace[];
}

/** Optional on primitives, so GPU-only plugins do not depend on the vector contract. */
interface VectorPrimitive extends Primitive<unknown> {
  emitVector?(emitter: VectorEmitter): boolean;
}

function png(canvas: HTMLCanvasElement): string {
  const url = canvas.toDataURL('image/png');
  if (!url.startsWith('data:image/png;base64,')) {
    throw new Error('toImage: this browser cannot encode the SVG raster layer');
  }
  return url;
}

function image(href: string, label: string, width: number, height: number): string {
  return `<image x="0" y="0" width="${width}" height="${height}" preserveAspectRatio="none" xlink:href="${href}" data-holochart-raster="${xml(label)}"><title>${xml(label)} (raster)</title></image>`;
}

/** Capture a raster layer without flattening the vectors before or after it. Only the disposable
 * offscreen chart is ever modified. Read back synchronously while it still owns the frame. */
function rasterLayer(
  root: RenderRoot,
  vp: Viewport,
  objects: ReadonlySet<Object3D>,
  withBg: boolean,
): string {
  const viewports = root.viewports;
  const paper = root.background;
  const background = vp.background;
  const hiddenViewports = viewports.filter((v) => v !== vp && v.visible);
  const hiddenObjects = vp.scene.children.filter((o) => !objects.has(o) && o.visible);
  for (const other of hiddenViewports) other.visible = false;
  for (const object of hiddenObjects) object.visible = false;
  try {
    root.setBackground(null);
    if (!withBg) vp.background = null;
    root.renderNow();
    checkDrawingBuffer(root);
    return png(root.canvas);
  } finally {
    for (const other of hiddenViewports) other.visible = true;
    for (const object of hiddenObjects) object.visible = true;
    vp.background = background;
    root.setBackground(paper);
  }
}

function viewportMarkup(
  root: RenderRoot,
  vp: Viewport,
  fonts: SvgFonts,
  width: number,
  height: number,
  vectorPixelRatio: number,
  target: 'svg' | 'pdf',
): string {
  if (!vp.visible || vp.renderArea.width <= 0 || vp.renderArea.height <= 0) return '';
  const rect = vp.rect;
  const objects = vp.scene.children.filter((o) => o.visible);
  if (objects.length && (vp.kind === '3d' || vp.projector)) {
    return image(rasterLayer(root, vp, new Set(objects), true), vp.name, width, height);
  }

  const parts: string[] = [];
  const primitives = new Map(
    Array.from(
      vp.primitives,
      (primitive: VectorPrimitive) => [primitive.object, primitive] as const,
    ),
  );
  const raster = new Set<Object3D>();
  const flushRaster = (): void => {
    if (raster.size === 0) return;
    const label = Array.from(new Set(Array.from(raster, (o) => o.name || vp.name))).join(', ');
    parts.push(image(rasterLayer(root, vp, raster, false), label, width, height));
    raster.clear();
  };
  for (const object of objects.sort((a, b) => a.renderOrder - b.renderOrder)) {
    const sink = new SvgEmitter(
      rect.x,
      rect.y + rect.height,
      vectorPixelRatio,
      fonts,
      target,
      vp.renderArea,
    );
    if (!primitives.get(object)?.emitVector?.(sink)) raster.add(object);
    else if (sink.parts.length) {
      flushRaster();
      parts.push(sink.parts.join(''));
    }
  }
  flushRaster();

  const bg = background(rect.x, rect.y, rect.width, rect.height, vp.background);
  const scissor = vp.scissor;
  if (!scissor || parts.length === 0) return bg + parts.join('');
  const id = `hc-viewport-${fonts.nextId()}`;
  const clip = `<defs><clipPath id="${id}"><rect x="${scissor.x}" y="${scissor.y}" width="${scissor.width}" height="${scissor.height}"/></clipPath></defs>`;
  return bg + clip + `<g clip-path="url(#${id})">${parts.join('')}</g>`;
}

/** Write an SVG using the same settled viewports and draw order as the WebGL renderer. */
export async function renderSvgDocument(
  source: ExportSource,
  figure: FigureInput,
  options: SvgSize,
  target: 'svg' | 'pdf',
): Promise<SvgExportDocument> {
  const { width, height, scale } = options;
  const host = source.document.createElement('div');
  host.style.cssText = `width:${width}px;height:${height}px;`;
  const chart = source.create(host, figure, scale);
  try {
    await chart.ready;
    await patternsReady();
    const root = chart.vectorRoot?.();
    if (!root) throw new Error('toImage: this renderer cannot export SVG');
    const fonts = new SvgFonts(source.document.baseURI);
    const layers = [background(0, 0, width, height, root.background)];
    const painters = chart.painters?.() ?? [];
    let overlays = painters;
    if (exportUnderlays) {
      const underlays = painters.filter((painter) => painter.underlay);
      if (underlays.length) {
        const underlay = await composite(source.document, root.canvas, width, underlays, true);
        layers.push(image(png(underlay), 'DOM subplot background', width, height));
        overlays = painters.filter((painter) => !painter.underlay);
      }
    }
    // The PDF raster scale must not change where the vector rectangle writer snaps edges.
    const vectorPixelRatio = target === 'pdf' ? 1 : root.pixelRatio;
    for (const vp of root.viewports) {
      layers.push(viewportMarkup(root, vp, fonts, width, height, vectorPixelRatio, target));
    }
    if (overlays.length) {
      const overlay = await composite(source.document, root.canvas, width, overlays, true);
      layers.push(image(png(overlay), 'DOM trace overlay', width, height));
    }
    const faces = await fonts.resolve();
    const styles = target === 'svg' ? svgFontStyles(faces) : '';
    // PDF consumes the fonts directly and uses `scale` only for the raster layers.
    const documentScale = target === 'svg' ? scale : 1;
    const description =
      target === 'svg' ? await chart.describe?.().catch(() => undefined) : undefined;
    const labels = description
      ? `<title>${xml(description.label)}</title><desc>${xml(description.overview || description.summary)}</desc>`
      : '';
    // SVG images otherwise hint glyphs to the pixel grid. The chart draws its text at fractional positions.
    const textRendering = target === 'svg' ? ' text-rendering="geometricPrecision"' : '';
    const markup = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width * documentScale}" height="${height * documentScale}" viewBox="0 0 ${width} ${height}"${textRendering}>${labels}${styles}${layers.join('')}</svg>`;
    return { markup, fonts: faces };
  } finally {
    chart.destroy();
  }
}

export async function renderSvg(
  source: ExportSource,
  figure: FigureInput,
  options: SvgSize & { readonly imageDataOnly: boolean },
): Promise<string> {
  const { markup } = await renderSvgDocument(source, figure, options, 'svg');
  const data = encodeBase64(new TextEncoder().encode(markup));
  return options.imageDataOnly ? data : `data:image/svg+xml;base64,${data}`;
}
