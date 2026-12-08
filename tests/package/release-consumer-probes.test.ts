import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';
import {
  NO_LINKED_PICTURES,
  declaredExportFeatures,
  exportProbe,
} from './release-consumer-probes.ts';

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
        export { refreshDeck } from './index.js';
      `),
    ).toEqual(['validateFigure', 'shareLink', 'refreshDeck']);
    expect(
      declaredExportFeatures(`
        // export declare function validateFigure(): unknown;
        export type { SomeType as shareLink } from './share.js';
        export { type SomeDeck as refreshDeck } from './refresh.js';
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
      export async function refreshDeck(bytes) {
        if (!Buffer.isBuffer(bytes) || bytes.readUInt32LE(0) !== 0x04034b50) throw new Error('Not a ZIP');
        throw new Error(${JSON.stringify(NO_LINKED_PICTURES)});
      }
    `;
    expect(run(source, ['validateFigure', 'shareLink', 'refreshDeck']).status).toBe(0);
  });

  it('rejects slide refresh packages with a missing export or broken lazy module', () => {
    expect(run(renderer, ['refreshDeck']).stderr).toContain('does not export refreshDeck');
    const broken = `${renderer} export async function refreshDeck() { throw new Error('Lazy module missing'); }`;
    const result = run(broken, ['refreshDeck']);
    expect(result.status).toBe(1);
    expect(result.stderr).toContain('Lazy module missing');
  });
});
