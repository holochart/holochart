import { minify } from 'terser';

type Chunk = { type: 'chunk'; code: string };
type Asset = { type: 'asset'; source: string | Uint8Array };

/**
 * A final compression pass on a classic entry. Terser can shorten local identifiers for
 * the combined program while preserving global names, properties, mappings and license comments.
 * `rename: false` only simplifies, in one pass: a third of the time, for the all-in-one script.
 */
export function classicCompressPlugin(
  file: string,
  { sourcemap = true, rename = true }: { sourcemap?: boolean; rename?: boolean } = {},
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
      const compress = async (code: string, map: string | undefined, names: boolean) => {
        const result = await minify(
          { [file]: code },
          {
            ecma: 2022,
            compress: { passes: names ? 4 : 1 },
            mangle: names ? { toplevel: false } : false,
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
      const renamed = rename ? await compress(entry.code, map, true) : { code: entry.code, map };
      // Run the final simplifications after renaming, retaining the names and chained source map.
      const result = await compress(renamed.code, renamed.map, false);
      entry.code = result.code;
      if (index?.type === 'asset' && result.map !== undefined) index.source = result.map;
    },
  };
}
