import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { expect, it } from 'vitest';
import {
  diagrams,
  importEdges,
  scanModules,
  traceBoundaryViolations,
  traceFamilyEdges,
  workspaceConnections,
} from './module-graph.ts';

it('distinguishes type-only statements, runtime imports, and literal lazy modules', () => {
  expect(
    importEdges(
      'entry.ts',
      [
        "import { type T } from './types.ts';",
        "import thing, { type Extra, config } from './static.ts';",
        "import './register.ts';",
        "import type { Named } from './types.ts';",
        "export { type Alias } from './types.ts';",
        "export * from './public.ts';",
        "type Wrapped = import('./type-query.ts').Wrapped;",
        "const lazy = () => import('./lazy.ts');",
        "const name = './not-an-edge.ts'; import(name);",
        "// import './comment.ts';",
      ].join('\n'),
    ),
  ).toEqual([
    { specifier: './lazy.ts', kind: 'dynamic' },
    { specifier: './public.ts', kind: 'static' },
    { specifier: './register.ts', kind: 'static' },
    { specifier: './static.ts', kind: 'static' },
    { specifier: './type-query.ts', kind: 'type' },
    { specifier: './types.ts', kind: 'type' },
  ]);
});

it('resolves workspace exports and relative crossings, then flags added or retired family edges', () => {
  const root = mkdtempSync(join(tmpdir(), 'holochart-module-graph-'));
  const stats = '@mk7s/holochart-traces-stats';
  const basic = '@mk7s/holochart-traces-basic';
  const statsPath = 'packages/traces-stats/src/index.ts';
  const basicPath = 'packages/traces-basic/src/scatter.ts';
  const put = (relative: string, text: string) => {
    const file = join(root, relative);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
  };
  try {
    put(
      'packages/traces-basic/package.json',
      JSON.stringify({
        name: basic,
        exports: { './*': { source: './src/*.ts', import: './dist/*.js' } },
      }),
    );
    put('packages/traces-stats/package.json', JSON.stringify({ name: stats }));
    put(
      statsPath,
      'import { x } from "' +
        basic +
        '/scatter";\nexport type { T } from "../../traces-basic/src/scatter.ts";',
    );
    put(basicPath, 'export const x = 1; export type T = number;');
    put('packages/traces-basic/src/scatter.test.ts', 'throw new Error("fixtures excluded");');

    const graph = scanModules(root);
    expect(graph.modules).toHaveLength(2);
    expect(graph.modules.find((mod) => mod.path === statsPath)?.edges).toEqual([
      { specifier: basic + '/scatter', kind: 'static', package: basic, target: basicPath },
      {
        specifier: '../../traces-basic/src/scatter.ts',
        kind: 'type',
        package: basic,
        target: basicPath,
      },
    ]);
    expect(workspaceConnections(graph)).toEqual([
      { from: stats, to: basic, kinds: new Set(['static', 'type']) },
    ]);
    expect(diagrams(graph).dot).toContain(
      JSON.stringify(statsPath) + ' -> ' + JSON.stringify(basicPath),
    );
    const existing = traceFamilyEdges(graph);
    expect(existing).toHaveLength(2);
    expect(traceBoundaryViolations(graph, existing)).toEqual([]);
    expect(traceBoundaryViolations(graph, existing.slice(0, 1))).toEqual([
      'New cross-family dependency: ' + existing[1],
    ]);
    expect(traceBoundaryViolations(graph, [...existing, 'old.yaml static disappeared'])).toEqual([
      'Remove obsolete cross-family exception: old.yaml static disappeared',
    ]);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
