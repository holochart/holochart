import { writeFile } from 'node:fs/promises';
import { basename } from 'node:path';
import { DOMParser } from '@xmldom/xmldom';
import { createRenderer, type RendererOptions, type RenderOptions } from './index.ts';

type PosterOptions = Pick<RenderOptions, 'width' | 'height' | 'transparent'> & RendererOptions;

function html(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

function imageUrl(file: string): string {
  return './' + encodeURIComponent(basename(file));
}

/** Write an SVG or a WebP pair, plus a fragment with a sized host and accessible poster. */
export async function writePoster(
  figure: string,
  stem: string,
  options: PosterOptions,
): Promise<void> {
  const { timeout, untrusted, executablePath, ...geometry } = options;
  const renderer = createRenderer({ timeout, untrusted, executablePath });
  try {
    // Inspect the actual export instead of guessing from trace names. It marks 3D, unsupported
    // primitives and DOM overlays as raster images. Keep fully vector charts as SVG.
    const svg = await renderer.render(figure, { ...geometry, format: 'svg' });
    const xml = new DOMParser().parseFromString(svg.toString('utf8'), 'image/svg+xml');
    const root = xml.documentElement;
    const width = Number(root?.getAttribute('width'));
    const height = Number(root?.getAttribute('height'));
    if (!(Number.isFinite(width) && width > 0 && Number.isFinite(height) && height > 0))
      throw new Error('The SVG export did not report the poster dimensions');
    const label = root?.getElementsByTagName('title')[0]?.textContent?.trim();
    const overview = root?.getElementsByTagName('desc')[0]?.textContent?.trim();
    const alt = [label, overview && overview !== label ? overview : undefined]
      .filter(Boolean)
      .join(' — ');
    if (!alt) throw new Error('The export did not describe the poster');
    const raster = Array.from(root?.getElementsByTagName('image') ?? []).some((image) =>
      image.hasAttribute('data-holochart-raster'),
    );
    const file = `${stem}.${raster ? 'webp' : 'svg'}`;
    let srcset = '';
    if (raster) {
      const retina = `${stem}@2x.webp`;
      const [one, two] = await Promise.all([
        // Chromium's maximum-quality WebP is lossless. Don't introduce ringing on small text
        // or sharp color boundaries when the poster needs to match the live canvas.
        renderer.render(figure, { ...geometry, format: 'webp', scale: 1, quality: 1 }),
        renderer.render(figure, { ...geometry, format: 'webp', scale: 2, quality: 1 }),
      ]);
      await Promise.all([writeFile(file, one), writeFile(retina, two)]);
      srcset = ` srcset="${imageUrl(file)} 1x, ${imageUrl(retina)} 2x"`;
    } else {
      await writeFile(file, svg);
    }
    await writeFile(
      `${stem}.html`,
      `<style>
.holochart-poster-host > [data-holochart-poster] {
  position: absolute; inset: 0; width: 100%; height: 100%; display: block;
  object-fit: contain; z-index: 1002; pointer-events: none;
}
.holochart-poster-host[data-holochart-poster-pending] > :not([data-holochart-poster]) {
  visibility: hidden;
}
</style>
<div class="holochart-poster-host" style="position:relative;width:${width}px;max-width:100%;aspect-ratio:${width}/${height}">
  <img data-holochart-poster src="${imageUrl(file)}"${srcset} alt="${html(alt)}" width="${width}" height="${height}">
</div>
`,
    );
  } finally {
    await renderer.close();
  }
}
