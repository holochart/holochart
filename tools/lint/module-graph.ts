import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, posix, relative, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import ts from 'typescript';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const SOURCE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const TEST = /(?:^|\/)(?:__tests__|__testing__)\/|\.(?:spec|test)\.[^.]+$/;

export type EdgeKind = 'static' | 'dynamic' | 'type';
export interface ImportEdge {
  specifier: string;
  kind: EdgeKind;
}
export interface ModuleEdge extends ImportEdge {
  target?: string;
  package?: string;
}
export interface Module {
  path: string;
  package: string;
  edges: ModuleEdge[];
}
interface Package {
  name: string;
  dir: string;
  exports: Record<string, unknown>;
}
export interface ModuleGraph {
  packages: string[];
  modules: Module[];
}

function literal(node?: ts.Node): string | undefined {
  return node && ts.isStringLiteralLike(node) ? node.text : undefined;
}

export function importEdges(filename: string, source: string): ImportEdge[] {
  const imports = new Map<string, ImportEdge>();
  const file = ts.createSourceFile(filename, source, ts.ScriptTarget.Latest, true);
  const add = (specifier: string | undefined, kind: EdgeKind) => {
    if (specifier) imports.set(kind + ':' + specifier, { specifier, kind });
  };
  function visit(node: ts.Node) {
    if (ts.isImportDeclaration(node)) {
      const clause = node.importClause;
      const named = clause?.namedBindings;
      const inlineTypes =
        !clause?.name &&
        named &&
        ts.isNamedImports(named) &&
        named.elements.length > 0 &&
        named.elements.every((item) => item.isTypeOnly);
      add(literal(node.moduleSpecifier), clause?.isTypeOnly || inlineTypes ? 'type' : 'static');
    } else if (ts.isExportDeclaration(node)) {
      const clause = node.exportClause;
      const inlineTypes =
        clause &&
        ts.isNamedExports(clause) &&
        clause.elements.length > 0 &&
        clause.elements.every((item) => item.isTypeOnly);
      add(literal(node.moduleSpecifier), node.isTypeOnly || inlineTypes ? 'type' : 'static');
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      add(literal(node.moduleReference.expression), node.isTypeOnly ? 'type' : 'static');
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
      add(literal(node.argument.literal), 'type');
    } else if (ts.isCallExpression(node)) {
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword)
        add(literal(node.arguments[0]), 'dynamic');
      else if (ts.isIdentifier(node.expression) && node.expression.text === 'require')
        add(literal(node.arguments[0]), 'static');
    }
    ts.forEachChild(node, visit);
  }
  visit(file);
  return [...imports.keys()].sort().map((key) => imports.get(key)!);
}

function packagesAt(root: string): Package[] {
  return readdirSync(join(root, 'packages'), { withFileTypes: true })
    .filter((dir) => dir.isDirectory())
    .flatMap(({ name: dirname }) => {
      const dir = 'packages/' + dirname;
      try {
        const { name, exports } = JSON.parse(readFileSync(join(root, dir, 'package.json'), 'utf8'));
        return [{ name, dir, exports: exports ?? {} } satisfies Package];
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
        throw error;
      }
    })
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

const sourceExport = (value: unknown): string | undefined => {
  if (typeof value === 'string') return value;
  if (typeof value !== 'object' || value === null) return undefined;
  const conditions = value as Record<string, unknown>;
  return sourceExport(conditions['source'] ?? conditions['import'] ?? conditions['default']);
};

function resolveExport(pkg: Package, path: string): string | undefined {
  if (Object.hasOwn(pkg.exports, path)) return sourceExport(pkg.exports[path]);
  for (const key of Object.keys(pkg.exports).sort((a, b) => b.length - a.length)) {
    const star = key.indexOf('*');
    if (star < 0) continue;
    const prefix = key.slice(0, star);
    const suffix = key.slice(star + 1);
    if (path.startsWith(prefix) && path.endsWith(suffix))
      return sourceExport(pkg.exports[key])?.replace(
        '*',
        path.slice(prefix.length, path.length - suffix.length),
      );
  }
  return undefined;
}

function workspaceName(specifier: string): string {
  const segments = specifier.split('/');
  return segments.slice(0, specifier.startsWith('@') ? 2 : 1).join('/');
}

export function scanModules(root = ROOT): ModuleGraph {
  const packages = packagesAt(root);
  const byName = new Map(packages.map((pkg) => [pkg.name, pkg]));
  const modules = new Map<string, Module>();
  for (const pkg of packages) {
    const src = join(root, pkg.dir, 'src');
    const paths = readdirSync(src, { recursive: true, withFileTypes: true })
      .filter((file) => file.isFile() && SOURCE.test(file.name))
      .map((file) => relative(root, join(file.parentPath, file.name)).split(sep).join('/'))
      .filter((path) => !TEST.test(path))
      .sort();
    for (const path of paths) modules.set(path, { path, package: pkg.name, edges: [] });
  }
  function find(path: string): string | undefined {
    if (modules.has(path)) return path;
    const stem = path.replace(/\.([cm]?)js$/, '.$1ts');
    if (modules.has(stem)) return stem;
    if (posix.extname(path)) return undefined;
    return ['.ts', '.mts', '.cts', '.tsx', '.js', '/index.ts', '/index.js']
      .map((suffix) => path + suffix)
      .find((candidate) => modules.has(candidate));
  }
  for (const mod of modules.values()) {
    for (const edge of importEdges(mod.path, readFileSync(join(root, mod.path), 'utf8'))) {
      const { specifier } = edge;
      if (specifier.startsWith('.')) {
        const normalized = posix.join(posix.dirname(mod.path), specifier);
        const target = find(normalized);
        const owner = target
          ? modules.get(target)?.package
          : packages.find((pkg) => normalized.startsWith(pkg.dir + '/'))?.name;
        mod.edges.push({ ...edge, ...(target && { target }), ...(owner && { package: owner }) });
        continue;
      }
      const pkg = byName.get(workspaceName(specifier));
      if (!pkg) {
        mod.edges.push(edge);
        continue;
      }
      const subpath = specifier === pkg.name ? '.' : '.' + specifier.slice(pkg.name.length);
      const file = resolveExport(pkg, subpath);
      const target = file ? find(posix.join(pkg.dir, file)) : undefined;
      mod.edges.push({ ...edge, package: pkg.name, ...(target && { target }) });
    }
  }
  return { packages: packages.map((pkg) => pkg.name), modules: [...modules.values()] };
}

export function workspaceConnections(graph: ModuleGraph) {
  const result = new Map<string, { from: string; to: string; kinds: Set<EdgeKind> }>();
  for (const mod of graph.modules) {
    for (const edge of mod.edges) {
      if (!edge.package || edge.package === mod.package) continue;
      const key = mod.package + ' ' + edge.package;
      const connection = result.get(key) ?? {
        from: mod.package,
        to: edge.package,
        kinds: new Set<EdgeKind>(),
      };
      connection.kinds.add(edge.kind);
      result.set(key, connection);
    }
  }
  return [...result.keys()].sort().map((key) => result.get(key)!);
}

const traceFamily = (pkg?: string) => pkg?.startsWith('@mk7s/holochart-traces-') ?? false;

export function traceFamilyEdges(graph: ModuleGraph): string[] {
  return graph.modules
    .flatMap((mod) =>
      traceFamily(mod.package)
        ? mod.edges
            .filter((edge) => edge.package !== mod.package && traceFamily(edge.package))
            .map((edge) => mod.path + ' ' + edge.kind + ' ' + edge.specifier)
        : [],
    )
    .sort();
}

export function traceBoundaryViolations(graph: ModuleGraph, existing: readonly string[]): string[] {
  const before = new Set(existing);
  const after = new Set(traceFamilyEdges(graph));
  return [
    ...[...after]
      .filter((edge) => !before.has(edge))
      .map((edge) => 'New cross-family dependency: ' + edge),
    ...[...before]
      .filter((edge) => !after.has(edge))
      .map((edge) => 'Remove obsolete cross-family exception: ' + edge),
  ];
}

const quoted = (text: string) => JSON.stringify(text);
const short = (name: string) => name.replace(/^@mk7s\/holochart-?/, '') || 'holochart';
export function diagrams(graph: ModuleGraph) {
  const connections = workspaceConnections(graph);
  const ids = new Map(graph.packages.map((name, i) => [name, 'p' + i]));
  const packageDiagram = [
    '# Workspace module dependencies',
    '',
    '<!-- Generated by tools/lint/module-graph.ts. -->',
    '',
    'Regenerate with `pnpm graph:modules`. CI regenerates in memory and checks both files.',
    'Arrows point from each importing package to a dependency. Dashed arrows have only',
    'type imports. A lazy label marks a dependency reached only by dynamic or type imports.',
    '',
    '```mermaid',
    'flowchart LR',
    ...graph.packages.map((name) => '  ' + ids.get(name) + '[' + quoted(short(name)) + ']'),
    ...connections.map(({ from, to, kinds }) => {
      const arrow = kinds.has('static') ? ' --> ' : kinds.has('dynamic') ? ' -->|lazy| ' : ' -.-> ';
      return '  ' + ids.get(from) + arrow + ids.get(to);
    }),
    '```',
    '',
    '[Full source module graph](module-dependencies.dot) includes every production JS/TS module',
    'under the workspace package `src/` trees, including generated declarations, and their imports,',
    're-exports and literal lazy imports. Test fixtures, nonliteral imports and asset loading are',
    'outside the source graph. Leftover specifiers appear as external or unresolved nodes.',
    '',
    ...graph.packages.map(
      (name) =>
        '- `' +
        name +
        '` — ' +
        graph.modules.filter((m) => m.package === name).length +
        ' source modules',
    ),
    '',
  ].join('\n');
  const edges = graph.modules.flatMap((mod) =>
    mod.edges.map((edge) => {
      const target =
        edge.target ?? (edge.package ? edge.package + ': ' + edge.specifier : edge.specifier);
      const attr =
        edge.kind === 'type' ? ' [style=dashed]' : edge.kind === 'dynamic' ? ' [style=dotted]' : '';
      return '  ' + quoted(mod.path) + ' -> ' + quoted(target) + attr + ';';
    }),
  );
  const dot = [
    '// Generated by tools/lint/module-graph.ts. Dashed = type; dotted = dynamic.',
    'digraph modules {',
    ...graph.packages.flatMap((pkg, i) => [
      '  subgraph cluster_' + i + ' {',
      '    label=' + quoted(pkg) + ';',
      ...graph.modules
        .filter((m) => m.package === pkg)
        .map((mod) => '    ' + quoted(mod.path) + ';'),
      '  }',
    ]),
    ...edges,
    '}',
    '',
  ].join('\n');
  return { packageDiagram, dot };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const graph = scanModules();
  const { packageDiagram, dot } = diagrams(graph);
  const check = process.argv.includes('--check');
  if (check) {
    const legacy = readFileSync(join(ROOT, 'tools/lint/trace-family-legacy-edges.txt'), 'utf8')
      .split(/\r?\n/)
      .filter((line) => line.trim() && !line.startsWith('#'));
    for (const issue of traceBoundaryViolations(graph, legacy)) {
      console.error(issue);
      process.exitCode = 1;
    }
  }
  for (const [name, generated] of [
    ['module-dependencies.md', packageDiagram],
    ['module-dependencies.dot', dot],
  ] as const) {
    const file = join(ROOT, 'docs/perf', name);
    if (!check) writeFileSync(file, generated);
    else if (readFileSync(file, 'utf8') !== generated) {
      console.error(name + ' is stale. Run pnpm graph:modules.');
      process.exitCode = 1;
    }
  }
}
