import { describe, expect, it } from 'vitest';
import { PNG } from 'pngjs';
import { addRasterMetadata } from './raster-metadata.ts';

describe('raster metadata', () => {
  it('keeps PNG pixels and escapes the XMP text', () => {
    const rgba = Buffer.from([8, 37, 255, 128, 120, 0, 3, 255]);
    const png = Object.assign(new PNG({ width: 2, height: 1 }), { data: rgba, gamma: 0 });
    const image = PNG.sync.write(png);
    const withMetadata = Buffer.from(addRasterMetadata(image, 'png', 'A & B < C', 'Q4 > Q3', 2, 1));
    const chunkSize = withMetadata.readUInt32BE(33);
    const beforePixels = withMetadata.toString('utf8', 37, 41 + chunkSize);
    expect(beforePixels.startsWith('iTXtXML:com.adobe.xmp\0\0\0\0\0')).toBe(true);
    expect(beforePixels).toContain('A &amp; B &lt; C');
    expect(beforePixels).toContain('Q4 &gt; Q3');
    expect(PNG.sync.read(withMetadata).data).toEqual(rgba);
  });

  it('preserves JPEG APP0 and places a bounded XMP packet in APP1', () => {
    const jpeg = Buffer.from('ffd8ffe000064a464946ffd9', 'hex');
    const output = Buffer.from(
      addRasterMetadata(jpeg, 'jpeg', '🙂'.repeat(300), '&'.repeat(20_000), 4, 2),
    );
    expect(output.subarray(0, 10)).toEqual(jpeg.subarray(0, 10));
    expect(output.readUInt16BE(10)).toBe(0xffe1);
    expect(output.readUInt16BE(12)).toBe(output.length - 14);
    expect(output.toString('utf8', 14)).toContain('🙂'.repeat(249) + '…');
    expect(output.subarray(-2)).toEqual(jpeg.subarray(-2));
  });

  it('promotes simple WebP headers while preserving the alpha hint and bitstream', () => {
    const simple = Buffer.alloc(26);
    simple.write('RIFF');
    simple.writeUInt32LE(18, 4);
    simple.write('WEBPVP8L', 8);
    simple.writeUInt32LE(5, 16);
    simple.set([0x2f, 0, 0, 0, 0x10], 20);
    const output = Buffer.from(
      addRasterMetadata(simple, 'webp', 'Chart', 'Chart with data', 513, 260),
    );
    expect(output.readUInt32LE(4)).toBe(output.length - 8);
    expect(output.toString('ascii', 12, 16)).toBe('VP8X');
    expect(output[20]).toBe(0x14);
    expect(output.readUIntLE(24, 3)).toBe(512);
    expect(output.readUIntLE(27, 3)).toBe(259);
    expect(output.subarray(30, 44)).toEqual(simple.subarray(12));
    expect(output.toString('ascii', 44, 48)).toBe('XMP ');
    expect(output.length % 2).toBe(0);
  });
});
