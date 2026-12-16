import { minify } from 'terser';

type Chunk = { type: 'chunk'; code: string };
type Asset = { type: 'asset'; source: string | Uint8Array };

/**
 * A final compression pass on a classic entry. Terser can shorten local identifiers for
 * the combined program while preserving global names, properties, mappings and license comments.
 */
export function classicCompressPlugin(
  file: string,
  { sourcemap = true }: { sourcemap?: boolean } = {},
) {
  const mapFile = `${file}.map`;
  return {
    name: 'holochart:classic-compress',
    async generateBundle(_output: unknown, bundle: Record<string, Chunk | Asset>) {
      const entry = bundle[file];
      const index = sourcemap ? bundle[mapFile] : undefined;
      if (entry?.type !== 'chunk' || (sourcemap && index?.type !== 'asset'))
        throw new Error(
          `The classic compression pass needs ${file}${sourcemap ? ' and its source map' : ''}.`,
        );
      const compress = async (code: string, map: string | undefined, rename: boolean) => {
        const result = await minify(
          { [file]: code },
          {
            ecma: 2022,
            compress: { passes: rename ? 4 : 1 },
            mangle: rename ? { toplevel: false } : false,
            format: { comments: 'some' },
            sourceMap: map === undefined ? false : { content: map, filename: file, url: mapFile },
          },
        );
        const outputMap = typeof result.map === 'string' ? result.map : undefined;
        if (!result.code || (sourcemap && outputMap === undefined))
          throw new Error(
            `The classic compression pass did not produce ${file}${sourcemap ? ' and its source map' : ''}.`,
          );
        return { code: result.code, map: outputMap };
      };
      const rawMap = index?.type === 'asset' ? index.source : undefined;
      const map =
        rawMap === undefined || typeof rawMap === 'string'
          ? rawMap
          : new TextDecoder().decode(rawMap);
      const renamed = await compress(entry.code, map, true);
      // Run the final simplifications after renaming, retaining the names and chained source map.
      const result = await compress(renamed.code, renamed.map, false);
      entry.code = result.code;
      if (index?.type === 'asset' && result.map !== undefined) index.source = result.map;
    },
  };
}
