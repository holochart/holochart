import { mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { expect, it } from 'vitest';
import { precompressScripts } from '../../scripts/build/precompress-scripts.ts';

it('emits reproducible Brotli and gzip representations only for the scripts in dist', async () => {
  const dist = await mkdtemp(join(tmpdir(), 'holochart-sidecars-'));
  try {
    const chunkDir = join(dist, 'chunks');
    await mkdir(chunkDir);
    const sources = new Map([
      [join(dist, 'entry.js'), 'import "./chunks/entry.mjs";\n'],
      [join(chunkDir, 'entry.mjs'), 'export default "unmodified";\n'],
      [join(chunkDir, 'legacy.cjs'), 'module.exports = {};\n'],
    ]);
    for (const [file, content] of sources) await writeFile(file, content);
    await writeFile(join(dist, 'entry.js.map'), '{}');
    await writeFile(join(dist, 'entry.d.ts'), 'export {};');

    const encoders = [
      ['.br', brotliDecompressSync],
      ['.gz', gunzipSync],
    ] as const;
    const outputs = new Map<string, Buffer>();
    expect(await precompressScripts(dist)).toBe(sources.size);
    for (const [file, content] of sources) {
      expect(await readFile(file, 'utf8')).toBe(content);
      for (const [suffix, decode] of encoders) {
        const compressed = await readFile(file + suffix);
        expect(decode(compressed).toString()).toBe(content);
        outputs.set(file + suffix, compressed);
      }
    }

    expect(await precompressScripts(dist)).toBe(sources.size);
    for (const [file, original] of outputs) expect(await readFile(file)).toEqual(original);
    expect((await readdir(dist)).sort()).toEqual(
      ['chunks', 'entry.d.ts', 'entry.js', 'entry.js.br', 'entry.js.gz', 'entry.js.map'].sort(),
    );

    const entry = join(dist, 'entry.js');
    await writeFile(entry, 'updated();\n');
    await precompressScripts(dist);
    for (const [suffix, decode] of encoders)
      expect(decode(await readFile(entry + suffix)).toString()).toBe('updated();\n');
  } finally {
    await rm(dist, { force: true, recursive: true });
  }
});
