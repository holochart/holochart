import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const dist = new URL('../dist/', import.meta.url);
const compressBrotli = promisify(brotliCompress);
const compressGzip = promisify(gzip);
const scripts = (await readdir(dist, { recursive: true, withFileTypes: true })).filter(
  (entry) => entry.isFile() && /\.[cm]?js$/.test(entry.name),
);
if (!scripts.length) throw new Error('Build the Holochart scripts before compressing them.');

// Process one script at a time so builds avoid holding copies of all the bundles in memory.
for (const entry of scripts) {
  const file = join(entry.parentPath, entry.name);
  const bytes = await readFile(file);
  const [brotli, gzipped] = await Promise.all([
    compressBrotli(bytes, {
      params: {
        [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
        [constants.BROTLI_PARAM_QUALITY]: 11,
      },
    }),
    compressGzip(bytes, { level: 9 }),
  ]);
  await Promise.all([writeFile(`${file}.br`, brotli), writeFile(`${file}.gz`, gzipped)]);
}
