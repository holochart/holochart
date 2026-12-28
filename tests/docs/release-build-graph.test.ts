import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { releaseBuildGraph } from '../../apps/docs/.vitepress/plugins/release-build-graph.ts';

interface GlobPlugin {
  name: string;
  hotUpdate(this: unknown, change: { type: string; file: string; modules: unknown[] }): unknown;
}

/** The Vite that VitePress bundles the site with, not the workspace's own. */
async function docsVite() {
  const docs = createRequire(new URL('../../apps/docs/package.json', import.meta.url));
  const vitepress = createRequire(docs.resolve('vitepress/package.json'));
  const root = path.dirname(vitepress.resolve('vite/package.json'));
  return (await import(pathToFileURL(path.join(root, 'dist/node/index.js')).href)) as {
    build(config: object): Promise<unknown>;
  };
}

describe('releaseBuildGraph', () => {
  let root: string;
  beforeAll(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'holochart-glob-'));
    await writeFile(path.join(root, 'main.js'), `console.log(import.meta.glob('./part-*.js'));`);
    await writeFile(path.join(root, 'part-a.js'), 'export default 1;');
  });
  afterAll(() => rm(root, { recursive: true, force: true }));

  /** Whether Vite's plugin still holds the build's matches once the bundle is closed. */
  async function keepsMatches(plugins: object[]): Promise<boolean> {
    const { build } = await docsVite();
    let glob: GlobPlugin | undefined;
    let environment: object | undefined;
    await build({
      root,
      configFile: false,
      logLevel: 'silent',
      build: { write: false, rollupOptions: { input: path.join(root, 'main.js') } },
      plugins: [
        ...plugins,
        {
          name: 'probe',
          configResolved(config: { plugins: GlobPlugin[] }) {
            glob = config.plugins.find((plugin) => plugin.name === 'vite:import-glob');
          },
          buildStart(this: { environment: object }) {
            environment = this.environment;
          },
        },
      ],
    });
    // The plugin looks a new file up in the matches of its environment, if it has any left.
    const getModuleById = vi.fn();
    const moduleGraph = { getModuleById };
    Object.defineProperty(environment!, 'moduleGraph', { value: moduleGraph });
    const file = path.join(root, 'part-b.js');
    glob!.hotUpdate.call({ environment }, { type: 'create', file, modules: [] });
    return getModuleById.mock.calls.length > 0;
  }

  it("clears the glob matches that keep a finished build's modules in memory", async () => {
    expect(await keepsMatches([])).toBe(true);
    expect(await keepsMatches([releaseBuildGraph()])).toBe(false);
  });

  it('fails when Vite no longer has the plugin it clears', () => {
    expect(() => releaseBuildGraph().configResolved({ plugins: [] })).toThrow('vite:import-glob');
  });
});
