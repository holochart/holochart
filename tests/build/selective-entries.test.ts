import { execFile } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { describe, expect, it } from 'vitest';
import { traceEntrypoints } from '../../packages/holochart/src/generated/trace-entry-catalog.ts';

const run = promisify(execFile);
const cwd = fileURLToPath(new URL('../../packages/holochart/', import.meta.url));
const manifest = JSON.parse(
  readFileSync(new URL('../../packages/holochart/package.json', import.meta.url), 'utf8'),
);

describe('public selective trace entries', () => {
  it('keeps /all as an alias of the existing full ESM module', async () => {
    const { stdout } = await run(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'import * as root from "@mk7s/holochart"; ' +
          'import * as all from "@mk7s/holochart/all"; console.log(root === all);',
      ],
      { cwd },
    );
    expect(stdout.trim()).toBe('true');
  });

  it.each(traceEntrypoints)('$path registers exactly $type', async ({ path, type, output }) => {
    expect(manifest.publishConfig.exports['./' + path]).toMatchObject({
      import: './dist/' + output + '.js',
      types: './dist/' + output + '.d.ts',
    });
    expect(manifest.sideEffects).toContain('./dist/' + output + '.js');
    const { stdout } = await run(
      process.execPath,
      [
        '--input-type=module',
        '-e',
        'import { registry } from "@mk7s/holochart-runtime"; ' +
          'await import(' +
          JSON.stringify('@mk7s/holochart/' + path) +
          '); ' +
          'console.log(JSON.stringify(registry.list()));',
      ],
      { cwd },
    );
    const listed = JSON.parse(stdout) as {
      traces: { type: string }[];
      components: { name: string }[];
    };
    expect(listed.traces.map((trace) => trace.type)).toEqual([type]);
    const component =
      output.endsWith('3d') ||
      /\/(?:surface|volume|mesh3d|cone|isosurface|streamtube)$/.test(output)
        ? 'scene'
        : output.endsWith('polar')
          ? 'polar'
          : /\/(?:scattergeo|choropleth)$/.test(output)
            ? 'geo'
            : /^(?:scatter|choropleth|density)map(?:box)?$/.test(type)
              ? 'tile-map'
              : undefined;
    expect(listed.components.map(({ name }) => name)).toEqual(component ? [component] : []);
  });
});
