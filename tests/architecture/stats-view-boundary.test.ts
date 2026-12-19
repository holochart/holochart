import { readFileSync, readdirSync } from 'node:fs';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const PACKAGES = [
  {
    name: 'stats',
    families: ['contour', 'parcoords', 'parcats'],
    forbidden:
      /\/(?:shared\/contour\/plot|parcoords\/(?:plot|brush|interaction)|parcats\/(?:plot|drag))\.ts$/,
  },
  {
    name: 'hier',
    families: ['treemap', 'sunburst', 'sankey'],
    forbidden:
      /\/(?:shared\/hierarchy-rect\/(?:plot|tween)|sunburst\/(?:plot|tween)|sankey\/(?:plot|drag))\.ts$/,
  },
  {
    name: 'finance',
    families: ['indicator'],
    forbidden: /\/(?:indicator\/(?:plot|layout)|shared\/(?:calc-stream|directions))\.ts$/,
  },
  {
    name: '3d',
    families: [],
    forbidden: /\/scatter3d\/(?:view|clip-view|plot-data|line-mesh|surface)\.ts$/,
  },
];

/** Source folders of the families whose drawing lives with siblings that share it (SPLIT-1). */
const FAMILY_DIRS: Record<string, string> = {
  contour: 'shared/contour',
  treemap: 'shared/hierarchy-rect',
};
const dirOf = (family: string): string => FAMILY_DIRS[family] ?? family;

/** Inspect shipped modules and their static imports; a dynamic import is a separate load. */
function staticSources(entry: URL): string[] {
  const seen = new Set<string>(),
    sources = new Set<string>();
  const visit = (url: URL): void => {
    if (seen.has(url.href)) return;
    seen.add(url.href);
    const code = readFileSync(url, 'utf8');
    const map = JSON.parse(readFileSync(new URL(`${url.href}.map`), 'utf8')) as {
      sources: string[];
    };
    for (const source of map.sources) sources.add(source);
    const file = ts.createSourceFile(
      url.pathname,
      code,
      ts.ScriptTarget.Latest,
      true,
      ts.ScriptKind.JS,
    );
    for (const statement of file.statements) {
      const specifier =
        ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)
          ? statement.moduleSpecifier
          : undefined;
      if (specifier && ts.isStringLiteral(specifier) && specifier.text.startsWith('./')) {
        visit(new URL(specifier.text, url));
      }
    }
  };
  visit(entry);
  return [...sources];
}

for (const { name, families, forbidden } of PACKAGES) {
  const dist = new URL(`../../packages/traces-${name}/dist/`, import.meta.url);
  describe(`${name} drawing boundary (C9)`, () => {
    it('keeps drawing implementation out of the initial package closure', () => {
      const sources = staticSources(new URL('index.js', dist));
      for (const family of families) {
        expect(sources).toContain(`../src/${dirOf(family)}/renderer.ts`);
      }
      if (name === '3d') expect(sources).toContain('../src/scatter3d/plot.ts');
      expect(sources.filter((source) => forbidden.test(source))).toEqual([]);
    });
    it.each(families)('ships the %s view in its own lazy chunk', (family) => {
      const chunks = readdirSync(dist).filter((file) =>
        new RegExp(`^${family}-view-[\\w-]+\\.js$`).test(file),
      );
      expect(chunks).toHaveLength(1);
      expect(staticSources(new URL(chunks[0]!, dist))).toContain(`../src/${dirOf(family)}/plot.ts`);
    });
    if (name === '3d') {
      it('ships scatter3d drawing and clipping together in a lazy chunk', () => {
        const chunks = readdirSync(dist).filter((file) => /^view-[\w-]+\.js$/.test(file));
        expect(chunks).toHaveLength(1);
        const sources = staticSources(new URL(chunks[0]!, dist));
        expect(sources).toContain('../src/scatter3d/view.ts');
        expect(sources).toContain('../src/scatter3d/clip-view.ts');
      });
    }
    if (name === 'finance') {
      it('ships price append math in one first-use chunk', () => {
        const chunks = readdirSync(dist).filter((file) => /^price-stream-[\w-]+\.js$/.test(file));
        expect(chunks).toHaveLength(1);
        const sources = staticSources(new URL(chunks[0]!, dist));
        expect(sources).toContain('../src/shared/calc-stream.ts');
        expect(sources).toContain('../src/shared/directions.ts');
      });
    }
  });
}
