/**
 * The script-tag build's split into a 2D script and a 3D add-on (ADR-015, M6):
 *
 * - `holochart.iife.min.js` (`packages/holochart/src/iife.ts`): the classic core. Its
 *   copy of render keeps the 3D loaders (`loadMeshModule`, `loadLinesMarkers3D`, public API), but
 *   {@link iife2DPlugin} rewrites their dynamic `import()` of the 3D chunks (which a single-file
 *   build would inline) into a lookup of the chunk the add-on provides (`iife/host.ts`), and fails
 *   the build if any 3D module ends up in the script.
 * - The stats, sci, hier, finance and Express scripts use the same sharing and membership
 *   checks. They must not duplicate a core package or another family's shared state.
 * - `holochart-3d.iife.min.js` (`packages/holochart/src/iife-3d.ts`): the 3D package, render's
 *   3D chunks and the native light and mesh material constructors. The presentation effects
 *   use a first-use companion. {@link iife3DAddonPlugin} maps what it shares with the main script
 *   to that script's instances ({@link ADDON_GLOBALS}): `three`, core, the runtime, traces-basic,
 *   components and render (the package, and render's own modules the 3D chunks import by relative
 *   path), so a page has one three.js, one registry and one copy of render's module state. It
 *   checks at build time that every name the add-on imports from them exists on the main script's
 *   side (for the packages read from `Holochart` itself: in the public export list or in
 *   `iife/addon-shared.ts`), and fails the build if the add-on bundles any other module.
 * - `holochart-geo.iife.min.js` (`packages/holochart/src/iife-geo.ts`, ADR-026): the geo package
 *   with its lazy code and its dependencies (d3-geo, d3-geo-projection, topojson-client), built by
 *   {@link iifeGeoAddonPlugin} with the same sharing and the same checks. Its basemap loader is
 *   `chunks.script.ts` (the 1:110m data inlined), and the 1:50m data becomes two JSON files next to
 *   the script ({@link GEO_DATA_FILES}).
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type { AstNode } from './strip-descriptions.ts';
import { loadClassic3DThree, ownsClassic3DThree, resolveClassic3DThree } from './iife-three.ts';

const WORKSPACE_ROOT = path.resolve(import.meta.dirname, '../..');
const RENDER_SRC = path.join(WORKSPACE_ROOT, 'packages/render/src');

/**
 * render's modules that only the lazily loaded 3D chunks use (bundled into the add-on only),
 * with the presentation effects (`layout.effects`), which only 3D scenes and the 2.5D view use.
 */
export const RENDER_3D_MODULE =
  /[\\/]packages[\\/]render[\\/]src[\\/](?:effects[\\/]presentation|primitives[\\/](?:mesh(?:-lazy|-geometry|-material|-shadows|\.glsl)?|lighting(?:-model)?|three-3d-constructors|transparency|lines-markers-3d|line3d(?:-math|\.glsl)?|markers3d|spheres(?:\.glsl)?|depth-sort|blend3d|extrusion(?:-lazy|-geometry|-cartesian|-domain)?|view3d(?:-camera)?))\.ts$/;

/**
 * render modules that the 3D chunks import but render doesn't export (so they can't come from the
 * main script): stateless helpers the add-on may carry its own copy of. Anything stateful must be
 * shared instead — export it from render's index.
 */
const RENDER_COPIED_MODULE =
  /[\\/]packages[\\/]render[\\/]src[\\/](?:precision|core[\\/]dispose)\.ts$/;

/** The 3D package's sources. */
const TRACES_3D_MODULE = /[\\/]packages[\\/]traces-3d[\\/]src[\\/]/;

/**
 * The full bundle's 2.5D and presentation views. Their components stay in the 2D script.
 */
const VIEW3D_VIEW_MODULE =
  /[\\/]packages[\\/]holochart[\\/]src[\\/](?:view3d|effects)[\\/]view\.ts$/;

/** The full bundle's list of the 3D package's public exports, which the add-on puts on the global. */
const SCENE_SHARED_MODULE = /[\\/]packages[\\/]holochart[\\/]src[\\/]iife[\\/]scene-shared\.ts$/;
const EXPORTS_3D_MODULE = /[\\/]packages[\\/]holochart[\\/]src[\\/]exports-3d\.ts$/;

/** The virtual module of the add-on entry that bundles render's 3D chunks (`iife/build.d.ts`). */
const RENDER_3D_CHUNKS = 'holochart-iife:render-3d';
const RENDER_3D_CHUNKS_ID = `\0${RENDER_3D_CHUNKS}`;

/**
 * Where the add-on finds each shared package: expressions on the main script's global (rolldown
 * `output.globals`; the modules are external). `Holochart.__iife` is `iife/host.ts`; of core, the
 * runtime, traces-basic and components the main script has the public exports and the `@internal`
 * ones the add-on needs (`iife/addon-shared.ts`) as properties of `Holochart` itself.
 */
export const ADDON_GLOBALS: Readonly<Record<string, string>> = {
  three: 'Holochart.__iife.three',
  '@mk7s/holochart-core': 'Holochart',
  '@mk7s/holochart-core/worker': 'Holochart',
  '@mk7s/holochart-runtime': 'Holochart',
  '@mk7s/holochart-runtime/view': 'Holochart',
  '@mk7s/holochart-traces-basic': 'Holochart',
  '@mk7s/holochart-components': 'Holochart',
  '@mk7s/holochart-render': 'Holochart.render',
};

/** Runs before an add-on's wrapper reads {@link ADDON_GLOBALS}: fail loudly without the main script. */
export function addonBanner(script: string): string {
  return `if(typeof Holochart!="object"||!Holochart||!Holochart.__iife)throw new Error("[holochart] ${script} needs holochart.iife.min.js loaded first.");`;
}

/** {@link addonBanner} of the 3D add-on. */
export const ADDON_BANNER = addonBanner('holochart-3d.iife.min.js');

/** The slice of rolldown's plugin API used here (rolldown is not resolvable from `scripts/`). */
interface PluginContext {
  parse(code: string, options: { lang: 'ts' }): AstNode;
  error(message: string): never;
  getModuleIds(): IterableIterator<string>;
}

interface Chunk {
  type: 'chunk' | 'asset';
  fileName: string;
  moduleIds?: readonly string[];
}

const relative = (id: string): string => path.relative(WORKSPACE_ROOT, id);

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The loaders' dynamic imports of the 3D chunks, and the chunk names of `iife/host.ts`. */
const LOADERS: Readonly<Record<string, { specifier: string; chunk: string }>> = {
  'mesh-loader.ts': { specifier: './mesh-lazy.ts', chunk: 'mesh' },
  'lines-markers-3d-loader.ts': { specifier: './lines-markers-3d.ts', chunk: 'lines-markers-3d' },
  'extrusion-loader.ts': { specifier: './extrusion-lazy.ts', chunk: 'extrusion' },
  'view-loader.ts': { specifier: './view.ts', chunk: 'view3d' },
  'presentation-loader.ts': { specifier: './presentation.ts', chunk: 'presentation' },
  'effects-loader.ts': { specifier: './view.ts', chunk: 'effects' },
};

/**
 * rolldown plugin of the 2D script (see the module comment). `hostModule`: absolute path of
 * `packages/holochart/src/iife/host.ts`.
 */
export function iife2DPlugin(hostModule: string) {
  return {
    name: 'holochart:iife-2d',
    transform: {
      filter: {
        id: /[\\/](?:render[\\/]src[\\/](?:primitives|effects)|holochart[\\/]src[\\/](?:view3d|effects))[\\/][\w-]+-loader\.ts$/,
      },
      handler(this: PluginContext, code: string, id: string) {
        const loader = LOADERS[path.basename(id)];
        if (!loader) return null;
        const call = `import('${loader.specifier}')`;
        // The dynamic import, not the `typeof import(…)` type of the chunk.
        const calls = [...code.matchAll(new RegExp(`(?<!typeof )${escapeRegExp(call)}`, 'g'))];
        if (calls.length !== 1) {
          this.error(`${relative(id)}: expected one \`${call}\` to route to the 3D add-on.`);
        }
        const at = calls[0]!.index;
        // Same length (padded), and the import appended (imports are hoisted): lines and columns,
        // and with them the sourcemap, stay unchanged.
        const lookup = `__hcLazy3D('${loader.chunk}')`.padEnd(call.length, ' ');
        return {
          code: `${code.slice(0, at)}${lookup}${code.slice(at + call.length)}\nimport { lazy3D as __hcLazy3D } from ${JSON.stringify(hostModule)};\n`,
          map: null,
        };
      },
    },
    generateBundle(this: PluginContext) {
      const bundled = [...this.getModuleIds()].filter(
        (id) =>
          TRACES_3D_MODULE.test(id) || RENDER_3D_MODULE.test(id) || VIEW3D_VIEW_MODULE.test(id),
      );
      if (bundled.length > 0) {
        this.error(
          `the 2D script must not contain 3D code (it belongs in holochart-3d.iife.min.js):\n  ${bundled.map(relative).join('\n  ')}`,
        );
      }
      const families = [...this.getModuleIds()].filter((id) =>
        /[\\/]packages[\\/](?:traces-(?:stats|sci|hier|finance|graph|map)|express)[\\/]src[\\/]/.test(
          id,
        ),
      );
      if (families.length)
        this.error(
          `the classic core contains optional family code:\n  ${families.map(relative).join('\n  ')}`,
        );
    },
  };
}

/** Render's stateless point-index code, which the graph add-on bundles for its worker's fallback. */
const POINT_INDEX_MODULE = /[\\/]packages[\\/]render[\\/]src[\\/]picking(?:\.ts$|[\\/])/;

/** Render's stateless code that appends price bars, which the finance add-on bundles. */
const LINE_APPEND_MODULE =
  /[\\/]packages[\\/]render[\\/]src[\\/](?:line-append|primitives[\\/](?:line-(?:append|buffers)|common))\.ts$/;

/** A shared package the add-on imports from (a key of {@link ADDON_GLOBALS}), if any. */
function sharedPackage(
  source: string,
  importer: string | undefined,
  globals: Readonly<Record<string, string>>,
): string | undefined {
  if (Object.hasOwn(globals, source)) return source;
  if (!importer || !source.startsWith('.')) return undefined;
  if (POINT_INDEX_MODULE.test(importer) || LINE_APPEND_MODULE.test(importer)) return undefined;
  const id = path.resolve(path.dirname(importer), source);
  if (!id.startsWith(RENDER_SRC + path.sep)) return undefined;
  if (RENDER_3D_MODULE.test(id) || RENDER_COPIED_MODULE.test(id)) return undefined;
  // One of render's own modules, imported by a 3D chunk: the main script's copy, through render's
  // public namespace (checked in `buildEnd`).
  return '@mk7s/holochart-render';
}

interface SharedImport {
  pkg: string;
  name: string;
  importer: string;
}

/** Named value imports (and re-exports) of shared packages in one module. */
function sharedImports(
  program: AstNode,
  importer: string,
  globals: Readonly<Record<string, string>>,
  fail: (msg: string) => never,
) {
  const out: SharedImport[] = [];
  for (const node of program['body'] as AstNode[]) {
    const isImport = node.type === 'ImportDeclaration';
    const isReexport =
      (node.type === 'ExportNamedDeclaration' || node.type === 'ExportAllDeclaration') &&
      node['source'] != null;
    if (!isImport && !isReexport) continue;
    if (node['importKind'] === 'type' || node['exportKind'] === 'type') continue;
    const source = (node['source'] as AstNode & { value: string }).value;
    const pkg = sharedPackage(source, importer, globals);
    if (!pkg) continue;
    const where = `${relative(importer)}: '${source}'`;
    if (node.type === 'ExportAllDeclaration') {
      fail(`${where}: \`export *\` from a package shared with the main script; name the exports.`);
    }
    for (const spec of (node['specifiers'] as AstNode[] | undefined) ?? []) {
      if (spec['importKind'] === 'type' || spec['exportKind'] === 'type') continue;
      if (spec.type !== 'ImportSpecifier' && spec.type !== 'ExportSpecifier') {
        fail(`${where}: use named imports from packages shared with the main script.`);
      }
      const key = (spec.type === 'ImportSpecifier' ? spec['imported'] : spec['local']) as AstNode;
      const name = (key['name'] ?? key['value']) as string;
      out.push({ pkg, name, importer });
    }
  }
  return out;
}

/** The export names of a shared package on the main script's side. */
async function mainScriptExports(pkg: string, threeModule: string): Promise<Set<string>> {
  if (pkg === 'three') return new Set(Object.keys(await import(pathToFileURL(threeModule).href)));
  const [folder, subpath] = pkg.replace('@mk7s/holochart-', '').split('/');
  const dist = path.join(WORKSPACE_ROOT, 'packages', folder!, 'dist', `${subpath ?? 'index'}.js`);
  if (!existsSync(dist)) {
    throw new Error(`[holochart:iife-3d] ${relative(dist)} is missing: build ${pkg} first.`);
  }
  return new Set(Object.keys(await import(pathToFileURL(dist).href)));
}

/** The value names a module exports by name (`export { a } from`, `export const a`, `export * as a`). */
function exportedNames(program: AstNode): string[] {
  const names: string[] = [];
  const nameOf = (node: AstNode): string => (node['name'] ?? node['value']) as string;
  for (const node of program['body'] as AstNode[]) {
    if (node['exportKind'] === 'type') continue;
    if (node.type === 'ExportAllDeclaration') {
      if (node['exported'] != null) names.push(nameOf(node['exported'] as AstNode));
    } else if (node.type === 'ExportNamedDeclaration') {
      for (const spec of (node['specifiers'] as AstNode[] | undefined) ?? []) {
        if (spec['exportKind'] !== 'type') names.push(nameOf(spec['exported'] as AstNode));
      }
      const declaration = node['declaration'] as AstNode | null | undefined;
      for (const d of (declaration?.['declarations'] as AstNode[] | undefined) ?? []) {
        names.push(nameOf(d['id'] as AstNode));
      }
      if (declaration?.['id'] != null) names.push(nameOf(declaration['id'] as AstNode));
    }
  }
  return names;
}

/** What an add-on's build is allowed to bundle, and how its messages name it. */
interface AddonSpec {
  /** The add-on in messages: `3D add-on`, `geo add-on`. */
  label: string;
  /** The plugin's name suffix: `iife-3d`, `iife-geo`. */
  name: string;
  /** The one Holochart package the add-on bundles (any other must be shared or is an error). */
  bundles: string;
  /** Stateless subpaths of shared packages the add-on carries its own copy of. */
  copies?: readonly string[] | undefined;
  /** Whether the add-on may bundle a module (besides its entry and `\0` virtual modules). */
  owns(id: string): boolean;
}

interface AddonOptions {
  threeModule: string;
  entry: string;
  globalModules: readonly string[];
  globals?: Readonly<Record<string, string>>;
  /** Each cross-family namespace has its own explicit export lists. */
  extraModules?: Readonly<Record<string, readonly string[]>>;
}

/** The shared part of the add-on plugins: shared packages external, imports checked, bundle checked. */
function addonPlugin(spec: AddonSpec, options: AddonOptions) {
  const imports: SharedImport[] = [];
  const globals = options.globals ?? ADDON_GLOBALS;
  return {
    name: `holochart:${spec.name}`,
    resolveId: {
      order: 'pre' as const,
      handler(source: string, importer: string | undefined) {
        const pkg = sharedPackage(source, importer, globals);
        // Without `moduleSideEffects`, an import only unused code makes leaves the bundle with it.
        if (pkg) return { id: pkg, external: true, moduleSideEffects: false };
        if (
          source.startsWith('@mk7s/holochart') &&
          source !== spec.bundles &&
          !spec.copies?.includes(source)
        ) {
          throw new Error(
            `[holochart:${spec.name}] ${importer ? relative(importer) : '?'} imports ${source}, which the main script doesn't share with add-ons (see ADDON_GLOBALS).`,
          );
        }
        return null;
      },
    },
    transform: {
      filter: { id: /\.ts$/ },
      handler(this: PluginContext, code: string, id: string) {
        const program = this.parse(code, { lang: 'ts' });
        imports.push(...sharedImports(program, id, globals, (msg) => this.error(msg)));
        return null;
      },
    },
    async buildEnd(this: PluginContext, error?: Error) {
      if (error) return;
      const exports = new Map<string, Set<string>>();
      // The properties of `window.Holochart`: the named exports of the main script's lists.
      const onGlobal = new Set(
        options.globalModules.flatMap((file) =>
          exportedNames(this.parse(readFileSync(file, 'utf8'), { lang: 'ts' })),
        ),
      );
      const shared = options.globalModules[options.globalModules.length - 1]!;
      const additional = new Map(
        Object.entries(options.extraModules ?? {}).map(([pkg, files]) => [
          pkg,
          new Set(
            files.flatMap((file) =>
              exportedNames(this.parse(readFileSync(file, 'utf8'), { lang: 'ts' })),
            ),
          ),
        ]),
      );
      const missing: string[] = [];
      for (const { pkg, name, importer } of imports) {
        // `@mk7s/holochart-render/picking` is read from the render namespace too.
        const from = globals[pkg] === 'Holochart.render' ? '@mk7s/holochart-render' : pkg;
        if (!exports.has(pkg)) exports.set(pkg, await mainScriptExports(from, options.threeModule));
        const exported = exports.get(pkg)!.has(name);
        const entry = additional.get(pkg);
        if (exported && (entry?.has(name) ?? (globals[pkg] !== 'Holochart' || onGlobal.has(name))))
          continue;
        const fix =
          pkg === 'three'
            ? `add it to ${relative(options.threeModule)}`
            : exported
              ? `add it to ${relative(options.extraModules?.[pkg]?.at(-1) ?? shared)}`
              : `export it from ${pkg}'s index`;
        missing.push(`${relative(importer)}: '${name}' from ${pkg} (${fix})`);
      }
      if (missing.length > 0) {
        this.error(
          `the ${spec.label} imports names the main script doesn't share:\n  ${[...new Set(missing)].join('\n  ')}`,
        );
      }
    },
    generateBundle(this: PluginContext, _options: unknown, bundle: Record<string, Chunk>) {
      const extra = Object.values(bundle)
        .flatMap((chunk) => chunk.moduleIds ?? [])
        .filter((id) => id !== options.entry && !id.startsWith('\0') && !spec.owns(id));
      if (extra.length > 0) {
        this.error(
          `the ${spec.label} must bundle only its own code (the rest comes from the main script):\n  ${extra.map(relative).join('\n  ')}`,
        );
      }
    },
  };
}

export const CLASSIC_FAMILIES = [
  'stats',
  'sci',
  'carpet',
  'contourcarpet',
  'smith',
  'hier',
  'finance',
  'express',
  'graph',
  'graph3d',
  'map',
] as const;
export type ClassicFamily = (typeof CLASSIC_FAMILIES)[number];
const STATS = '@mk7s/holochart-traces-stats';
const TRACES_3D = '@mk7s/holochart-traces-3d';

export function classicFamilyGlobals(family: ClassicFamily): Readonly<Record<string, string>> {
  if (family === 'sci' || family === 'contourcarpet')
    return { ...ADDON_GLOBALS, [STATS]: 'HolochartStats.library' };
  // The 3D add-on's scene (`iife/host.ts`). The graph script imports it only through `graph3d`,
  // which it does not contain.
  if (family === 'graph' || family === 'graph3d')
    return { ...ADDON_GLOBALS, [TRACES_3D]: 'Holochart.__iife.trace3d' };
  if (family === 'map')
    return { ...ADDON_GLOBALS, '@mk7s/holochart-render/picking': 'Holochart.render' };
  return ADDON_GLOBALS;
}

/**
 * Subpaths a family script bundles instead of sharing: the CSV parser, the worker transport, the
 * point-index steps and the appending of price bars, which hold no state. `graph3d` only resolves them; its
 * bundle has none.
 */
const FAMILY_COPIES: Partial<Record<ClassicFamily, readonly string[]>> = {
  express: ['@mk7s/holochart-core/csv'],
  graph: ['@mk7s/holochart-runtime/worker', '@mk7s/holochart-render/picking'],
  graph3d: ['@mk7s/holochart-runtime/worker', '@mk7s/holochart-render/picking'],
  finance: ['@mk7s/holochart-render/line-append'],
};
const GRAPH_COPIED_MODULE = /^packages\/(?:runtime\/src\/worker|render\/src\/picking)[/.]/;

/**
 * Carpets, the contours on them and Smith charts are parts of the scientific package with scripts of their own.
 * Each bundles its `entry` in place of the package, and may hold its `modules`.
 */
const SCI_PARTS: Partial<Record<ClassicFamily, { entry: string; modules: RegExp }>> = {
  contourcarpet: {
    entry: path.join(WORKSPACE_ROOT, 'packages/traces-sci/src/contourcarpet/index.ts'),
    modules:
      /^packages\/traces-sci\/src\/(?:contourcarpet\/.+|contour\/(?:attributes|describe)|carpet\/(?:calc|grid|place)|polar\/geometry|shared\/grid\/defaults)\.ts$/,
  },
  smith: {
    entry: path.join(WORKSPACE_ROOT, 'packages/traces-sci/src/smith.ts'),
    modules:
      /^packages\/traces-sci\/src\/(?:(?:scatter)?smith(?:\/.+)?|scatterpolar\/.+|polar\/.+|shared\/axis-attributes|a11y(?:-loader)?)\.ts$/,
  },
  carpet: {
    entry: path.join(WORKSPACE_ROOT, 'packages/traces-sci/src/carpets.script.ts'),
    modules:
      /^packages\/traces-sci\/src\/(?:carpets\.script|(?:scatter)?carpet\/.+|shared\/axis-attributes|scatterpolar\/(?:attributes|calc|defaults)|polar\/(?:defaults|fill|geometry|point-fields))\.ts$/,
  },
};

/** Check classic family entry points against the same boundary as the 3D and geo add-ons. */
export function iifeFamilyAddonPlugin(family: ClassicFamily, options: AddonOptions) {
  const packages: Partial<Record<ClassicFamily, string>> = {
    express: 'express',
    graph3d: 'traces-graph',
    carpet: 'traces-sci',
    contourcarpet: 'traces-sci',
    smith: 'traces-sci',
  };
  const folder = packages[family] ?? `traces-${family}`;
  const part = SCI_PARTS[family];
  const owns = (id: string): boolean => {
    const relativeId = relative(id).replaceAll('\\', '/');
    if (part ? part.modules.test(relativeId) : relativeId.startsWith(`packages/${folder}/src/`))
      return true;
    const own = relativeId.replace(/^packages\/holochart\/src\//, '');
    return (
      own === `exports-${family}.ts` ||
      own === 'iife/family-pack.ts' ||
      (family === 'graph' && GRAPH_COPIED_MODULE.test(relativeId)) ||
      (family === 'express' && relativeId === 'packages/core/src/data/csv.ts') ||
      (family === 'finance' && LINE_APPEND_MODULE.test(id)) ||
      (family === 'stats' && own === 'iife/stats-shared.ts') ||
      (family === 'sci' && own === 'view3d/scientific.ts') ||
      (family === 'finance' && /^view3d\/(?:finance|funnel|waterfall)\.ts$/.test(own)) ||
      (family === 'hier' && (own === 'view3d/hierarchy.ts' || own === 'view3d/domain.ts'))
    );
  };
  const base = addonPlugin(
    {
      name: `iife-${family}`,
      label: `${family} add-on`,
      bundles: `@mk7s/holochart-${folder}`,
      copies: FAMILY_COPIES[family],
      owns,
    },
    options,
  );
  if (!part) return base;
  return {
    ...base,
    resolveId: {
      order: 'pre' as const,
      handler: (source: string, importer: string | undefined) =>
        source === '@mk7s/holochart-traces-sci'
          ? part.entry
          : base.resolveId.handler(source, importer),
    },
  };
}

/**
 * rolldown plugin of the 3D add-on (see the module comment). `threeModule`: absolute path of
 * `packages/holochart/src/iife/three.ts` (the three.js names the main script shares); `entry`:
 * absolute path of the add-on entry; `globalModules`: absolute paths of the modules whose named
 * exports are the properties of `window.Holochart` (the public list, `exports-core.ts`, and the
 * `@internal` names shared with the add-on, `iife/addon-shared.ts`, which is the last one).
 */
export function iife3DAddonPlugin(options: AddonOptions) {
  const base = addonPlugin(
    {
      label: '3D add-on',
      name: 'iife-3d',
      bundles: '@mk7s/holochart-traces-3d',
      owns: (id) =>
        TRACES_3D_MODULE.test(id) ||
        RENDER_3D_MODULE.test(id) ||
        VIEW3D_VIEW_MODULE.test(id) ||
        EXPORTS_3D_MODULE.test(id) ||
        SCENE_SHARED_MODULE.test(id) ||
        RENDER_COPIED_MODULE.test(id) ||
        ownsClassic3DThree(id),
    },
    options,
  );
  return {
    ...base,
    resolveId: {
      order: 'pre' as const,
      handler(source: string, importer: string | undefined) {
        if (source === RENDER_3D_CHUNKS) return RENDER_3D_CHUNKS_ID;
        return resolveClassic3DThree(source, importer) ?? base.resolveId.handler(source, importer);
      },
    },
    load(id: string) {
      if (id !== RENDER_3D_CHUNKS_ID) return loadClassic3DThree(id);
      const chunk = (file: string) => JSON.stringify(path.join(RENDER_SRC, 'primitives', file));
      return `export * as mesh from ${chunk('mesh-lazy.ts')};\nexport * as linesMarkers3D from ${chunk('lines-markers-3d.ts')};\nexport * as extrusion from ${chunk('extrusion-lazy.ts')};\n`;
    },
  };
}

/**
 * A companion with code of one package (`folder`) that a figure needs only for one feature: it takes
 * every other package from the main script, checked like the add-ons.
 */
export function iifeCompanionPlugin(
  name: string,
  folder: string,
  options: AddonOptions,
  dependencies?: RegExp,
) {
  return addonPlugin(
    {
      label: `${name} companion`,
      name: `iife-${name}`,
      bundles: `@mk7s/holochart-${folder}`,
      owns: (id) =>
        relative(id).replaceAll('\\', '/').startsWith(`packages/${folder}/src/`) ||
        dependencies?.test(id) === true,
    },
    options,
  );
}

/** The classic presentation renderer uses the same renderer, context and Three.js as the main script. */
export function iifePresentationPlugin(options: AddonOptions) {
  return addonPlugin(
    {
      label: 'presentation companion',
      name: 'iife-presentation',
      bundles: '@mk7s/holochart-render',
      owns: (id) => VIEW3D_VIEW_MODULE.test(id) || RENDER_3D_MODULE.test(id),
    },
    options,
  );
}

/** The geo package's sources. */
const TRACES_GEO_MODULE = /[\\/]packages[\\/]traces-geo[\\/]src[\\/]/;
const TRACES_GEO_SRC = path.join(WORKSPACE_ROOT, 'packages/traces-geo/src');

/** The geo package's third-party dependencies (d3-geo, d3-geo-projection and d3-array, topojson). */
const GEO_DEPENDENCY =
  /[\\/]node_modules[\\/](?:\.pnpm[\\/][^\\/]+[\\/]node_modules[\\/])?(?:d3-geo|d3-geo-projection|d3-array|topojson-client)[\\/]/;

/** The basemap loader of the ESM build, and the one the add-on uses in its place. */
const GEO_CHUNKS = path.join(TRACES_GEO_SRC, 'basemap/chunks.ts');
const GEO_CHUNKS_SCRIPT = path.join(TRACES_GEO_SRC, 'basemap/chunks.script.ts');

/**
 * The 1:50m basemap data the geo add-on fetches from next to the script, by file name: the JSON
 * text of each generated module (`chunks.script.ts` names the same files).
 */
export const GEO_DATA_FILES: Readonly<Record<string, string>> = {
  'holochart-geo-base-50m.json': path.join(TRACES_GEO_SRC, 'basemap/generated/base-50m.ts'),
  'holochart-geo-extras-50m.json': path.join(TRACES_GEO_SRC, 'basemap/generated/extras-50m.ts'),
};

/** The JSON text a generated basemap module (`export default '…'`) holds. */
async function generatedJSON(file: string): Promise<string> {
  const module = (await import(pathToFileURL(file).href)) as { default: string };
  JSON.parse(module.default);
  return module.default;
}

/**
 * rolldown plugin of the geo add-on (see the module comment); options as for
 * {@link iife3DAddonPlugin}. Swaps `chunks.script.ts` in for the basemap loader, and writes the
 * 1:50m data next to the script.
 */
export function iifeGeoAddonPlugin(options: AddonOptions) {
  const base = addonPlugin(
    {
      label: 'geo add-on',
      name: 'iife-geo',
      bundles: '@mk7s/holochart-traces-geo',
      owns: (id) => TRACES_GEO_MODULE.test(id) || GEO_DEPENDENCY.test(id),
    },
    options,
  );
  return {
    ...base,
    resolveId: {
      order: 'pre' as const,
      handler(source: string, importer: string | undefined) {
        if (importer && source.startsWith('.')) {
          const id = path.resolve(path.dirname(importer), source);
          if (id === GEO_CHUNKS && importer !== GEO_CHUNKS_SCRIPT) return GEO_CHUNKS_SCRIPT;
        }
        return base.resolveId.handler(source, importer);
      },
    },
    async generateBundle(
      this: PluginContext & {
        emitFile(file: { type: 'asset'; fileName: string; source: string }): string;
      },
      outputOptions: unknown,
      bundle: Record<string, Chunk>,
    ) {
      base.generateBundle.call(this, outputOptions, bundle);
      const bundled = new Set(Object.values(bundle).flatMap((chunk) => chunk.moduleIds ?? []));
      if (!bundled.has(GEO_CHUNKS_SCRIPT) || bundled.has(GEO_CHUNKS)) {
        this.error(`the geo add-on must load its basemap through ${relative(GEO_CHUNKS_SCRIPT)}`);
      }
      for (const [fileName, file] of Object.entries(GEO_DATA_FILES)) {
        if (bundled.has(file)) this.error(`the geo add-on must not inline ${relative(file)}`);
        this.emitFile({ type: 'asset', fileName, source: await generatedJSON(file) });
      }
    },
  };
}
