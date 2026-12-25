/** Pages may only say that something is missing while it is (backlog-docs.md KEEP-4). */
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  registeredTraceTypes,
  type HolochartSchema,
} from '../../apps/docs/scripts/gen-plotly-compat.ts';
import { readPlotlySchema } from '../../apps/docs/scripts/plotly-compat/plotly-schema.ts';
import {
  CLAIM_PAGES,
  fillClaims,
  stripClaimMarkers,
  UNSUPPORTED_TRACES,
  unsupportedTraceProblems,
} from '../../apps/docs/scripts/plotly-compat/support-claims.ts';
import { plotSchema } from '../../packages/core/src/index.ts';
import { discoverRegistry } from '../../tools/schema-gen/src/docs/discover.ts';

const read = (file: string): string => readFileSync(path.resolve(file), 'utf8');
let schema: HolochartSchema;

beforeAll(async () => {
  const { registry } = await discoverRegistry(path.resolve('.'));
  schema = plotSchema(registry) as unknown as HolochartSchema;
}, 60_000);

/** Whether an attribute container has a path such as `marker.gradient`. */
function has(attributes: unknown, attribute: string): boolean {
  let node = attributes as Record<string, unknown> | undefined;
  for (const key of attribute.split('.')) {
    if (typeof node !== 'object' || node === null || !(key in node)) return false;
    node = node[key] as Record<string, unknown>;
  }
  return true;
}

describe('claims about what is missing', () => {
  it('list exactly the Plotly trace types that no package registers', async () => {
    const plotly = Object.keys((await readPlotlySchema()).traces);
    const ours = registeredTraceTypes(schema);
    // On a failure: edit UNSUPPORTED_TRACES, then `pnpm --filter @mk7s/holochart-docs gen:compat`.
    expect(unsupportedTraceProblems(plotly, ours)).toEqual([]);

    const shipped = Object.keys(UNSUPPORTED_TRACES)[0]!;
    expect(unsupportedTraceProblems(plotly, [...ours, shipped])).toEqual([
      `"${shipped}" is listed as unsupported, but Holochart has it`,
    ]);
    expect(unsupportedTraceProblems([...plotly, 'newtype'], ours)).toEqual([
      '"newtype" is in Plotly and not in Holochart, but isn\'t listed',
    ]);
  });

  it.each(CLAIM_PAGES)('are up to date in %s', (file) => {
    const page = read(file);
    expect(fillClaims(page)).toBe(page);
    expect(stripClaimMarkers(page)).not.toMatch(/<!-- \/?claim/);
  });

  it('in the deviations by trace type name attributes the schema lacks', () => {
    const section = read('apps/docs/reference/plotly-compat.md')
      .split('### Deviations by trace type')[1]!
      .split(/^##/m)[0]!;
    const claims: string[] = [];
    const wrong: string[] = [];
    for (const [, types = '', text = ''] of section.matchAll(/^- \*\*(.+?)\*\*: (.*)$/gm)) {
      for (const [sentence] of text.matchAll(/(?<=^|\s)No `.*?\.(?=\s|$)/g)) {
        for (const [, name = ''] of sentence.matchAll(/`([\w.]+)(?::[^`]*)?`/g)) {
          for (const [, type = ''] of types.matchAll(/`(\w+)`/g)) {
            claims.push(`${type}.${name}`);
            const found = has(schema.traces[type]?.attributes, name);
            if (found || has(schema.layout.attributes, name)) wrong.push(`${type}: ${name}`);
          }
        }
      }
    }
    expect(claims).toContain('scattergeo.marker.line.dash');
    expect(wrong).toEqual([]);
  });
});
