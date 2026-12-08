/**
 * The figure JSON Schemas (backlogv3 V3-AG2) compile as draft 2020-12, accept every gallery
 * figure, and reject what validation rejects.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { Ajv2020 } from 'ajv/dist/2020.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { figureSchema, figureSchemas, SCHEMA_BASE_URL } from './schemas.ts';

const FIGURES = path.resolve(import.meta.dirname, '../../../apps/docs/public/gallery/figures');

/** Figures the schema rightly rejects, and why. */
const KNOWN: Readonly<Record<string, string>> = {
  // The demo swaps the two names (box has `boxpoints`, violin has `points`); validate warns too.
  'demos/election-2026/representation-box.json': 'box `points` should be `boxpoints`',
  'demos/election-2026/representation-violin.json': 'violin `boxpoints` should be `points`',
  // Symbols registered at run time (`registerMarkerSymbol`) are not in the static enum.
  'scatter/custom-symbols.json': 'runtime-registered marker symbols',
};

function figureFiles(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((name) => {
    const file = path.join(dir, name);
    return statSync(file).isDirectory() ? figureFiles(file) : name.endsWith('.json') ? [file] : [];
  });
}

let ajv: Ajv2020;

beforeAll(async () => {
  ajv = new Ajv2020({
    strict: true,
    allowUnionTypes: true,
    strictTuples: false,
    validateFormats: false,
  });
  for (const schema of Object.values(await figureSchemas())) ajv.addSchema(schema);
}, 60_000);

const validator = (file: string) => {
  const v = ajv.getSchema(`${SCHEMA_BASE_URL}${file}`);
  if (!v) throw new Error(`no schema ${file}`);
  return v;
};

describe('figure JSON Schemas', () => {
  it('compile in strict mode, every file', async () => {
    for (const file of Object.keys(await figureSchemas())) {
      expect(() => validator(file), file).not.toThrow();
    }
  });

  it('keep scatter core under 8k tokens', async () => {
    const core = await figureSchema('scatter', 'core');
    expect(JSON.stringify(core).length / 4).toBeLessThan(8_000);
    const full = await figureSchema('scatter', 'full');
    expect(JSON.stringify(full).length).toBeGreaterThan(JSON.stringify(core).length);
  });

  it('accept a plain figure and reject what validation rejects', () => {
    const figure = validator('figure.schema.json');
    expect(
      figure({
        data: [{ type: 'bar', x: ['a', 'b'], y: [1, 2] }],
        layout: { title: { text: 'T' } },
      }),
    ).toBe(true);
    expect(figure({ data: [{ type: 'scatter', mode: 'line' }] })).toBe(false);
    expect(figure({ data: [{ type: 'scatter', marker: { size: -1 } }] })).toBe(false);
    expect(figure({ data: [{ type: 'bar', colr: 'red' }] })).toBe(false);
    expect(figure({ data: [], layout: { xaxis: { type: 'logarithmic' } } })).toBe(false);
    expect(figure({ data: [{ type: 'nope' }] })).toBe(false);
  });

  it('accept every gallery figure (when captured)', () => {
    const files = figureFiles(FIGURES);
    if (files.length === 0) return; // `playwright test -c tools/gallery-gen/playwright.figures.config.ts`
    const figure = validator('figure.schema.json');
    const failures: string[] = [];
    for (const file of files) {
      if (KNOWN[path.relative(FIGURES, file)] !== undefined) continue;
      const { charts } = JSON.parse(readFileSync(file, 'utf8')) as {
        charts: { figure: unknown }[];
      };
      for (const chart of charts) {
        if (!figure(chart.figure)) {
          const e = figure.errors?.[0];
          failures.push(
            `${path.relative(FIGURES, file)}: ${e?.instancePath} ${e?.message} ${JSON.stringify(e?.params)}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  }, 300_000);
});
