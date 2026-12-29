const UNUSED =
  /[\\/]node_modules[\\/](?:@uwdata[\\/]wk-geojson[\\/]dist[\\/](?!index)[\w-]+|hyparquet[\\/]src[\\/](?:bloom|geoparquet|wkb|xxhash))\.js$/;

/**
 * Leaves out of the classic scripts what core's `load-arrow.ts` and `load-parquet.ts` never run:
 * geometry columns and Bloom filters. A bundler can't tell, because an option turns them on.
 */
export function datasetReadersPlugin() {
  return {
    name: 'holochart:dataset-readers',
    transform: {
      filter: { id: UNUSED },
      handler(code: string) {
        const names = [
          ...code.matchAll(/^export (?:async )?(?:function\*?|const|class) (\w+)/gm),
          ...code.matchAll(/^export \{([^}]*)\}/gm),
        ].flatMap((match) =>
          match[1]!.split(',').map((name) =>
            name
              .split(/\sas\s/)
              .at(-1)!
              .trim(),
          ),
        );
        return {
          code: names
            .filter(Boolean)
            .map((name) => `export const ${name} = () => undefined;`)
            .join('\n'),
          map: null,
        };
      },
    },
  };
}
