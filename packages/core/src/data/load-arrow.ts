import { CompressionType, setCompressionCodec, tableFromIPC } from '@uwdata/flechette';
import { decompress } from 'fzstd';
import { lz4Frame } from './lz4.ts';

const readOnly = (): never => {
  throw new Error('Holochart does not write Arrow files');
};

/** Columns of an Arrow IPC file or stream (Feather v2 included). Times are `Date` values. */
export function arrowFile(bytes: Uint8Array): Record<string, unknown> {
  setCompressionCodec(CompressionType.LZ4_FRAME, { encode: readOnly, decode: lz4Frame });
  setCompressionCodec(CompressionType.ZSTD, {
    encode: readOnly,
    decode: (input, size) => decompress(input, new Uint8Array(size)),
  });
  return tableFromIPC(bytes, { useDate: true }).toColumns();
}
