import { gunzipSync } from 'fflate';
import { decompress } from 'fzstd';
// The package's bare name means a version that imports `fs` wherever a bundler doesn't set the
// `browser` condition, such as a worker in a server build. This path has no such version.
import { parquetMetadata, parquetRead, parquetSchema } from 'hyparquet/src/index.js';
import { lz4Block } from './lz4.ts';

/** 64-bit integers become numbers, as everywhere else in a figure. */
const plain = (value: unknown): unknown => (typeof value === 'bigint' ? Number(value) : value);

/** Columns of a Parquet file, plain or compressed with Snappy, gzip, Zstandard or LZ4. */
export async function parquetFile(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<Record<string, unknown>> {
  const file = bytes.buffer;
  const metadata = parquetMetadata(file);
  const rows = Number(metadata.num_rows);
  const columns = new Map<string, unknown[]>(
    parquetSchema(metadata).children.map((c) => [
      c.element.name,
      new Array<unknown>(rows).fill(null),
    ]),
  );
  await parquetRead({
    file,
    metadata,
    // A geometry has no place in a column: it reads as missing.
    geoparquet: false,
    parsers: { geometryFromBytes: () => null, geographyFromBytes: () => null },
    compressors: {
      GZIP: (input) => gunzipSync(input),
      LZ4_RAW: lz4Block,
      ZSTD: (input, length) => decompress(input, new Uint8Array(length)),
    },
    onChunk({ columnName, columnData, rowStart }) {
      const column = columns.get(columnName);
      if (!column) return;
      for (let i = 0; i < columnData.length; i++)
        column[rowStart + i] = plain(columnData[i]) ?? null;
    },
  });
  return Object.fromEntries(columns);
}
