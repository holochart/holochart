/**
 * Entry content: what each per-type entry of the full bundle
 * (`@mk7s/holochart/<type>`) puts in an app, bundled from the TypeScript sources with
 * tree shaking, with the packages every entry shares (`/core`'s: core, runtime, render,
 * components, themes) left out.
 *
 * - An entry holds code of its own trace package and of the trace packages that one depends on
 *   (`package.json`), never of another family: the bar entry has no stats, hierarchy or 3D code.
 * - Inside those packages, it holds no code of another trace type than its own (the scatter entry
 *   has no bar, pie or table code), but for the uses listed in {@link CROSS_TYPE}: code one trace
 *   type borrows from another today. That list only shrinks: a new use fails here until it is
 *   added with a reason, and a use that is gone fails until it is removed.
 */
import { readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const BUNDLE = path.join(ROOT, 'packages/holochart');
const manifest = JSON.parse(
  readFileSync(path.join(BUNDLE, 'src/generated/entries.json'), 'utf8'),
) as { types: { type: string; family: string; source: string }[] };

/** The packages of `/core`, which every entry shares: not part of an entry's content. */
const SHARED = /^@mk7s\/holochart-(?:core|runtime|render|components|themes)(?:\/|$)/;

/**
 * Other trace types' code each entry holds, as `<package>/<type directory>`. Each line is a use
 * that crosses trace types today; remove it when the shared code moves to a `shared/` module.
 */
const CROSS_TYPE: Readonly<Record<string, readonly string[]>> = {
  bar: [],
  bar3d: [],
  // Polar bars draw with the cartesian bar and scatter code.
  barpolar: ['traces-basic/bar', 'traces-basic/scatter'],
  // Box and violin points (`boxpoints`) are drawn as scatter markers.
  box: ['traces-basic/scatter'],
  candlestick: [],
  carpet: [],
  cone: ['traces-3d/mesh3d'],
  // Contour and heatmap labels use bar's text helpers.
  contour: ['traces-basic/bar'],
  // Funnels and waterfalls are bars.
  funnel: ['traces-basic/bar'],
  funnelarea: ['traces-basic/bar', 'traces-basic/pie'],
  heatmap: ['traces-basic/bar'],
  histogram: ['traces-basic/bar'],
  histogram2d: [],
  histogram2dcontour: [],
  // Hierarchy traces use pie's text and colors.
  icicle: ['traces-basic/pie'],
  image: [],
  indicator: [],
  isosurface: ['traces-3d/mesh3d', 'traces-3d/streamtube', 'traces-3d/surface', 'traces-3d/volume'],
  mesh3d: [],
  ohlc: [],
  parcats: [],
  parcoords: [],
  pie: [],
  quiver: ['traces-basic/scatter'],
  sankey: [],
  scatter: [],
  scatter3d: ['traces-basic/scatter'],
  scatterpolar: ['traces-basic/scatter'],
  // Ternary subplots share the polar ones' scatter view.
  // `polar` holds the clipping of lines.
  contourcarpet: ['traces-sci/carpet', 'traces-sci/contour'],
  scattercarpet: ['traces-basic/scatter', 'traces-sci/carpet', 'traces-sci/scatterpolar'],
  scattersmith: ['traces-basic/scatter', 'traces-sci/scatterpolar'],
  scatterternary: ['traces-basic/scatter', 'traces-sci/scatterpolar'],
  splom: ['traces-basic/scatter'],
  streamtube: ['traces-3d/isosurface', 'traces-3d/mesh3d'],
  sunburst: ['traces-basic/pie'],
  surface: [],
  table: [],
  treemap: ['traces-basic/pie'],
  violin: ['traces-basic/scatter'],
  volume: ['traces-3d/isosurface', 'traces-3d/mesh3d', 'traces-3d/streamtube', 'traces-3d/surface'],
  waterfall: ['traces-basic/bar'],
};

/** Every trace type of the workspace's packages: the directories that are one type's code. */
const TRACE_TYPES = new Set([
  ...manifest.types.map((t) => t.type),
  ...['graph', 'graph3d', 'chord', 'decisiontree', 'ridgeline', 'horizon', 'beeswarm'],
  ...['scattergeo', 'choropleth', 'scattermap', 'choroplethmap', 'densitymap'],
]);

/** A trace package and the trace packages it depends on, by directory (`traces-basic`, …). */
function familyOf(pkgName: string): Set<string> {
  const dir = pkgName.replace('@mk7s/holochart-', '');
  const pkg = JSON.parse(
    readFileSync(path.join(ROOT, 'packages', dir, 'package.json'), 'utf8'),
  ) as {
    dependencies?: Record<string, string>;
    peerDependencies?: Record<string, string>;
  };
  const deps = Object.keys({ ...pkg.dependencies, ...pkg.peerDependencies })
    .filter((d) => d.startsWith('@mk7s/holochart-traces-'))
    .map((d) => d.replace('@mk7s/holochart-', ''));
  return new Set([dir, ...deps]);
}

/** The part of rolldown's API used here (rolldown is Vite's dependency, not a root one). */
interface Rolldown {
  rolldown(options: Record<string, unknown>): Promise<{
    generate(options: Record<string, unknown>): Promise<{
      output: { type: string; modules?: Record<string, { renderedLength: number }> }[];
    }>;
    close(): Promise<void>;
  }>;
}
let rolldown: Rolldown;

/** The source modules (`packages/<dir>/src/…`) the entry of `type` keeps after tree shaking. */
async function contentOf(source: string): Promise<string[]> {
  const build = await rolldown.rolldown({
    input: path.join(BUNDLE, source),
    platform: 'browser',
    logLevel: 'silent',
    resolve: { conditionNames: ['source', 'import', 'module', 'default'] },
    external: (id: string) =>
      SHARED.test(id) ||
      // npm dependencies (three, flatbush, …) are not a trace family's.
      (!id.startsWith('.') &&
        !path.isAbsolute(id) &&
        !id.startsWith('@mk7s/') &&
        !id.startsWith('\0')),
  });
  try {
    const { output } = await build.generate({ format: 'es' });
    const modules = new Set<string>();
    for (const chunk of output) {
      if (chunk.type !== 'chunk') continue;
      for (const [id, info] of Object.entries(chunk.modules ?? {})) {
        if (info.renderedLength > 0) modules.add(path.relative(path.join(ROOT, 'packages'), id));
      }
    }
    return [...modules].sort();
  } finally {
    await build.close();
  }
}

beforeAll(async () => {
  const vite = realpathSync(fileURLToPath(import.meta.resolve('vite')));
  rolldown = (await import(
    pathToFileURL(createRequire(vite).resolve('rolldown')).href
  )) as Rolldown;
});

describe('per-type entry content', () => {
  it('lists every entry of the manifest', () => {
    expect(Object.keys(CROSS_TYPE).sort()).toEqual(manifest.types.map((t) => t.type).sort());
  });

  it.each(manifest.types)('$type holds its own family only', async ({ type, family, source }) => {
    const modules = await contentOf(source);
    const allowed = familyOf(family);
    const packages = new Set(modules.map((m) => m.split('/')[0]!));
    const foreign = [...packages].filter((p) => p.startsWith('traces-') && !allowed.has(p));
    expect(foreign, `${type}: code of other trace families`).toEqual([]);
    // Code of other trace types, by `<package>/<type directory>`.
    const crossing = new Set<string>();
    for (const m of modules) {
      const [pkg, src, dir] = m.split('/');
      if (!pkg?.startsWith('traces-') || src !== 'src' || !dir) continue;
      if (TRACE_TYPES.has(dir) && dir !== type) crossing.add(`${pkg}/${dir}`);
    }
    expect([...crossing].sort(), `${type}: other trace types' code (CROSS_TYPE)`).toEqual(
      CROSS_TYPE[type],
    );
  });
});
