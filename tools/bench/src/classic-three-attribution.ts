/** Attribute the current classic bundle's minified bytes to three.js through its source map. */
import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import ts from 'typescript';
import { decodeSourceMappings, shortSource, top, type SourceMapLike } from './load/attribution.ts';

const bundle = resolve(process.argv[2] ?? 'packages/holochart/dist/holochart.iife.min.js');
const map = JSON.parse(readFileSync(bundle + '.map', 'utf8')) as SourceMapLike;
const script = readFileSync(bundle, 'utf8');
const lines = script.split('\n');
const byFile = new Map<string, number>();
const byDeclaration = new Map<string, number>();
const sources = map.sources.map((source) => ({
  source,
  path: resolve(dirname(bundle), source),
  isThree: shortSource(source).startsWith('three/'),
}));
const add = (map: Map<string, number>, key: string, bytes: number) =>
  map.set(key, (map.get(key) ?? 0) + bytes);

function scanSource(path: string) {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest);
  const ranges = source.statements.map((stmt) => {
    const start = source.getLineAndCharacterOfPosition(stmt.getStart(source)).line;
    const end = source.getLineAndCharacterOfPosition(stmt.end).line;
    const name =
      ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)
        ? stmt.name?.text
        : ts.isVariableStatement(stmt)
          ? stmt.declarationList.declarations.map((x) => x.name.getText(source)).join(', ')
          : undefined;
    return { start, end, name };
  });
  return (line: number) => {
    let low = 0;
    let high = ranges.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (ranges[mid]!.start <= line) low = mid + 1;
      else high = mid;
    }
    const match = ranges[low - 1];
    return match && line <= match.end ? (match.name ?? '<other>') : '<other>';
  };
}

const declarations = new Map<number, ReturnType<typeof scanSource>>();
let index = 0;
for (const mapped of decodeSourceMappings(map.mappings)) {
  const line = lines[index++] ?? '';
  for (let i = 0; i < mapped.length; i++) {
    const [col, file, original] = mapped[i]!;
    const info = sources[file];
    if (!info?.isThree) continue;
    const bytes = Buffer.byteLength(line.slice(col, mapped[i + 1]?.[0]));
    if (!bytes) continue;
    if (!declarations.has(file)) declarations.set(file, scanSource(info.path));
    add(byFile, shortSource(info.source), bytes);
    const name = declarations.get(file)!(original);
    add(byDeclaration, name, bytes);
  }
}

const direct = new Map<string, Set<string>>();
for (const info of sources) {
  if (!/\/packages\/[^/]+\/src\//.test(info.path)) continue;
  const source = ts.createSourceFile(
    info.path,
    readFileSync(info.path, 'utf8'),
    ts.ScriptTarget.Latest,
  );
  for (const stmt of source.statements) {
    if (!ts.isImportDeclaration(stmt) && !ts.isExportDeclaration(stmt)) continue;
    const specifier = stmt.moduleSpecifier;
    if (!specifier || !ts.isStringLiteralLike(specifier) || specifier.text !== 'three') continue;
    const clause = ts.isImportDeclaration(stmt) ? stmt.importClause : stmt.exportClause;
    if (
      !clause ||
      ('isTypeOnly' in clause && clause.isTypeOnly) ||
      (ts.isExportDeclaration(stmt) && stmt.isTypeOnly)
    )
      continue;
    const names = ts.isImportClause(clause) ? clause.namedBindings : clause;
    if (names && (ts.isNamedImports(names) || ts.isNamedExports(names))) {
      for (const entry of names.elements) {
        if (entry.isTypeOnly) continue;
        const name = (entry.propertyName ?? entry.name).text;
        const files = direct.get(name) ?? new Set<string>();
        files.add(relative(process.cwd(), info.path));
        direct.set(name, files);
      }
    }
  }
}

console.log(
  JSON.stringify(
    {
      scriptBytes: Buffer.byteLength(script),
      mappedThreeBytes: [...byFile.values()].reduce((a, b) => a + b, 0),
      byFile: Object.fromEntries(top(byFile, 100)),
      topLevelThreeDeclarations: Object.fromEntries(top(byDeclaration, byDeclaration.size)),
      threeImportSites: Object.fromEntries(
        [...direct.keys()].sort().map((name) => [name, [...direct.get(name)!].sort()]),
      ),
    },
    null,
    2,
  ),
);
