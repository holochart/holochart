/** Insert XMP without decoding or re-encoding the pixels. Only called for canvas exports. */
const utf8 = new TextEncoder();

function join(...parts: Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((n, part) => n + part.length, 0));
  let pos = 0;
  for (const part of parts) {
    out.set(part, pos);
    pos += part.length;
  }
  return out;
}

function xmlText(text: string, limit: number): string {
  const sample = text.trim().slice(0, 2 * (limit + 1));
  const chars = Array.from(sample);
  const value = chars.length > limit ? chars.slice(0, limit - 1).join('') + '…' : sample;
  return value
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/gu, '') // eslint-disable-line no-control-regex -- XML 1.0
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function xmp(alt: string, caption: string): Uint8Array {
  // IPTC recommends brief alt text. The longer caption fits a JPEG APP1 segment even after
  // UTF-8 and XML escaping (at most 5 bytes per code point before this packet's fixed fields).
  const language = (value: string) =>
    `<rdf:Alt><rdf:li xml:lang="x-default">${value}</rdf:li></rdf:Alt>`;
  return utf8.encode(
    '<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#">' +
      '<rdf:Description rdf:about="" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:Iptc4xmpCore="http://iptc.org/std/Iptc4xmpCore/1.0/xmlns/">' +
      `<Iptc4xmpCore:AltTextAccessibility>${language(xmlText(alt, 250))}</Iptc4xmpCore:AltTextAccessibility>` +
      `<dc:description>${language(xmlText(caption, 8192))}</dc:description></rdf:Description></rdf:RDF></x:xmpmeta>`,
  );
}

function crc32(bytes: Uint8Array): number {
  let crc = -1;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (-(crc & 1) & 0xedb8_8320);
  }
  return (crc ^ -1) >>> 0;
}

function png(bytes: Uint8Array, packet: Uint8Array, view: DataView): Uint8Array {
  // PNG signature and the mandatory 13-byte IHDR chunk. The encoder has no existing XMP.
  if (
    bytes.length < 33 ||
    view.getUint32(0) !== 0x8950_4e47 ||
    view.getUint32(4) !== 0x0d0a_1a0a ||
    view.getUint32(8) !== 13 ||
    view.getUint32(12) !== 0x4948_4452
  )
    return bytes;
  // Keyword terminator, uncompressed flag, compression method, and empty language/translation.
  const payload = join(utf8.encode('iTXtXML:com.adobe.xmp\0\0\0\0\0'), packet);
  const chunk = new Uint8Array(8 + payload.length);
  const header = new DataView(chunk.buffer);
  header.setUint32(0, payload.length - 4);
  chunk.set(payload, 4);
  header.setUint32(chunk.length - 4, crc32(payload));
  return join(bytes.subarray(0, 33), chunk, bytes.subarray(33));
}

function jpeg(bytes: Uint8Array, packet: Uint8Array, view: DataView): Uint8Array {
  if (bytes.length < 4 || view.getUint16(0) !== 0xffd8) return bytes;
  let pos = 2;
  // Keep leading application segments, particularly a JFIF APP0 marker, in their original order.
  while (pos + 4 <= bytes.length && (view.getUint16(pos) & 0xfff0) === 0xffe0) {
    const length = view.getUint16(pos + 2);
    if (length < 2 || pos + 2 + length > bytes.length) return bytes;
    pos += 2 + length;
  }
  const payload = join(utf8.encode('http://ns.adobe.com/xap/1.0/\0'), packet);
  const length = payload.length + 2;
  const header = Uint8Array.of(0xff, 0xe1, length >>> 8, length & 255);
  return join(bytes.subarray(0, pos), header, payload, bytes.subarray(pos));
}

function webpChunk(type: string, payload: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(8 + payload.length + (payload.length % 2));
  chunk.set(utf8.encode(type));
  new DataView(chunk.buffer).setUint32(4, payload.length, true);
  chunk.set(payload, 8);
  return chunk;
}

function webp(
  bytes: Uint8Array,
  packet: Uint8Array,
  view: DataView,
  width: number,
  height: number,
): Uint8Array {
  if (
    bytes.length < 20 ||
    view.getUint32(0) !== 0x5249_4646 ||
    view.getUint32(8) !== 0x5745_4250 ||
    view.getUint32(4, true) !== bytes.length - 8
  )
    return bytes;
  const type = view.getUint32(12);
  let features: Uint8Array;
  let body = 12;
  if (type === 0x5650_3858) {
    // VP8X already present (for example, lossless alpha or ICC).
    if (bytes.length < 30 || view.getUint32(16, true) !== 10) return bytes;
    features = bytes.slice(12, 30);
    features[8] = features[8]! | 4;
    body = 30;
  } else {
    const lossless = type === 0x5650_384c;
    if (lossless ? bytes.length < 25 || bytes[20] !== 0x2f : type !== 0x5650_3820) return bytes;
    const ext = new Uint8Array(10);
    // VP8L packs alpha-use into bit 28 of the 32-bit header, after the 0x2f signature.
    ext[0] = 4 | (lossless ? bytes[24]! & 0x10 : 0);
    for (let i = 0; i < 3; i++) {
      ext[4 + i] = ((width - 1) >>> (8 * i)) & 255;
      ext[7 + i] = ((height - 1) >>> (8 * i)) & 255;
    }
    features = webpChunk('VP8X', ext);
  }
  const out = join(
    bytes.subarray(0, 12),
    features,
    bytes.subarray(body),
    webpChunk('XMP ', packet),
  );
  new DataView(out.buffer).setUint32(4, out.length - 8, true);
  return out;
}

export function addRasterMetadata(
  bytes: Uint8Array,
  format: 'png' | 'jpeg' | 'webp',
  alt: string,
  caption: string,
  width: number,
  height: number,
): Uint8Array {
  const packet = xmp(alt, caption);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (format === 'png') return png(bytes, packet, view);
  if (format === 'jpeg') return jpeg(bytes, packet, view);
  return webp(bytes, packet, view, width, height);
}
