import { isPlainObject, type FigureInput } from '@mk7s/holochart-core';
import { accessibleText } from '../a11y/text.ts';
import { encodeBase64 } from './binary.ts';
import { PPTX_MIME, writePresentation, type PictureSlide } from './presentation-file.ts';
import type { ExportSource, ToImageOptions } from './types.ts';

type Draw = (source: ExportSource, options: ToImageOptions) => Promise<string>;

function data(bytes: string): Uint8Array {
  return Uint8Array.from(atob(bytes), (c) => c.charCodeAt(0));
}

function shareLink(text: string | null | undefined): URL | undefined {
  if (text == null) return;
  const url = new URL(text);
  if ((url.protocol !== 'https:' && url.protocol !== 'http:') || url.username || url.password) {
    throw new TypeError('PowerPoint share links must be HTTP(S) URLs without credentials');
  }
  return url;
}

async function describe(source: ExportSource, width: number, height: number) {
  const host = source.document.createElement('div');
  host.style.cssText = `width:${width}px;height:${height}px;`;
  const input = source.figure;
  const layout = isPlainObject(input.layout) ? input.layout : {};
  const config = isPlainObject(input.config) ? input.config : {};
  const chart = source.create(
    host,
    {
      ...input,
      layout: { ...layout, width, height },
      config: {
        ...config,
        staticPlot: true,
        responsive: false,
        displayModeBar: false,
        a11y: { summaries: true, dataTable: false },
      },
    } as FigureInput,
    1,
  );
  try {
    await chart.ready;
    return await chart.describe?.();
  } finally {
    chart.destroy();
  }
}

/** Render each slide through the same SVG and PNG exporters used for standalone pictures. */
export async function renderDeck(
  sources: readonly ExportSource[],
  options: ToImageOptions,
  draw: Draw,
) {
  const preset = options.preset ?? 'slide-16:9';
  const fourByThree = preset === 'slide-4:3';
  const dimension = (value: number | null | undefined, defaultValue: number) => {
    if (value == null) return defaultValue;
    if (!Number.isFinite(value) || value < 1)
      throw new RangeError('PowerPoint chart dimensions must be positive finite numbers');
    return Math.round(value);
  };
  const width = dimension(options.width, fourByThree ? 1440 : 1920);
  const height = dimension(options.height, 1080);
  if (
    options.shareUrls != null &&
    (!Array.isArray(options.shareUrls) || options.shareUrls.length !== sources.length)
  ) {
    throw new RangeError('PowerPoint shareUrls must match the number of figures');
  }
  const urls = options.shareUrls?.map(shareLink);
  const slides: PictureSlide[] = [];
  for (const [i, source] of sources.entries()) {
    const input = source.figure.layout;
    const layout = isPlainObject(input) ? input : {};
    const title = layout['title'];
    const name = accessibleText(isPlainObject(title) ? title['text'] : title);
    const summary = await describe(source, width, height);
    const detail = summary?.overview || summary?.traces.slice(0, 2).join(' ');
    const alt =
      [summary?.summary, detail].filter(Boolean).join(' ') || summary?.label || name || 'Chart';
    const url = urls?.[i];
    const notes = url ? [alt, `Shared chart: ${url.href}`] : [alt];
    // Private fragments and preview or embed URLs stay as plain text in the notes.
    const pictureLink =
      url &&
      /\/c\/[\w-]{43}$/.test(url.pathname) &&
      !url.href.includes('#') &&
      !url.href.includes('?')
        ? url.href
        : undefined;
    // The title remains editable in the slide, rather than being burned into the chart twice.
    const margin = isPlainObject(layout['margin']) ? layout['margin'] : {};
    const padding = Math.max(
      80,
      Math.min(Math.min(width, height) / 6, options.projection === 'large' ? 152 : 120),
    );
    const edge = (side: string, min: number) => {
      const value = margin[side];
      return typeof value === 'number' && Number.isFinite(value) ? Math.max(min, value) : min;
    };
    const picture = {
      ...source,
      figure: {
        ...source.figure,
        layout: {
          ...layout,
          title: { text: '' },
          // Projector-size axis titles and auto-expanded legends need space inside the image.
          margin: {
            ...margin,
            l: edge('l', padding),
            b: edge('b', padding),
            r: edge('r', padding),
            gutter: edge('gutter', 24),
          },
        },
      },
    };
    const layoutOptions = { ...options, width, height, preset, imageDataOnly: true };
    const png = data(await draw(picture, { ...layoutOptions, format: 'png' }));
    const vector = data(await draw(picture, { ...layoutOptions, format: 'svg', scale: 1 }));
    // Keep the look on the picture itself so a refresh can restore it even after a slide resize.
    // These inert SVG attributes don't affect standalone exports or add an OOXML relationship.
    const svg = new TextEncoder().encode(
      new TextDecoder()
        .decode(vector)
        .replace(
          /^<svg(?=[\s>])/,
          `<svg data-holochart-preset="${fourByThree ? 'slide-4:3' : 'slide-16:9'}" data-holochart-projection="${options.projection === 'large' ? 'large' : 'standard'}"`,
        ),
    );
    slides.push({
      title: name,
      alt,
      notes,
      width,
      height,
      png,
      svg,
      ...(pictureLink && { pictureLink }),
    });
  }
  const bytes = encodeBase64(writePresentation(slides, fourByThree));
  return options.imageDataOnly ? bytes : `data:${PPTX_MIME};base64,${bytes}`;
}
