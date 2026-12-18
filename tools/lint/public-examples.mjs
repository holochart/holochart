// @ts-check
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, relative, sep } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const LEDGER = 'tools/lint/public-examples-baseline.json';
const portable = (/** @type {string} */ path) => path.split(sep).join('/');

/** Package entrypoints, including typed subpaths, without relying on an earlier build. */
export function publicEntries() {
  const dir = join(ROOT, 'packages');
  return readdirSync(dir).flatMap((name) => {
    const pkg = join(dir, name, 'package.json');
    if (!existsSync(pkg)) return [];
    const manifest = JSON.parse(readFileSync(pkg, 'utf8'));
    if (manifest.private) return [];
    return Object.values(manifest.exports ?? {}).flatMap((entry) => {
      if (!entry || typeof entry !== 'object' || !('source' in entry)) return [];
      return typeof entry.source === 'string' ? [join(dir, name, entry.source)] : [];
    });
  });
}

/**
 * Follow each export to the declaration whose documentation consumers see. Check it once even
 * if multiple entrypoints re-export it. Namespace members count, but individual fields do not.
 * @param {readonly string[]} entries
 * @param {string} root
 * @param {ts.CompilerOptions} [options]
 */
export function missingExamples(entries, root, options = {}) {
  const program = ts.createProgram([...entries], {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    customConditions: ['source'],
    types: [],
    noLib: true,
    ...options,
  });
  const checker = program.getTypeChecker();
  /** @type {Set<ts.Symbol>} */
  const seen = new Set();
  /** @type {Map<string, number>} */
  const missing = new Map();
  /** @param {ts.Declaration} declaration */
  const source = (declaration) => portable(relative(root, declaration.getSourceFile().fileName));
  /** @param {ts.Symbol} symbol */
  function visit(symbol) {
    if (
      symbol.declarations?.some((d) =>
        ts.getJSDocTags(d).some((t) => t.tagName.text === 'internal'),
      )
    )
      return;
    if (symbol.flags & ts.SymbolFlags.Alias) symbol = checker.getAliasedSymbol(symbol);
    if (seen.has(symbol)) return;
    seen.add(symbol);
    const declarations =
      symbol.declarations?.filter((d) => {
        const file = source(d);
        return (
          !isAbsolute(file) && !file.startsWith('../') && !file.split('/').includes('node_modules')
        );
      }) ?? [];
    if (declarations.length === 0) return;
    const tags = declarations.flatMap((d) => ts.getJSDocTags(d));
    if (tags.some((t) => t.tagName.text === 'internal')) return;
    if (declarations.some(ts.isSourceFile)) {
      // `export * as ns from './…'` has no declaration of its own to document.
      for (const child of checker.getExportsOfModule(symbol)) visit(child);
      return;
    }
    if (
      !tags.some((t) => t.tagName.text === 'example' && ts.getTextOfJSDocComment(t.comment)?.trim())
    ) {
      const d = declarations[0];
      if (d) {
        const file = d.getSourceFile();
        const { line } = file.getLineAndCharacterOfPosition(d.getStart(file));
        missing.set(`${source(d)}#${symbol.getName()}`, line + 1);
      }
    }
  }
  for (const entry of entries) {
    const file = program.getSourceFile(entry);
    const symbol = file && checker.getSymbolAtLocation(file);
    if (!symbol) throw new Error(`Cannot resolve the public API for ${entry}`);
    for (const exposed of checker.getExportsOfModule(symbol)) visit(exposed);
  }
  return new Map([...missing].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));
}

/** @param {Iterable<string>} current @param {Iterable<string>} allowed */
export function compareExamples(current, allowed) {
  const missing = new Set(current);
  const baseline = new Set(allowed);
  return {
    added: [...missing].filter((key) => !baseline.has(key)),
    fixed: [...baseline].filter((key) => !missing.has(key)),
  };
}

/**
 * Entries `current` adds to the `older` baseline. One whose package and symbol name match an entry
 * `current` drops is the same export in a moved file, not new debt; each dropped entry excuses one.
 * @param {Iterable<string>} current @param {Iterable<string>} older
 */
export function addedDebt(current, older) {
  const { added, fixed } = compareExamples(current, older);
  const id = (/** @type {string} */ key) =>
    `${key.split('/').slice(0, 2).join('/')}#${key.slice(key.lastIndexOf('#') + 1)}`;
  /** @type {Map<string, number>} */
  const moved = new Map();
  for (const key of fixed) moved.set(id(key), (moved.get(id(key)) ?? 0) + 1);
  return added.filter((key) => {
    const left = moved.get(id(key)) ?? 0;
    if (left > 0) moved.set(id(key), left - 1);
    return left === 0;
  });
}

/** @param {string} ref */
function readOlderLedger(ref) {
  if (!/^[0-9a-f]{40}$/i.test(ref)) throw new Error('PUBLIC_EXAMPLES_BASE must be a commit SHA.');
  const git = (/** @type {string[]} */ args) =>
    execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024 });
  git(['rev-parse', '--verify', `${ref}^{commit}`]);
  if (!git(['ls-tree', '--name-only', ref, '--', LEDGER]).trim()) return undefined;
  return JSON.parse(git(['show', `${ref}:${LEDGER}`]));
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const missing = missingExamples(publicEntries(), ROOT);
  /** @type {string[]} */
  const baseline = JSON.parse(readFileSync(join(ROOT, LEDGER), 'utf8'));
  const { added, fixed } = compareExamples(missing.keys(), baseline);
  for (const key of added)
    console.error(`Missing public @example: ${key} (line ${missing.get(key)})`);
  if (added.length) process.exitCode = 1;
  if (fixed.length && process.argv.includes('--prune') && !added.length) {
    writeFileSync(join(ROOT, LEDGER), `${JSON.stringify([...missing.keys()], null, 2)}\n`);
  } else if (fixed.length) {
    console.error(`Prune ${fixed.length} fixed entries with pnpm lint:examples:prune.`);
    process.exitCode = 1;
  }
  const ref = process.env['PUBLIC_EXAMPLES_BASE'];
  if (ref && !/^0+$/.test(ref)) {
    const older = readOlderLedger(ref);
    if (older) {
      const regression = addedDebt(baseline, older);
      for (const key of regression)
        console.error(`Example debt cannot be added to the baseline: ${key}`);
      if (regression.length) process.exitCode = 1;
    }
  }
  if (missing.size)
    console.warn(
      `Public API examples: ${missing.size - added.length} existing warnings. Add @example when touching these exports and prune the baseline.`,
    );
  else console.log('Public API examples: no missing examples.');
}
