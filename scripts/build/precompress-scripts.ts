import { readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const gzipScript = promisify(gzip);
const script = /\.(?:js|mjs|cjs)$/;

/** Emit precompressed representations of the final scripts, without rewriting the originals. */
export async function precompressScripts(dir: string): Promise<number> {
  const files = (await readdir(dir, { withFileTypes: true, recursive: true }))
    .filter((entry) => entry.isFile() && script.test(entry.name))
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();

  async function writeSidecars(file: string) {
    const source = await readFile(file);
    const [br, gz] = await Promise.all([
      brotli(source, {
        params: {
          [constants.BROTLI_PARAM_MODE]: constants.BROTLI_MODE_TEXT,
          [constants.BROTLI_PARAM_QUALITY]: 11,
        },
      }),
      gzipScript(source, { level: 9 }),
    ]);
    await Promise.all([writeFile(file + '.br', br), writeFile(file + '.gz', gz)]);
  }

  // Two scripts in flight are enough for the default Node compression pool; do not read all
  // the bundles into memory at once.
  for (let i = 0; i < files.length; i += 2)
    await Promise.all(files.slice(i, i + 2).map(writeSidecars));
  return files.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.argv[2]) throw new Error('Usage: node precompress-scripts.ts <dist>');
  const files = await precompressScripts(process.argv[2]);
  if (!files) throw new Error('No scripts to precompress. Build the package first.');
  console.log(`Wrote Brotli and gzip sidecars for ${files} scripts.`);
}
