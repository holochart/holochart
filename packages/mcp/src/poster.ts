import type { Buffer } from 'node:buffer';

const IPTC_XMP = 'iTXtXML:com.adobe.xmp\0\0\0\0\0';

/** The chart exporter puts its uncompressed XMP chunk immediately after the PNG header. */
function pngAlt(png: Buffer): string {
  if (
    png.length >= 41 &&
    png.subarray(0, 8).toString('hex') === '89504e470d0a1a0a' &&
    png.toString('ascii', 37, 37 + IPTC_XMP.length) === IPTC_XMP
  ) {
    const packet = png.toString(
      'utf8',
      37 + IPTC_XMP.length,
      41 + Math.min(png.readUInt32BE(33), 64 * 1024),
    );
    const raw =
      /<Iptc4xmpCore:AltTextAccessibility><rdf:Alt><rdf:li xml:lang="x-default">([^<]+)<\/rdf:li>/.exec(
        packet,
      )?.[1];
    if (raw)
      return raw.replace(
        /&(amp|lt|gt);/g,
        (_, entity: string) => ({ amp: '&', lt: '<', gt: '>' })[entity]!,
      );
  }
  return 'Static preview of the Holochart figure';
}

export function posterHtml(png: Buffer, data: string, width: number, height: number): string {
  const alt = pngAlt(png)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
  return `<img data-holochart-poster src="data:image/png;base64,${data}" alt="${alt}" width="${width}" height="${height}" style="max-width:100%;height:auto">`;
}
