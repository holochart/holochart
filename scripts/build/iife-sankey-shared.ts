/**
 * The Sankey code that the hierarchy add-on shares with the Sankey companion script. Both need the
 * layout, the screen model and the hover labels: the add-on for hover, the companion to draw. The
 * add-on puts its copy on `Holochart.__iife.sankey`, so the companion neither ships the code again
 * nor lays a chart out a second time (the model is cached per module).
 *
 * The companion looks the functions up when it calls them, not when it loads: a page, the headless
 * exporter or a notebook may run its script before the add-on's.
 */
const SHARED: Readonly<Record<string, readonly string[]>> = {
  model: ['modelFor', 'pick', 'rgba', 'toScreen'],
  hover: ['hitTest', 'hoverLabels', 'partHoverinfo', 'toHoverPoints', 'traceRect'],
};

/** Statements of the add-on's `sankey/renderer.ts` that share the functions. */
export function sankeySharedSource(): string {
  const imports = Object.entries(SHARED).map(
    ([file, names]) => `import { ${names.join(', ')} } from './${file}.ts';`,
  );
  const names = Object.values(SHARED).flat().join(', ');
  return `${imports.join('\n')}\nHolochart.__iife.sankey = { ${names} };`;
}

/** rolldown plugin of the companion: takes the shared modules from the add-on. */
export function sankeyCompanionPlugin() {
  return {
    name: 'holochart:sankey-companion',
    load: {
      filter: { id: /[\\/]traces-hier[\\/]src[\\/]sankey[\\/](?:model|hover)\.ts$/ },
      handler: (id: string) => {
        const file = /(\w+)\.ts$/.exec(id)![1]!;
        return SHARED[file]!.map(
          (name) => `export const ${name} = (...args) => Holochart.__iife.sankey.${name}(...args);`,
        ).join('\n');
      },
    },
  };
}
