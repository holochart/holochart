import { minify } from 'terser';

type Chunk = { type: 'chunk'; code: string };
type Asset = { type: 'asset'; source: string | Uint8Array };

/**
 * A final compression pass on the 2D classic entry. Terser can shorten local identifiers for
 * the combined program. Keep global names, properties, source mappings and license comments.
 */
export function classicCompressPlugin() {
  const file = 'holochart.iife.min.js';
  const mapFile = `${file}.map`;
  return {
    name: 'holochart:classic-compress',
    async generateBundle(_output: unknown, bundle: Record<string, Chunk | Asset>) {
      const entry = bundle[file];
      const index = bundle[mapFile];
      if (entry?.type !== 'chunk' || index?.type !== 'asset')
        throw new Error(
          'The classic compression pass needs the minified entry and its source map.',
        );
      const result = await minify(
        { [file]: entry.code },
        {
          ecma: 2022,
          compress: { passes: 4 },
          mangle: { toplevel: false },
          format: { comments: 'some' },
          sourceMap: {
            content:
              typeof index.source === 'string'
                ? index.source
                : new TextDecoder().decode(index.source),
            filename: file,
            url: mapFile,
          },
        },
      );
      if (!result.code || typeof result.map !== 'string')
        throw new Error('The classic compression pass did not produce a script and map.');
      entry.code = result.code;
      index.source = result.map;
    },
  };
}
