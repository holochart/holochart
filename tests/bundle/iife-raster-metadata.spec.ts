import { expect, test } from '@playwright/test';
import { BUNDLE, ORIGIN, requireBuilt, servePage } from './iife-page.ts';

const RASTER = 'holochart-raster.iife.min.js';
const formats = ['png', 'jpeg', 'webp'] as const;

function readXmp(bytes: Buffer, format: (typeof formats)[number]): string {
  if (format === 'png') {
    for (let pos = 8; pos + 12 <= bytes.length;) {
      const length = bytes.readUInt32BE(pos);
      const body = bytes.subarray(pos + 8, pos + 8 + length);
      const keyword = Buffer.from('XML:com.adobe.xmp\0\0\0\0\0');
      if (
        bytes.toString('ascii', pos + 4, pos + 8) === 'iTXt' &&
        body.subarray(0, keyword.length).equals(keyword)
      )
        return body.toString('utf8', keyword.length);
      pos += 12 + length;
    }
  } else if (format === 'jpeg') {
    const namespace = Buffer.from('http://ns.adobe.com/xap/1.0/\0');
    for (let pos = 2; pos + 4 <= bytes.length;) {
      const marker = bytes.readUInt16BE(pos);
      if (marker === 0xffda) break;
      const length = bytes.readUInt16BE(pos + 2);
      if (length < 2) break;
      const body = bytes.subarray(pos + 4, pos + 2 + length);
      if (marker === 0xffe1 && body.subarray(0, namespace.length).equals(namespace))
        return body.toString('utf8', namespace.length);
      pos += 2 + length;
    }
  } else {
    expect(bytes.readUInt32LE(4)).toBe(bytes.length - 8);
    expect(bytes.toString('ascii', 12, 16)).toBe('VP8X');
    expect(bytes[20]! & 4).toBe(4);
    for (let pos = 12; pos + 8 <= bytes.length;) {
      const length = bytes.readUInt32LE(pos + 4);
      if (bytes.toString('ascii', pos, pos + 4) === 'XMP ')
        return bytes.toString('utf8', pos + 8, pos + 8 + length);
      pos += 8 + length + (length % 2);
    }
  }
  throw new Error(`No XMP container found in ${format}`);
}

test('classic raster exports decode and carry chart alt text in PNG, JPEG and WebP', async ({
  page,
}) => {
  requireBuilt(BUNDLE, RASTER);
  const { errors, requests } = await servePage(page);
  await page.goto(`${ORIGIN}/`);
  const description = await page.evaluate(async () => {
    const h = (
      window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
    ).Holochart;
    const chart = await h.newPlot(
      document.getElementById('root')!,
      [{ type: 'bar', y: [2, 7, 3] }],
      {
        title: { text: 'München & West' },
        width: 400,
        height: 300,
      },
    );
    Object.assign(window, { __rasterChart: chart });
    const { label, overview } = (await chart.describe())!;
    return { label, overview };
  });
  expect(description.label).toContain('München & West');
  const rasterRequests = () => requests.filter((url) => url.endsWith(RASTER));
  expect(rasterRequests()).toHaveLength(0);

  for (const format of formats) {
    const { payload, width, height } = await page.evaluate(async (kind) => {
      const { __rasterChart: chart } = window as unknown as {
        __rasterChart: import('../../packages/runtime/src/chart.ts').Chart;
      };
      const payload = await chart.toImage({
        format: kind,
        imageDataOnly: true,
        transparent: kind === 'webp',
      });
      const image = await createImageBitmap(
        await (await fetch(`data:image/${kind};base64,${payload}`)).blob(),
      );
      const { width, height } = image;
      image.close();
      return { payload, width, height };
    }, format);
    expect({ width, height }).toEqual({ width: 400, height: 300 });
    const xmp = readXmp(Buffer.from(payload, 'base64'), format);
    const metadata = await page.evaluate((packet) => {
      const xml = new DOMParser().parseFromString(packet, 'application/xml');
      return {
        alt: xml.getElementsByTagNameNS(
          'http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/',
          'AltTextAccessibility',
        )[0]?.textContent,
        caption: xml.getElementsByTagNameNS('http://purl.org/dc/elements/1.1/', 'description')[0]
          ?.textContent,
      };
    }, xmp);
    expect(metadata.alt).toBe(description.label);
    expect(metadata.caption).toBe(
      description.overview ? `${description.label} ${description.overview}` : description.label,
    );
  }
  expect(rasterRequests()).toHaveLength(1);
  expect(errors).toEqual([]);
});
