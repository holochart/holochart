interface PluginLike {
  name: string;
  buildStart?: unknown;
}

const IMPORT_GLOB = 'vite:import-glob';

/**
 * Frees a finished bundle's module graph. VitePress builds the client bundle, then the server
 * bundle, then renders the pages, in one process. Vite's `import.meta.glob` plugin remembers its
 * matches until its next `buildStart`, and through them the whole Rollup graph: every module and
 * its syntax tree. As each bundle has its own copy of the plugin, that `buildStart` never comes,
 * and both graphs stay in memory while the pages render: the site reached the 12 GiB heap limit
 * that way (2026-12-28). Clear the matches when the bundle closes; only a dev server needs them.
 */
export function releaseBuildGraph() {
  let release: (() => void) | undefined;
  return {
    name: 'holochart-release-build-graph',
    apply: 'build' as const,
    configResolved(config: { plugins: readonly PluginLike[] }) {
      const clear = config.plugins.find((plugin) => plugin.name === IMPORT_GLOB)?.buildStart;
      if (typeof clear !== 'function') {
        throw new Error(
          `Vite's ${IMPORT_GLOB} plugin has no buildStart to clear its matches with. Check whether ` +
            'it still keeps the module graph alive after a build (release-build-graph.ts).',
        );
      }
      release = () => void clear();
    },
    closeBundle() {
      release?.();
    },
  };
}
