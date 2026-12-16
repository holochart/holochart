import { inflateRawSync } from 'node:zlib';

/** Read a local ZIP entry in a generated export without depending on the writer. */
export function zipEntry(bytes: Buffer, entry: string): Buffer {
  for (let i = 0; i + 30 <= bytes.length && bytes.readUInt32LE(i) === 0x04034b50;) {
    const length = bytes.readUInt32LE(i + 18);
    const endName = i + 30 + bytes.readUInt16LE(i + 26);
    const start = endName + bytes.readUInt16LE(i + 28);
    if (bytes.toString('utf8', i + 30, endName) === entry) {
      const packed = bytes.subarray(start, start + length);
      return bytes.readUInt16LE(i + 8) === 8 ? inflateRawSync(packed) : packed;
    }
    i = start + length;
  }
  throw new Error(`Missing ZIP entry ${entry}`);
}
