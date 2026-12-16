import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
  createRenderer,
  type FigureJson,
  type RendererOptions,
  type RenderOptions,
} from './index.ts';

function attribute(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

/** Write the poster images and an HTML preview that also supplies markup for `<holo-chart>`. */
export async function writePoster(
  directory: string,
  figure: FigureJson,
  options: RendererOptions,
  rendering: Pick<RenderOptions, 'width' | 'height' | 'transparent'>,
): Promise<void> {
  const renderer = createRenderer(options);
  try {
    const svg = await renderer.render(figure, { ...rendering, format: 'svg' });
    const markup = svg.toString('utf8');
    const dimensions = /^<svg\b[^>]*\bwidth="([\d.]+)" height="([\d.]+)"/.exec(markup);
    if (!dimensions) throw new Error('Could not read the poster dimensions from the SVG export');
    const [, width, height] = dimensions;
    const { label, overview, summary } = await renderer.describe(figure);
    const alt = attribute([label, overview || summary].filter(Boolean).join('. '));
    const vector = !markup.includes(' data-holochart-raster=');
    const image = vector ? 'poster.svg' : 'poster.webp';
    const retina = 'poster@2x.webp';
    const srcset = vector ? '' : ` srcset="${image} 1x, ${retina} 2x"`;
    const html = `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${attribute(label)}</title>
<img slot="poster" src="${image}"${srcset} width="${width}" height="${height}" alt="${alt}">
</html>
`;
    const raster = { ...rendering, format: 'webp', losslessWebp: true } as const;
    const base = vector ? svg : await renderer.render(figure, raster);
    const high = vector ? undefined : await renderer.render(figure, { ...raster, scale: 2 });

    // Render before creating the new directory, and publish the markup after its assets exist.
    await mkdir(directory);
    await writeFile(join(directory, image), base, { flag: 'wx' });
    if (high) await writeFile(join(directory, retina), high, { flag: 'wx' });
    await writeFile(join(directory, 'index.html'), html, { flag: 'wx' });
  } finally {
    await renderer.close();
  }
}
