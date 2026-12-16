import { createHash, randomUUID } from 'node:crypto';
import { readFile, rename, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { VENDOR_DIR } from '../../bench/src/compare/libraries.ts';

/** Cache a pinned auxiliary asset next to the vendored browser bundles. */
export async function cacheAsset(name: string, source: string, sha256: string): Promise<string> {
  const file = path.join(VENDOR_DIR, name);
  const matchesDigest = (data: Buffer) =>
    createHash('sha256').update(data).digest('hex') === sha256;
  const cached = await readFile(file).catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'ENOENT') throw error;
    return undefined;
  });
  if (cached && matchesDigest(cached)) return file;
  const response = await fetch(source, { signal: AbortSignal.timeout(15_000) });
  if (!response.ok) throw new Error(`Downloading ${name} returned ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!matchesDigest(data)) throw new Error(`${name} does not match the pinned digest`);
  const temp = `${file}.${randomUUID()}`;
  try {
    await writeFile(temp, data);
    await rename(temp, file);
  } finally {
    await rm(temp, { force: true });
  }
  return file;
}
