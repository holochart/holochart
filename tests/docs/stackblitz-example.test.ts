import { describe, expect, it } from 'vitest';
import { releaseState, threeInstallTarget } from '../../apps/docs/.vitepress/release-state.ts';
import { stackBlitzExample } from '../../apps/docs/.vitepress/theme/stackblitz-example.ts';

describe('StackBlitz examples', () => {
  it('install the published version, not the one in this checkout', () => {
    const project = stackBlitzExample('Bar', 'void 0;', ['@mk7s/holochart', 'three', 'd3-array']);
    const manifest = JSON.parse(project.files['package.json']!) as {
      dependencies: Record<string, string>;
    };
    expect(manifest.dependencies).toEqual({
      '@mk7s/holochart': releaseState.npm.version,
      three: threeInstallTarget.replace('three@', ''),
      'd3-array': '*',
    });
  });
});
