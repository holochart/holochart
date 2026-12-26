import { describe, expect, it } from 'vitest';
import { newerRelease, pinVersions, stalePins } from '../../apps/docs/scripts/gen-versions.ts';

const versions = { holochart: '1.2.0-beta.3', three: '0.190.0' };
const pin = (text: string): string => pinVersions(text, versions).text;

describe('pinned versions', () => {
  it('fills in install commands, CDN links and share payloads', () => {
    expect(pin('npm install @mk7s/holochart-traces-3d@0.1.0-alpha.0 three@0.186.0')).toBe(
      'npm install @mk7s/holochart-traces-3d@1.2.0-beta.3 three@0.190.0',
    );
    expect(pin('https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1.0/dist/x.js')).toBe(
      'https://cdn.jsdelivr.net/npm/@mk7s/holochart@1.2.0-beta.3/dist/x.js',
    );
    expect(pin('docker pull ghcr.io/holochart/holochart-render:0.1.0-alpha.0')).toBe(
      'docker pull ghcr.io/holochart/holochart-render:1.2.0-beta.3',
    );
    expect(pin('{ "holochart": "0.1.0-alpha.0" }')).toBe('{ "holochart": "1.2.0-beta.3" }');
    expect(pin('`0.1.0-alpha.0` is on\nnpm.')).toBe('`1.2.0-beta.3` is on\nnpm.');
    expect(pin('`0.1.0-alpha.0` is on npm.')).toBe('`1.2.0-beta.3` is on npm.');
    expect(pin('{ "name": "holochart", "version": "0.1.0" }')).toBe(
      '{ "name": "holochart", "version": "1.2.0-beta.3" }',
    );
  });

  it.each([
    'Measured in `0.1.0-alpha.0`.',
    '<Since version="0.1.0-alpha.1" />',
    'npm install @mk7s/holochart@alpha @types/three@latest',
    'https://cdn.jsdelivr.net/npm/@mk7s/holochart@0.1/dist/x.js',
  ])('leaves %j alone', (text) => {
    expect(pinVersions(text, versions)).toEqual({ text, stale: [] });
  });

  it('keeps the pins of a marked paragraph only, and reports lines', () => {
    const text =
      'a\n\n[Tested](x/three@0.1.0)\nin May. <!-- keep-version -->\n\nb\nadd three@0.2.0\n';
    expect(pinVersions(text, versions)).toEqual({
      text: text.replace('0.2.0', '0.190.0'),
      stale: [{ line: 7, found: '0.2.0', expected: '0.190.0' }],
    });
  });

  // On a failure: pnpm --filter @mk7s/holochart-docs gen:release
  it('match release-state.ts everywhere', async () => {
    expect(await stalePins()).toEqual([]);
  });

  it('notice a release that the docs have not caught up with', () => {
    expect(newerRelease(['0.1.0-alpha.0', '0.1.0-alpha.1'], '0.1.0-alpha.0')).toBe('0.1.0-alpha.1');
    expect(newerRelease(['0.1.0-alpha.0', '0.1.0-alpha.1'], '0.1.0-alpha.1')).toBeUndefined();
  });
});
