import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const packages = join(import.meta.dirname, '../../packages');
const manifests = readdirSync(packages, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .flatMap(({ name: folder }) => {
    let manifest;
    try {
      manifest = JSON.parse(readFileSync(join(packages, folder, 'package.json'), 'utf8'));
    } catch (error) {
      // holochart-py is not an npm package.
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return [];
      throw error;
    }
    return manifest.private ? [] : [{ folder, manifest }];
  });

describe('published package manifests', () => {
  it('finds the packages', () => {
    expect(manifests.length).toBeGreaterThan(15);
  });

  // npm compares `repository.url` with the provenance of the release workflow and refuses a package
  // where they differ. One such package stopped the 0.1.0-alpha.1 release halfway.
  it.each(manifests)('packages/$folder has what npm needs for provenance', (entry) => {
    expect(entry.manifest.repository).toEqual({
      type: 'git',
      url: 'git+https://github.com/holochart/holochart.git',
      directory: `packages/${entry.folder}`,
    });
    expect(entry.manifest.publishConfig).toMatchObject({ access: 'public', provenance: true });
  });
});
