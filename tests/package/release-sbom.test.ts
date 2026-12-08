import { expect, it } from 'vitest';
import { reviewSbom } from './release-sbom.ts';

const component = {
  name: '@mk7s/holochart',
  version: '0.1.0-alpha.1',
  purl: 'pkg:npm/%40mk7s/holochart@0.1.0-alpha.1',
  hashes: [{ alg: 'SHA-512', content: 'archive checksum' }],
  externalReferences: [
    { url: 'file:/tmp/shadow/archive.tgz' },
    { url: 'https://github.com/holochart/holochart' },
  ],
};
const expected = new Map([['@mk7s/holochart@0.1.0-alpha.1', 'archive checksum']]);

it('retains the verified archive and drops build-machine URLs', () => {
  const bom = JSON.parse(
    reviewSbom(JSON.stringify({ bomFormat: 'CycloneDX', components: [component] }), expected),
  );
  expect(bom.components).toEqual([
    { ...component, externalReferences: [{ url: 'https://github.com/holochart/holochart' }] },
  ]);
});

it('rejects missing, wrong-version and different archives instead of attaching the SBOM', () => {
  for (const components of [
    [],
    [{ ...component, version: '0.1.0-alpha.0' }],
    [{ ...component, hashes: [{ alg: 'SHA-512', content: 'other archive' }] }],
  ]) {
    expect(() =>
      reviewSbom(JSON.stringify({ bomFormat: 'CycloneDX', components }), expected),
    ).toThrow('SBOM does not describe the planned archive @mk7s/holochart@0.1.0-alpha.1');
  }
});
