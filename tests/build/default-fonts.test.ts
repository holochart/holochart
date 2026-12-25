import { existsSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { brotliCompressSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  DEFAULT_FONT_SOURCES,
  FONT_LICENSE_FILE,
  FONT_MODULE_DIR,
  FONT_SOURCE_DIR,
  GEN_COMMAND,
  REPO_ROOT,
  generateFontModules,
} from '../../scripts/fonts/generate-default-fonts.ts';
import { DEFAULT_FONT_FILES } from '../../packages/render/src/fonts/default-font-files.ts';
import { DEFAULT_FONT_FILES as CLASSIC_FACES } from '../../packages/render/src/fonts/default-font-files.script.ts';
import { coversLatin } from '../../packages/render/src/fonts/latin-coverage.ts';
import { LATIN_REGULAR } from '../../packages/render/src/fonts/embedded-latin.ts';

/**
 * The built-in default font (plan E2.18): the lazy `data:` URL modules are generated from the
 * committed OTF files, and the fonts ship with their license wherever they ship.
 */
const read = (rel: string): string => readFileSync(path.join(REPO_ROOT, rel), 'utf8');
const packageJson = (dir: string) =>
  JSON.parse(read(`packages/${dir}/package.json`)) as {
    files: string[];
    exports: Record<string, unknown>;
    publishConfig: { exports: Record<string, unknown> };
  };

describe('built-in default font modules', () => {
  const files = generateFontModules();

  it.each(Object.entries(files))('%s is up to date', (rel, expected) => {
    const abs = path.join(REPO_ROOT, rel);
    const actual = existsSync(abs) ? readFileSync(abs, 'utf8') : '';
    expect(actual === expected, `${rel} is stale: run \`${GEN_COMMAND}\``).toBe(true);
  });

  it('has no module without a font source', () => {
    const generated = readdirSync(path.join(REPO_ROOT, FONT_MODULE_DIR)).sort();
    expect(generated).toEqual(
      Object.keys(files)
        .map((rel) => path.basename(rel))
        .sort(),
    );
  });

  it('embeds each OTF file unchanged', () => {
    for (const source of DEFAULT_FONT_SOURCES) {
      const otf = readFileSync(path.join(REPO_ROOT, FONT_SOURCE_DIR, source.file));
      const module = Object.entries(files).find(([rel]) =>
        rel.endsWith(`/${source.file}`.replace('.otf', '.ts')),
      );
      const base64 = /'data:font\/otf;base64,([A-Za-z0-9+/=]+)'/.exec(module?.[1] ?? '')?.[1];
      expect(Buffer.from(base64 ?? '', 'base64').equals(otf), source.file).toBe(true);
    }
  });

  it('matches the faces the render package loads', () => {
    expect(DEFAULT_FONT_FILES.map((f) => [f.weight, f.style])).toEqual(
      DEFAULT_FONT_SOURCES.map((s) => [s.weight, s.style]),
    );
    for (const module of ['font-modules.ts', 'default-font-files.full.ts']) {
      const table = read(`packages/render/src/fonts/${module}`);
      for (const rel of Object.keys(files)) {
        expect(table).toContain(`import('./generated/${path.basename(rel)}')`);
      }
    }
  });
});

describe('font files and license ship together', () => {
  it('render ships the OTF sources with the license', () => {
    const sources = readdirSync(path.join(REPO_ROOT, FONT_SOURCE_DIR)).sort();
    expect(sources).toEqual(
      [
        FONT_LICENSE_FILE,
        'MANIFEST-holochart-latin.txt',
        ...DEFAULT_FONT_SOURCES.flatMap(({ file }) => [
          file,
          file.replace('texgyreheros-', 'holochart-latin-'),
        ]),
      ].sort(),
    );
    const pkg = packageJson('render');
    expect(pkg.files).toContain('fonts');
    expect(pkg.exports['./fonts/*']).toBe('./fonts/*');
    expect(pkg.publishConfig.exports['./fonts/*']).toBe('./fonts/*');
  });

  it('embeds the exact regular subset and only claims supported label glyphs', () => {
    const bytes = readFileSync(
      path.join(REPO_ROOT, FONT_SOURCE_DIR, 'holochart-latin-regular.otf'),
    );
    const embedded = Buffer.from(LATIN_REGULAR.split(',')[1]!, 'base64');
    expect(bytes.equals(embedded)).toBe(true);
    expect(brotliCompressSync(LATIN_REGULAR).byteLength).toBeLessThanOrEqual(15_000);
    expect(CLASSIC_FACES[0]).toMatchObject({ weight: 400, style: 'normal' });
    expect(coversLatin('Sales\n−2.5%')).toBe(true);
    // The symbols of indicator deltas, which TeX Gyre Heros lacks: no font is fetched for them.
    expect(coversLatin('▲12.5% ▼3')).toBe(true);
    expect(coversLatin('Café')).toBe(false);
    expect(coversLatin('東京')).toBe(false);
    expect(coversLatin('📈')).toBe(false);
  });

  it('the holochart IIFE build copies the fonts and license next to the script', () => {
    const config = read('packages/holochart/tsdown.config.ts');
    expect(config).toContain("copy: [{ from: '../render/fonts/*', to: 'dist/fonts' }]");
    const pkg = packageJson('holochart');
    expect(pkg.files).toContain('dist');
    expect(pkg.exports['./fonts/*']).toBe('./dist/fonts/*');
    expect(pkg.publishConfig.exports['./fonts/*']).toBe('./dist/fonts/*');
  });

  it('both THIRD_PARTY_NOTICES.md copies list TeX Gyre Heros and are identical', () => {
    const root = read('THIRD_PARTY_NOTICES.md');
    expect(read('packages/holochart/THIRD_PARTY_NOTICES.md')).toBe(root);
    expect(root).toContain('TeX Gyre Heros');
    expect(root).toContain('GUST Font License');
  });
});
