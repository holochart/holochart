import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import { declaredExportFeatures, exportProbe } from './release-consumer-probes.ts';

const renderer = `
  export function render() {}
  export function createRenderer() { return { close: async () => {} }; }
`;

function run(source: string, features: readonly string[]) {
  const url = 'data:text/javascript,' + encodeURIComponent(source);
  const code = exportProbe(features).replace('"@mk7s/holochart-export"', JSON.stringify(url));
  return spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8' });
}

describe('the installed export consumer', () => {
  it('supports a renderer-only prerelease', () => {
    const features = declaredExportFeatures('export declare function render(): unknown;');
    expect(features).toEqual([]);
    expect(run(renderer, features).status).toBe(0);
  });

  it('checks declared function and re-export names, not type aliases or comments', () => {
    expect(
      declaredExportFeatures(`
        export declare function validateFigure(): unknown;
        export { localLink as shareLink } from './share.js';
      `),
    ).toEqual(['validateFigure', 'shareLink']);
    expect(
      declaredExportFeatures(`
        // export declare function validateFigure(): unknown;
        export type { SomeType as shareLink } from './share.js';
      `),
    ).toEqual([]);
  });

  it('rejects a missing capability that the installed package declares', () => {
    const result = run(renderer, ['shareLink']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('api.shareLink is not a function');
  });

  it('runs the modern helpers against a figure', () => {
    const source =
      renderer +
      `
      export function validateFigure(figure) { return { valid: figure.data[0].type === 'bar' }; }
      export function shareLink() { return 'https://example.test/v/#hc1.fixture'; }
    `;
    expect(run(source, ['validateFigure', 'shareLink']).status).toBe(0);
  });
});
