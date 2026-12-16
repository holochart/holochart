/**
 * V3-C3: `create-holochart-trace` writes a trace package that typechecks against this repository's
 * sources and whose own tests pass. The generated tests are imported into this file, so they run
 * here with the workspace's `source` resolution: a change to the trace contract that breaks
 * plugins written from the scaffold fails this suite.
 */
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterAll, describe, expect, it } from 'vitest';
import { registry } from '../../packages/holochart/src/index.ts';
import '../../packages/holochart/src/geo.ts';
import '../../packages/holochart/src/graph.ts';
import '../../packages/holochart/src/decisiontree.ts';
import { BUILT_IN, parseArgs, scaffold } from '../../tools/create-holochart-trace/index.mjs';

const ROOT = path.resolve(import.meta.dirname, '../..');
// In `examples/`, whose dependencies link `@mk7s/holochart` and `@mk7s/holochart-render` to the
// workspace packages. A dot folder: the sandbox's example glob skips it, and git ignores it.
const dir = mkdtempSync(path.join(ROOT, 'examples/.scaffold-'));
const generated = scaffold({ type: 'lollipopcheck', dir, title: 'Lollipop check', force: true });
afterAll(() => rmSync(dir, { recursive: true, force: true }));

// The generated package's own tests, run in this suite.
await import(pathToFileURL(path.join(dir, 'test/lollipopcheck.test.ts')).href);

describe('create-holochart-trace', () => {
  it('writes every part of a trace package', () => {
    expect(generated.written.sort()).toEqual(
      [
        '.gitignore',
        'README.md',
        'example/figure.ts',
        'example/gallery.ts',
        'example/index.html',
        'example/main.ts',
        'package.json',
        'src/calc.ts',
        'src/describe.ts',
        'src/hover.ts',
        'src/index.ts',
        'src/schema.ts',
        'src/view.ts',
        'test/lollipopcheck.test.ts',
        'tsconfig.json',
      ].sort(),
    );
  });

  it('fills every placeholder', () => {
    for (const file of generated.written) {
      const text = readFileSync(path.join(dir, file), 'utf8');
      expect(text, file).not.toMatch(/__[A-Z_]+__/);
    }
    const pkg = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8'));
    const version = JSON.parse(
      readFileSync(path.join(ROOT, 'packages/holochart/package.json'), 'utf8'),
    ).version;
    expect(pkg.name).toBe('holochart-trace-lollipopcheck');
    expect(pkg.peerDependencies['@mk7s/holochart']).toBe(`^${version}`);
  });

  it('typechecks against the workspace sources', () => {
    const config = path.join(dir, 'tsconfig.check.json');
    writeFileSync(
      config,
      JSON.stringify({
        extends: path.relative(dir, path.join(ROOT, 'tsconfig.base.json')),
        compilerOptions: { noEmit: true, types: [] },
        include: ['src', 'test', 'example'],
      }),
    );
    const tsc = path.join(ROOT, 'node_modules/typescript/bin/tsc');
    expect(() =>
      execFileSync(process.execPath, [tsc, '-p', config], { cwd: ROOT, stdio: 'pipe' }),
    ).not.toThrow();
  }, 120_000);

  it('refuses names that are not trace types or are taken', () => {
    expect(() => scaffold({ type: 'Lollipop', dir })).toThrow(/lowercase/);
    expect(() => scaffold({ type: 'lolli-pop', dir })).toThrow(/lowercase/);
    expect(() => scaffold({ type: 'scatter', dir })).toThrow(/plotly\.js trace type/);
    expect(() => scaffold({ type: 'lollipopcheck', dir })).toThrow(/not empty/);
  });

  it("reserves Holochart's trace types and plotly.js's", () => {
    // Less the trace the generated tests registered above.
    const registered = registry
      .list()
      .traces.map((t) => t.type)
      .filter((type) => type !== 'lollipopcheck');
    const compat = readFileSync(path.join(ROOT, 'apps/docs/reference/plotly-compat.md'), 'utf8');
    const section = compat.split('## Trace types')[1]!.split('\n## ')[0]!;
    const plotly = [...section.matchAll(/^\| `([a-z0-9]+)`/gm)].map((m) => m[1]!);
    expect(plotly.length).toBeGreaterThan(40);
    expect([...BUILT_IN].sort()).toEqual([...new Set([...registered, ...plotly])].sort());
  });

  it('parses its command line', () => {
    expect(parseArgs(['dots', '--dir', 'out', '--title', 'Dot plot', '--force'])).toEqual({
      type: 'dots',
      dir: 'out',
      title: 'Dot plot',
      force: true,
    });
    expect(() => parseArgs(['dots', '--dir'])).toThrow(/needs a value/);
  });
});
