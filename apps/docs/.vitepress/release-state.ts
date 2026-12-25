import { compareVersionsDesc, parseVersion } from './versions.ts';

/**
 * Public install availability, maintained independently for npm and PyPI.
 * Change an artifact to published only after publication; enable its quick path only after
 * a clean install/render smoke test of that exact version. Building locally is not publishing.
 */
export type ArtifactState = {
  packageName: string;
  registry: 'npm' | 'PyPI';
} & (
  | { status: 'unpublished'; version?: never; smokeTested?: never }
  | { status: 'published'; version: string; smokeTested: boolean }
);

export const releaseState = {
  // Smoke-tested 2026-12-25: a clean `npm install` of this version with three 0.187.0, built
  // with Vite 8, drew a 2D chart, a 3D surface and a choropleth and exported a PNG in headless
  // Chromium with no request outside the page's origin. The script-tag build of the npm package
  // drew the same three, with its files served locally at their jsDelivr addresses.
  npm: {
    packageName: '@mk7s/holochart',
    registry: 'npm',
    status: 'published',
    version: '0.1.0-alpha.2',
    smokeTested: true,
  },
  pypi: { packageName: 'holochart-py', registry: 'PyPI', status: 'unpublished' },
} as const satisfies Record<'npm' | 'pypi', ArtifactState>;

export type InstallEcosystem = 'javascript' | 'python';

/** A registry release and a publicly cloneable source checkout are separate availability states. */
export const sourceInstallState = {
  javascript: { publicRef: 'main', requiredPath: 'packages/holochart' },
  // On public `main` since the first alpha; the "Python notebook bridge" workflow builds and
  // runs it there on every change.
  python: { publicRef: 'main', requiredPath: 'packages/holochart-py' },
} as const;

/** Tested peer from the repository catalog; update alongside npm release verification. */
export const threeInstallTarget = 'three@0.187.0';

/** Never advertise an unverified release, an empty version, or a registry dist-tag. */
export function registryInstallCommand(artifact: ArtifactState): string | undefined {
  if (artifact.status !== 'published' || !artifact.smokeTested) return undefined;
  const exactVersion = /^\d+\.\d+\.\d+(?:[-.][0-9A-Za-z]+)*$/;
  if (!exactVersion.test(artifact.version) || artifact.version === '0.0.0') return undefined;
  return artifact.registry === 'npm'
    ? `npm install ${artifact.packageName}@${artifact.version} ${threeInstallTarget}`
    : `python -m pip install '${artifact.packageName}[plotly]==${artifact.version}'`;
}

export function installStatus(artifact: ArtifactState): string {
  if (artifact.status === 'unpublished') return `${artifact.registry}: source install only`;
  if (!registryInstallCommand(artifact))
    return `${artifact.registry}: release awaiting install verification`;
  return `${artifact.registry}: ${artifact.version} available`;
}

/** The npm version the install commands give readers, or `undefined` before the first release. */
export function publishedVersion(artifact: ArtifactState = releaseState.npm): string | undefined {
  return artifact.status === 'published' ? artifact.version : undefined;
}

/** Whether readers can install a feature that first ships in version `since`. */
export function isPublished(since: string, published = publishedVersion()): boolean {
  if (!parseVersion(since)) throw new Error(`"${since}" is not a version.`);
  return published !== undefined && compareVersionsDesc(published, since) <= 0;
}

/** The label on a feature the published version lacks; `undefined` once it can be installed. */
export function sinceLabel(since: string, published = publishedVersion()): string | undefined {
  if (isPublished(since, published)) return undefined;
  return published === undefined
    ? `Ships in ${since}.`
    : `Ships in ${since}, not in the published ${published}.`;
}

/** What the site describes beyond the published version. */
export interface UnpublishedDocs {
  published: string;
  /** The newest section of the changelog page, e.g. `#unreleased`. */
  anchor: string;
}

/**
 * Compare the generated changelog with the published version. Its newest section is "Unreleased"
 * while changes wait for a release, then the new version until `releaseState` names it. Returns
 * `undefined` when the docs describe what readers install.
 */
export function unpublishedDocs(
  changelog: string,
  published = publishedVersion(),
): UnpublishedDocs | undefined {
  const newest = /^## (\S+)\s*$/m.exec(changelog)?.[1];
  if (!newest || !published) return undefined;
  if (newest === 'Unreleased') return { published, anchor: '#unreleased' };
  if (isPublished(newest, published)) return undefined;
  // VitePress's heading anchor for a version: `0.1.0-alpha.1` is `_0-1-0-alpha-1`.
  return { published, anchor: `#_${newest.replace(/[.+-]+/g, '-')}` };
}
