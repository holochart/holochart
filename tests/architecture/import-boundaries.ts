/**
 * Import boundaries of the packages' sources (backlog PL-R1), read with the TypeScript parser:
 *
 * - **Trace families.** A trace package (`packages/traces-*`) imports no code of another trace
 *   package (types are free: they add no code).
 *   The imports that do today are frozen in the baseline (`import-boundaries.baseline.json`),
 *   which may only shrink: a new one fails, and so does a baseline entry that is gone.
 * - **Barrels.** `export *` of a module (values, not `export type *`) is for a package's entry
 *   points (`src/index.ts`, the `source` files of its `exports` and the entries of its classic
 *   scripts, {@link CLASSIC_SCRIPT}, which are bundled whole): elsewhere a barrel makes every
 *   importer pull everything behind it. The internal barrels of today are in the baseline too.
 * - **Side effects at import.** A module's top level declares (imports, exports, functions,
 *   classes, variables, types); it runs nothing (`register(…)`, assignments, `if`), unless the
 *   package lists it in `sideEffects` (the bundle's registering entries), it is an entry run on
 *   its own (a worker or a CLI: {@link RUN_ON_THEIR_OWN}), or it only sets up its own state
 *   ({@link LOCAL_SETUP}).
 *
 * `node tests/architecture/import-boundaries.ts --write` rewrites the baseline from the sources:
 * run it after removing a crossing, and commit the smaller file.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

export const ROOT = fileURLToPath(new URL('../../', import.meta.url));
export const BASELINE = fileURLToPath(
  new URL('./import-boundaries.baseline.json', import.meta.url),
);

/** Modules run as entries of their own, never imported: workers and command-line tools. */
const RUN_ON_THEIR_OWN = /(?:^|\/)(?:[\w-]+-worker|cli)\.ts$/;

/** Entries of `@mk7s/holochart`'s classic scripts (`src/iife.ts`, `src/iife-all.ts`, …). */
const CLASSIC_SCRIPT = /^src\/iife(?:-[\w-]+)?\.ts$/;

/**
 * Modules whose top-level statements set up their own state only (lookup tables, the built-in
 * subplot kinds of a registry they create): importing them changes nothing outside them.
 */
const LOCAL_SETUP = new Set([
  'packages/core/src/serialize/typed-array.ts',
  'packages/core/src/subplots/registry.ts',
  'packages/render/src/markers/symbols.ts',
]);

/** Directories of a package's sources that hold no hand-written modules to check. */
const SKIPPED_DIRS = new Set(['__fixtures__', '__snapshots__', 'fixtures']);

export interface Baseline {
  /** Source file → the other trace packages it imports. */
  crossFamily: Record<string, string[]>;
  /** Source file (not an entry point) → the modules it re-exports with `export *`. */
  barrels: Record<string, string[]>;
}

export interface Findings extends Baseline {
  /** `file:line statement`: top-level code in a module that may not have side effects. */
  sideEffects: string[];
}

interface PackageJson {
  name: string;
  sideEffects?: boolean | string[];
  exports?: Record<string, unknown>;
}

/** The non-test TypeScript sources under `dir`, generated ones included. */
function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    if (statSync(file).isDirectory()) return SKIPPED_DIRS.has(name) ? [] : sources(file);
    return /\.ts$/.test(name) && !/\.(?:test|spec|test-d|bench)\.ts$|\.d\.ts$/.test(name)
      ? [file]
      : [];
  });
}

/** `./src/x.ts` patterns of `sideEffects` (`*` within a path segment) as a test of a file. */
function sideEffectsTest(pkg: PackageJson): (rel: string) => boolean {
  if (pkg.sideEffects === undefined || pkg.sideEffects === true) return () => true;
  if (pkg.sideEffects === false) return () => false;
  const patterns = pkg.sideEffects.map(
    (p) =>
      new RegExp(
        `^${p
          .replace(/^\.\//, '')
          .replace(/[.+?^${}()|[\]\\]/g, '\\$&')
          .replaceAll('*', '[^/]*')}$`,
      ),
  );
  return (rel) => patterns.some((p) => p.test(rel));
}

/** A package's entry points: `src/index.ts` and the `source` file of each of its `exports`. */
function entryPoints(pkg: PackageJson): Set<string> {
  const out = new Set(['src/index.ts']);
  for (const value of Object.values(pkg.exports ?? {})) {
    const source = (value as { source?: unknown } | null)?.source;
    if (typeof source === 'string') out.add(source.replace(/^\.\//, ''));
  }
  return out;
}

/** True for a top-level statement that only declares. */
function declares(statement: ts.Statement): boolean {
  return (
    ts.isImportDeclaration(statement) ||
    ts.isImportEqualsDeclaration(statement) ||
    ts.isExportDeclaration(statement) ||
    ts.isExportAssignment(statement) ||
    ts.isFunctionDeclaration(statement) ||
    ts.isClassDeclaration(statement) ||
    ts.isVariableStatement(statement) ||
    ts.isInterfaceDeclaration(statement) ||
    ts.isTypeAliasDeclaration(statement) ||
    ts.isEnumDeclaration(statement) ||
    ts.isModuleDeclaration(statement) ||
    ts.isEmptyStatement(statement)
  );
}

/** True for an import or export of types only, which adds no code (`import type`, …). */
function typeOnly(statement: ts.Statement): boolean {
  if (ts.isExportDeclaration(statement)) {
    if (statement.isTypeOnly) return true;
    const clause = statement.exportClause;
    return !!clause && ts.isNamedExports(clause) && clause.elements.every((e) => e.isTypeOnly);
  }
  if (!ts.isImportDeclaration(statement)) return false;
  const clause = statement.importClause;
  if (!clause) return false; // `import 'x'`: run for its side effects
  if (clause.isTypeOnly) return true;
  const named = clause.namedBindings;
  return (
    !clause.name && !!named && ts.isNamedImports(named) && named.elements.every((e) => e.isTypeOnly)
  );
}

/** What the sources do today, by file relative to the repository root. */
export function collect(root = ROOT): Findings {
  const found: Findings = { crossFamily: {}, barrels: {}, sideEffects: [] };
  for (const dir of readdirSync(path.join(root, 'packages')).sort()) {
    const pkgDir = path.join(root, 'packages', dir);
    let pkg: PackageJson;
    try {
      pkg = JSON.parse(readFileSync(path.join(pkgDir, 'package.json'), 'utf8')) as PackageJson;
      statSync(path.join(pkgDir, 'src'));
    } catch {
      continue;
    }
    const family = dir.startsWith('traces-') ? `@mk7s/holochart-${dir}` : undefined;
    const entries = entryPoints(pkg);
    const mayRun = sideEffectsTest(pkg);
    for (const file of sources(path.join(pkgDir, 'src')).sort()) {
      const inPkg = path.relative(pkgDir, file).replaceAll(path.sep, '/');
      const rel = path.relative(root, file).replaceAll(path.sep, '/');
      const sf = ts.createSourceFile(
        file,
        readFileSync(file, 'utf8'),
        ts.ScriptTarget.Latest,
        true,
      );
      const crossing = new Set<string>();
      const barrels: string[] = [];
      for (const statement of sf.statements) {
        const specifier =
          (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) &&
          statement.moduleSpecifier &&
          ts.isStringLiteral(statement.moduleSpecifier)
            ? statement.moduleSpecifier.text
            : undefined;
        if (
          family &&
          !typeOnly(statement) &&
          specifier?.startsWith('@mk7s/holochart-traces-') &&
          specifier.split('/').slice(0, 2).join('/') !== family
        ) {
          crossing.add(specifier);
        }
        if (
          ts.isExportDeclaration(statement) &&
          !statement.exportClause &&
          !statement.isTypeOnly &&
          specifier &&
          !entries.has(inPkg) &&
          !CLASSIC_SCRIPT.test(inPkg)
        ) {
          barrels.push(specifier);
        }
        if (!declares(statement) && !mayRun(inPkg) && !RUN_ON_THEIR_OWN.test(inPkg)) {
          if (LOCAL_SETUP.has(rel)) continue;
          const line = sf.getLineAndCharacterOfPosition(statement.getStart()).line + 1;
          const text = statement.getText().replace(/\s+/g, ' ').slice(0, 60);
          found.sideEffects.push(`${rel}:${line} ${text}`);
        }
      }
      if (crossing.size > 0) found.crossFamily[rel] = [...crossing].sort();
      if (barrels.length > 0) found.barrels[rel] = barrels;
    }
  }
  return found;
}

/** The baseline file's content for `found`. */
export function baselineOf(found: Baseline): string {
  return `${JSON.stringify({ crossFamily: found.crossFamily, barrels: found.barrels }, null, 2)}\n`;
}

/** Lines of `now` not in `then` (by file, then entry). */
export function added(now: Record<string, string[]>, then: Record<string, string[]>): string[] {
  return Object.entries(now).flatMap(([file, specs]) =>
    specs.filter((s) => !(then[file] ?? []).includes(s)).map((s) => `${file} → ${s}`),
  );
}

if (process.argv[1] === fileURLToPath(import.meta.url) && process.argv.includes('--write')) {
  const prettier = await import('prettier');
  const config = await prettier.resolveConfig(BASELINE);
  const content = await prettier.format(baselineOf(collect()), { ...config, filepath: BASELINE });
  writeFileSync(BASELINE, content);
  console.log(`wrote ${path.relative(ROOT, BASELINE)}`);
}
