import type { ToImageOptions } from '@mk7s/holochart-runtime';

const PNG = 'image/png';
const SVG = 'image/svg+xml';
const SLIDE = { width: 1920, height: 1080 };
export type SlideLook = Pick<ToImageOptions, 'preset' | 'projection'>;
export type SlideImage = SlideLook & {
  format: 'png' | 'svg';
  width?: number;
  height?: number;
  scale: number;
};
type Draw = (options: SlideImage) => Promise<string>;

/** Native SVG clipboard data is optional, even in browsers that can copy a PNG. */
export function canCopySlideSvg(doc: Document): boolean {
  return doc.defaultView?.ClipboardItem?.supports?.(SVG) === true;
}

/** Call directly from a click. Clipboard.write keeps the activation while the images render. */
export async function copySlideImages(
  doc: Document,
  draw: Draw,
  pngOnly = false,
  look: SlideLook = {},
) {
  const view = doc.defaultView;
  if (!view?.navigator.clipboard?.write || !view.ClipboardItem) {
    throw new Error('Image copying is not available in this browser or context.');
  }
  const blob = async (format: 'png' | 'svg', type: string, scale: number) => {
    const url = await draw({ ...(look.preset ? look : SLIDE), format, scale });
    const prefix = `data:${type};base64,`;
    if (!url.startsWith(prefix)) throw new Error(`Expected a ${type} export.`);
    // No fetch(data:) so this also works under a strict connect-src policy.
    const decoded = Uint8Array.from(view.atob(url.slice(prefix.length)), (char) =>
      char.charCodeAt(0),
    );
    return new Blob([decoded], { type });
  };
  const svg = !pngOnly && canCopySlideSvg(doc);
  const pngImage = Promise.resolve().then(() => blob('png', PNG, 2));
  // The vector path can need a temporary render context too. Finish the PNG first.
  const images: Record<string, Promise<Blob>> = svg
    ? { [SVG]: pngImage.then(() => blob('svg', SVG, 1)), [PNG]: pngImage }
    : { [PNG]: pngImage };
  const rendered = Promise.all(Object.values(images));
  // A blocked or unavailable clipboard need not consume the representation promises.
  void rendered.catch(() => {});
  await Promise.all([view.navigator.clipboard.write([new view.ClipboardItem(images)]), rendered]);
  return svg ? 'png+svg' : 'png';
}

/** A denied write requires a new gesture, so offer an explicit PNG-only retry. */
export async function copySlideWithFeedback(
  doc: Document,
  draw: Draw,
  pngOnly: boolean,
  look?: SlideLook,
) {
  try {
    const formats = await copySlideImages(doc, draw, pngOnly, look);
    return { message: formats === 'png+svg' ? 'SVG and PNG copied.' : 'PNG copied.', retry: false };
  } catch {
    const retry = !pngOnly && canCopySlideSvg(doc);
    return {
      retry,
      message: retry
        ? 'Could not copy both formats. Try copying the PNG alone or download an image.'
        : 'Could not copy the slide. Download PNG or SVG instead.',
    };
  }
}
