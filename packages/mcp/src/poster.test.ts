import { Buffer } from 'node:buffer';
import { expect, it } from 'vitest';
import { addRasterMetadata } from '../../runtime/src/export/raster-metadata.ts';
import { posterHtml } from './poster.ts';

it('uses the PNG export’s accessible name and escapes it for an HTML attribute', () => {
  const header = Buffer.alloc(33);
  Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(header);
  const png = Buffer.from(addRasterMetadata(header, 'png', 'R&D < "target"', 'caption', 640, 400));
  const data = png.toString('base64');
  expect(posterHtml(png, data, 640, 400)).toBe(
    `<img data-holochart-poster src="data:image/png;base64,${data}" alt="R&amp;D &lt; &quot;target&quot;" width="640" height="400" style="max-width:100%;height:auto">`,
  );
});
