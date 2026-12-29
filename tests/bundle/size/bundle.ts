/**
 * Builds one minified ESM measurement bundle per entry in `entries.ts` into
 * `tests/bundle/size/dist/`, for size-limit (`.size-limit.ts`) to gzip and check. Run through
 * `pnpm size`, which builds the packages first; this script only reads their `dist/`.
 *
 *   node tests/bundle/size/bundle.ts
 *
 * Bundles with rolldown (the bundler behind tsdown and Vite 8). three is external (peer dependency,
 * ADR-003); every other dependency (d3-*, troika, earcut, flatbush, workspace packages) is bundled
 * and tree-shaken, the way an app bundler would.
 *
 * Code splitting is on, like in an app: dynamic `import()`s (the SDF text engine, plan E21.5)
 * become separate chunks. `<id>.js` holds the entry's **initial** chunks (the entry chunk and every
 * chunk it imports statically), what a page downloads before it runs; `<id>.lazy.js` holds the
 * other chunks, loaded on demand, except the parts measured on their own (`LAZY_PARTS` in
 * entries.ts), which go to `<id>.lazy.<part>.js`: the fill primitive (plan E21.6), loaded when a
 * chart first draws a fill, and the built-in default font's faces (plan E2.18), one file per face
 * (a page loads them one at a time, only the faces its text uses). Every output chunk lands in
 * exactly one file, so no code drops out of the numbers; the manifest lists what the lazy chunks
 * contain.
 */
import { existsSync, mkdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import {
  LAZY_PARTS,
  MANIFEST,
  OUT_DIR,
  ROOT,
  SIZE_ENTRIES,
  packageDist,
  lazyFile,
  lazyPartOf,
  type EntryImport,
  type ManifestEntry,
} from './entries.ts';

/** The slice of rolldown's API used here (rolldown is not a root dependency, so no types). */
interface Chunk {
  type: 'chunk' | 'asset';
  fileName: string;
  code?: string;
  exports?: string[];
  isEntry?: boolean;
  /** Chunks this one imports statically. */
  imports?: string[];
  /** Chunks this one loads with a dynamic `import()` that survived tree shaking. */
  dynamicImports?: string[];
  moduleIds?: string[];
  modules?: Record<string, { renderedExports?: string[] }>;
}
interface Rolldown {
  rolldown(options: Record<string, unknown>): Promise<{
    generate(options: Record<string, unknown>): Promise<{ output: Chunk[] }>;
    close(): Promise<void>;
  }>;
}

/** One entry's output, split into what loads up front and what loads on demand. */
interface Split {
  initial: Chunk[];
  lazy: Chunk[];
}

/** Loads the rolldown that Vite (a root devDependency) depends on. */
async function loadRolldown(): Promise<Rolldown> {
  const vite = realpathSync(fileURLToPath(import.meta.resolve('vite')));
  const rolldownPath = createRequire(vite).resolve('rolldown');
  return (await import(pathToFileURL(rolldownPath).href)) as Rolldown;
}

/** Shared calc transport is charged to the lazy algorithm chunk that imports it. */
const RUNTIME_WORKER_SHARED_MODULE =
  /[\\/]runtime[\\/](?:dist[\\/](?:worker|array-pool|native-pool)(?:-[\w-]+)?\.js|src[\\/]worker[\\/][\w-]+\.ts)$/;

/** Optional geometry helpers are charged to the lazy algorithm consuming them. */
const RENDER_GEOMETRY_SHARED_MODULE =
  /[\\/]render[\\/](?:dist[\\/]geometry(?:-[\w-]+)?\.js|src[\\/]geometry(?:[\\/][\w-]+)?\.ts)$/;

/** The cooperative spatial index shared by the Basic worker and the generic CPU picker. */
const RENDER_POINT_INDEX_SHARED_MODULE =
  /[\\/]render[\\/](?:dist[\\/]picking\.js|src[\\/]picking[\\/](?:point-index-steps|hilbert)\.ts)$/;

/** Registry-free core scale reconstruction shared by calc clients. */
const CORE_WORKER_SHARED_MODULE = /[\\/]core[\\/](?:dist[\\/]worker\.js|src[\\/]worker\.ts)$/;

/** Shared empty-grid and aggregation helpers, charged to the lazy binning code that uses them. */
const STATS_BIN_DATA_MODULE =
  /[\\/]traces-stats[\\/](?:dist[\\/](?:bin-data|bins)-[\w-]+\.js|src[\\/]shared[\\/](?:binned-grid[\\/]bin-data|bins)\.ts)$/;

/** Render's shared chunk of precision, material and uniform helpers. */
const RENDER_SHARED_MODULE = /[\\/]render[\\/]dist[\\/]common-[\w-]+\.js$/;

/**
 * Chunks of the packages that hold one small helper: render's image primitive and arrow geometry,
 * and the runtime's hover template and rich text helpers. In an app that needs none of them up
 * front, a lazy part (interactions, scatter3d, annotations) can be the only user and is charged for
 * them.
 */
const SINGLE_USE_MODULE =
  /[\\/](?:render[\\/]dist[\\/](?:arrow-geometry|image-[\w-]+)|runtime[\\/]dist[\\/](?:richtext|template)-[\w-]+)\.js$/;

/**
 * Shared drawing code that ships with the scatter-map labels when they are its only consumer:
 * render's text entries, and the shared chunks rolldown names `text-<hash>` or, since rolldown
 * 1.4, also `text-state-<hash>`.
 */
const MAP_LABEL_RENDER_MODULE =
  /[\\/]render[\\/]dist[\\/](?:text-primitive|text-state|text-(?:state-)?[\w-]{8}|symbol-registry)\.js$/;

const VIRTUAL = '\0size-entry';
const THREE = /^three($|\/)/;

async function bundle(
  rd: Rolldown,
  code: string,
  minify: boolean,
  nodeOnly = false,
): Promise<Split> {
  const build = await rd.rolldown({
    input: VIRTUAL,
    platform: nodeOnly ? 'node' : 'browser',
    external: nodeOnly
      ? (id: string) => !id.startsWith('.') && !id.startsWith('\0') && !path.isAbsolute(id)
      : THREE,
    logLevel: 'warn',
    plugins: [
      {
        name: 'size-entry',
        resolveId: (id: string) => (id === VIRTUAL ? id : null),
        load: (id: string) => (id === VIRTUAL ? code : null),
      },
    ],
  });
  try {
    const { output } = await build.generate({ format: 'es', minify });
    return split(output.filter((c) => c.type === 'chunk'));
  } finally {
    await build.close();
  }
}

/**
 * Initial = the entry chunk plus its static-import closure; lazy = every other chunk the app can
 * reach.
 */
function split(chunks: Chunk[]): Split {
  const entry = chunks.find((c) => c.isEntry);
  if (entry?.code === undefined) throw new Error('rolldown produced no entry chunk');
  const byName = new Map(chunks.map((c) => [c.fileName, c]));
  const initial = new Set<Chunk>();
  const visit = (chunk: Chunk): void => {
    if (initial.has(chunk)) return;
    initial.add(chunk);
    for (const name of chunk.imports ?? []) {
      const dep = byName.get(name);
      if (dep) visit(dep);
    }
  };
  visit(entry);
  // What the app can load on demand: every chunk some reachable chunk imports dynamically, with
  // its own static imports. A chunk nothing reaches is left out: the bundler emits one for every
  // `import()` it parses, also in a function that tree shaking then removes (render's
  // `loadPicker` in an app without a globe), and such a chunk is never fetched.
  const reached = new Set<Chunk>(initial);
  const queue = [...initial];
  for (let chunk = queue.pop(); chunk; chunk = queue.pop()) {
    // The bundler lists a dynamic import even when its `import()` was removed: the chunk's code
    // has to name the file.
    const dynamic = (chunk.dynamicImports ?? []).filter((name) => chunk.code?.includes(name));
    for (const name of [...(chunk.imports ?? []), ...dynamic]) {
      const dep = byName.get(name);
      if (dep && !reached.has(dep)) {
        reached.add(dep);
        queue.push(dep);
      }
    }
  }
  return { initial: [...initial], lazy: chunks.filter((c) => reached.has(c) && !initial.has(c)) };
}

const code = (chunks: readonly Chunk[]): string => chunks.map((c) => c.code ?? '').join('\n');

/**
 * Split lazy chunks into {@link LAZY_PARTS} (a chunk whose modules all belong to one part) and the
 * rest. A chunk mixing a part's modules with other code fails the build: its size would be
 * attributed to one row and hide in the other.
 */
function splitLazy(lazy: readonly Chunk[]): { rest: Chunk[]; parts: Map<string, Chunk[]> } {
  const rest: Chunk[] = [];
  const parts = new Map<string, Chunk[]>();
  for (const chunk of lazy) {
    const hasGlobe = chunk.moduleIds?.some((id) => lazyPartOf(id) === 'geo-globe');
    const hasDatasetFiles = chunk.moduleIds?.some((id) => lazyPartOf(id) === 'dataset-files');
    const hasStyle = chunk.moduleIds?.some((id) => lazyPartOf(id) === 'style');
    const hasMapLabels = chunk.moduleIds?.some((id) => lazyPartOf(id) === 'map-scatter-details');
    const hasCpuIndexPreparation = chunk.moduleIds?.some(
      (id) => lazyPartOf(id) === 'cpu-index-preparation',
    );
    const hasStatsBinning = chunk.moduleIds?.some((id) => {
      const part = lazyPartOf(id);
      return part === 'stats-calc' || part === 'stats-native-calc';
    });
    // Render's shared primitive helpers are no part's own. In an app that draws nothing up front
    // (the runtime alone) the fill chunk is their only user, and a bundler puts them in its chunk:
    // they are then counted with it, which is where that app pays for them.
    const ids = (chunk.moduleIds ?? []).filter(
      (id) =>
        id !== '\0rolldown/runtime.js' &&
        !RENDER_SHARED_MODULE.test(id) &&
        !SINGLE_USE_MODULE.test(id) &&
        !RUNTIME_WORKER_SHARED_MODULE.test(id) &&
        !CORE_WORKER_SHARED_MODULE.test(id) &&
        !(hasStatsBinning && STATS_BIN_DATA_MODULE.test(id)) &&
        !RENDER_GEOMETRY_SHARED_MODULE.test(id) &&
        !(hasCpuIndexPreparation && RENDER_POINT_INDEX_SHARED_MODULE.test(id)) &&
        !(hasMapLabels && MAP_LABEL_RENDER_MODULE.test(id)) &&
        // The Parquet reader's gzip, unless the PDF export shares it.
        !(hasDatasetFiles && /[\\/]node_modules[\\/]fflate[\\/]/.test(id)) &&
        // Core's serializer and style evaluator share the point-source helper. When core emits
        // that helper with the serializer or by itself, charge any of its surviving bytes to style.
        !(hasStyle && /[\\/]core[\\/]dist[\\/](?:serialize|points)-[\w-]+\.js$/.test(id)) &&
        // The globe's own request queue can be the runtime facade's sole surviving export.
        // Charge it with the globe without allowing other runtime code into this budget.
        !(
          hasGlobe &&
          /[\\/]runtime[\\/]dist[\\/]index\.js$/.test(id) &&
          chunk.modules?.[id]?.renderedExports?.join(',') === 'createLatestQueue'
        ),
    );
    // A host shared by several lazy algorithms can be emitted as its own chunk. Keep that
    // cost gated; when bundled into a single algorithm it remains charged to that algorithm.
    if (
      ids.length === 0 &&
      chunk.moduleIds?.some(
        (id) => RUNTIME_WORKER_SHARED_MODULE.test(id) || CORE_WORKER_SHARED_MODULE.test(id),
      )
    ) {
      parts.set('calc-host', [...(parts.get('calc-host') ?? []), chunk]);
      continue;
    }
    const owners = new Set(ids.map((id) => lazyPartOf(id)));
    const [only] = owners;
    if (owners.size === 1 && only !== undefined) {
      if (!(LAZY_PARTS as readonly string[]).includes(only))
        throw new Error(`unknown part ${only}`);
      parts.set(only, [...(parts.get(only) ?? []), chunk]);
    } else if ([...owners].some((o) => o !== undefined)) {
      const other = ids.filter((id) => lazyPartOf(id) === undefined);
      throw new Error(
        `${chunk.fileName} mixes a lazy part (${[...owners].join(', ')}) with code: ${other.join(', ')}`,
      );
    } else {
      rest.push(chunk);
    }
  }
  return { rest, parts };
}

/** npm packages (or workspace package dirs) whose modules a chunk contains, for the report. */
function packagesIn(chunks: readonly Chunk[]): string[] {
  const names = new Set<string>();
  for (const id of chunks.flatMap((c) => c.moduleIds ?? [])) {
    const nm = /node_modules\/((?:@[^/]+\/)?[^/]+)\/(?!.*node_modules\/)/.exec(id);
    const ws = /\/packages\/([^/]+)\/dist\//.exec(id);
    if (nm?.[1]) names.add(nm[1]);
    else if (ws?.[1]) names.add(`@mk7s/holochart-${ws[1]}`);
  }
  return [...names].sort();
}

/** Export names of a built package entry (probe bundle, not written). */
async function exportsOf(rd: Rolldown, file: string, nodeOnly?: boolean): Promise<Set<string>> {
  const { initial } = await bundle(rd, `export * from ${JSON.stringify(file)};`, false, nodeOnly);
  return new Set(initial[0]?.exports ?? []);
}

/**
 * Entry source for one import. Named imports are used only when all of them exist; until then
 * (e.g. `scatter` before the scatter trace lands) the whole package stands in, and a note says so.
 */
async function entryCode(
  rd: Rolldown,
  imp: EntryImport,
  nodeOnly?: boolean,
): Promise<{ code: string; note?: string }> {
  const file = packageDist(imp.pkg, imp.entry);
  if (!existsSync(file)) {
    throw new Error(`${path.relative(ROOT, file)} not found; build the packages first (pnpm size)`);
  }
  const spec = JSON.stringify(file);
  if (imp.sideEffect) return { code: `import ${spec};` };
  if (!imp.names?.length) return { code: `export * from ${spec};` };
  const available = await exportsOf(rd, file, nodeOnly);
  const missing = imp.names.filter((n) => !available.has(n));
  if (missing.length === 0) return { code: `export { ${imp.names.join(', ')} } from ${spec};` };
  return {
    code: `export * from ${spec};`,
    note: `${imp.pkg}: ${missing.join(', ')} not exported yet; measured the whole package`,
  };
}

async function main(): Promise<void> {
  const rd = await loadRolldown();
  rmSync(OUT_DIR, { recursive: true, force: true });
  mkdirSync(OUT_DIR, { recursive: true });

  const manifest: ManifestEntry[] = [];
  for (const entry of SIZE_ENTRIES) {
    if (entry.lazyOf) continue; // measured from another entry's lazy chunks (see below)
    if (!entry.imports) {
      if (entry.file && !existsSync(path.join(ROOT, entry.file))) {
        throw new Error(`${entry.file} not found; build the packages first (pnpm size)`);
      }
      manifest.push({ id: entry.id });
      continue;
    }
    const parts = await Promise.all(entry.imports.map((imp) => entryCode(rd, imp, entry.nodeOnly)));
    const source = parts.map((p) => p.code).join('\n');
    const notes = parts.flatMap((p) => (p.note ? [p.note] : []));
    const { initial, lazy } = await bundle(rd, source, true, entry.nodeOnly);
    writeFileSync(path.join(OUT_DIR, `${entry.id}.js`), code(initial));
    const item: ManifestEntry = { id: entry.id };
    if (notes.length) item.note = notes.join('; ');
    if (entry.initialOnly) {
      manifest.push(item);
      continue;
    }
    const { rest, parts: lazyParts } = splitLazy(lazy);
    if (rest.length) {
      writeFileSync(lazyFile(entry.id), code(rest));
      item.lazy = { chunks: rest.length, packages: packagesIn(rest) };
    }
    if (lazyParts.size) {
      item.lazyParts = {};
      for (const [part, chunks] of lazyParts) {
        writeFileSync(lazyFile(entry.id, part), code(chunks));
        item.lazyParts[part] = chunks.length;
      }
    }
    manifest.push(item);
    if (notes.length) console.warn(`[size] ${entry.name}: ${notes.join('; ')}`);
  }
  // A lazy row measures another entry's lazy chunks: fail loudly rather than measure nothing.
  for (const entry of SIZE_ENTRIES) {
    if (!entry.lazyOf) continue;
    const source = manifest.find((m) => m.id === entry.lazyOf);
    const found = entry.lazyPart ? source?.lazyParts?.[entry.lazyPart] : source?.lazy;
    if (!found) {
      const what = entry.lazyPart ? `no "${entry.lazyPart}" chunk` : 'no lazy chunks';
      throw new Error(`${entry.name}: entry "${entry.lazyOf}" produced ${what}`);
    }
  }
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  console.log(`[size] ${manifest.length} entries → ${path.relative(ROOT, OUT_DIR)}/`);
}

await main();
