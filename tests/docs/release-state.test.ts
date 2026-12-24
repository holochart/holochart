import { describe, expect, it } from 'vitest';
import {
  installStatus,
  isPublished,
  registryInstallCommand,
  sinceLabel,
  threeInstallTarget,
  unpublishedDocs,
  type ArtifactState,
} from '../../apps/docs/.vitepress/release-state';
import { slugify } from '../../apps/docs/scripts/quality/links';
import { lintSince, parsePage } from '../../apps/docs/scripts/lint-pages';

describe('public install availability', () => {
  const npm: ArtifactState = {
    registry: 'npm',
    packageName: '@mk7s/holochart',
    status: 'unpublished',
  };
  const pypi: ArtifactState = {
    registry: 'PyPI',
    packageName: 'holochart-py',
    status: 'published',
    version: '0.1.0',
    smokeTested: true,
  };

  it('allows an independently verified Python release while npm stays unpublished', () => {
    expect(registryInstallCommand(npm)).toBeUndefined();
    expect(registryInstallCommand(pypi)).toBe(
      "python -m pip install 'holochart-py[plotly]==0.1.0'",
    );
    expect(installStatus(npm)).toBe('npm: source install only');
    expect(installStatus(pypi)).toBe('PyPI: 0.1.0 available');
  });

  it('requires a smoke test before advertising a published release', () => {
    const unverified: ArtifactState = { ...pypi, smokeTested: false };
    expect(registryInstallCommand(unverified)).toBeUndefined();
    expect(installStatus(unverified)).toBe('PyPI: release awaiting install verification');
  });

  it.each(['', 'alpha', 'latest', '0.0.0', '0.1.0; echo surprise'])(
    'does not generate an install command for invalid version %j',
    (version) => {
      expect(registryInstallCommand({ ...pypi, version })).toBeUndefined();
    },
  );

  it('pins a verified npm prerelease instead of a mutable dist-tag', () => {
    expect(
      registryInstallCommand({
        ...npm,
        status: 'published',
        version: '0.1.0-alpha.0',
        smokeTested: true,
      }),
    ).toBe(`npm install @mk7s/holochart@0.1.0-alpha.0 ${threeInstallTarget}`);
  });
});

describe('docs ahead of the published version', () => {
  it('labels a feature until the version that ships it is published', () => {
    expect(isPublished('0.1.0-alpha.1', '0.1.0-alpha.0')).toBe(false);
    expect(sinceLabel('0.1.0-alpha.1', '0.1.0-alpha.0')).toBe(
      'Ships in 0.1.0-alpha.1, not in the published 0.1.0-alpha.0.',
    );
    for (const published of ['0.1.0-alpha.1', '0.1.0-alpha.10', '0.1.0', '1.0.0']) {
      expect(sinceLabel('0.1.0-alpha.1', published), published).toBeUndefined();
    }
    expect(() => isPublished('next')).toThrow('"next" is not a version');
  });

  it('links to the newest changelog section while it is not published', () => {
    const released = '## 0.1.0-alpha.1\n\n### Minor changes\n\n## 0.1.0-alpha.0\n';
    expect(unpublishedDocs(`## Unreleased\n\n${released}`, '0.1.0-alpha.1')).toEqual({
      published: '0.1.0-alpha.1',
      anchor: '#unreleased',
    });
    // Between the version PR and the release-state edit: the version exists, npm may not have it.
    expect(unpublishedDocs(released, '0.1.0-alpha.0')).toEqual({
      published: '0.1.0-alpha.0',
      anchor: `#${slugify('0.1.0-alpha.1')}`,
    });
    expect(unpublishedDocs(released, '0.1.0-alpha.1')).toBeUndefined();
  });

  it('rejects `since` versions that were never released and are not still to come', () => {
    const versions = { released: ['0.1.0-alpha.2', '0.1.0-alpha.0'], current: '0.1.0-alpha.2' };
    const page = parsePage(
      'guides/x.md',
      [
        '---',
        'title: X',
        'since: 0.1.0-alpha.1',
        '---',
        '<Since version="0.1.0-alpha.0" />',
        '<Since inline version="0.1.0-alpha.3" />',
        '<Since version="soon" />',
        '<Since />',
      ].join('\n'),
    );
    expect(lintSince(page, versions).map((f) => /"(.*)"/.exec(f.message)?.[1])).toEqual([
      '0.1.0-alpha.1',
      'soon',
      '',
    ]);
  });
});
