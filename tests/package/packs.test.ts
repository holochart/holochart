import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { getPacks, publishablePackages, publishPlanPacks } from './packs.ts';

let directory: string;
const pkg = publishablePackages().find(({ name }) => name === '@mk7s/holochart-core')!;
const tarballPath = `packages/mk7s-holochart-core-${pkg.version}.tgz`;
const packedBytes = 'packed bytes';
const packedIntegrity = `sha256-${createHash('sha256').update(packedBytes).digest('base64')}`;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'publish-plan-test-'));
  mkdirSync(join(directory, 'packages'));
});
afterEach(() => {
  vi.unstubAllEnvs();
  rmSync(directory, { recursive: true, force: true });
});

function writePlan(path: string, integrity: string | null = packedIntegrity): string {
  const planFile = join(directory, 'publish-plan.json');
  const tarball = integrity === null ? { path } : { path, integrity };
  const publish = { kind: 'publish', name: pkg.name, version: pkg.version, tarball };
  const tag = { kind: 'tag-only', name: '@mk7s/holochart', version: pkg.version };
  writeFileSync(planFile, JSON.stringify({ version: 1, plan: [[publish], [tag]] }));
  return planFile;
}

it('checks only the packages slated to publish and does not repack the workspace', () => {
  const tarball = join(directory, tarballPath);
  writeFileSync(tarball, packedBytes);
  expect(publishPlanPacks(writePlan(tarballPath))).toEqual([{ ...pkg, tarball }]);
});

it('rejects a missing or redirected planned tarball instead of packing a replacement', () => {
  expect(() => publishPlanPacks(writePlan(tarballPath))).toThrow('Missing planned tarball');
  expect(() => publishPlanPacks(writePlan('../other.tgz'))).toThrow('Unexpected tarball path');
});

it('rejects a correctly named archive whose bytes differ from the plan', () => {
  writeFileSync(join(directory, tarballPath), 'Packed bytes');
  expect(() => publishPlanPacks(writePlan(tarballPath))).toThrow(
    'Tarball integrity does not match the publish plan for @mk7s/holochart-core',
  );
});

it('rejects a missing or malformed archive digest', () => {
  writeFileSync(join(directory, tarballPath), packedBytes);
  for (const integrity of [null, 'sha256-not-a-valid-digest']) {
    expect(() => publishPlanPacks(writePlan(tarballPath, integrity))).toThrow(
      'Invalid or missing planned integrity for @mk7s/holochart-core',
    );
  }
});

it('uses the supplied tarball directory without writing replacements', () => {
  const supplied = join(directory, 'packages');
  const fallback = join(directory, 'fresh-packs');
  vi.stubEnv('HOLOCHART_PACKS', supplied);
  const expected = publishablePackages().map((entry) => ({
    ...entry,
    tarball: join(supplied, `${entry.name.slice(1).replace('/', '-')}-${entry.version}.tgz`),
  }));
  for (const { tarball } of expected) writeFileSync(tarball, 'packed bytes');
  expect(getPacks(fallback)).toEqual(expected);
  expect(existsSync(fallback)).toBe(false);

  rmSync(join(directory, tarballPath));
  mkdirSync(join(directory, tarballPath)); // The expected archive must actually be a file.
  writeFileSync(join(supplied, 'mk7s-holochart-core-0.0.0.tgz'), 'other version');
  expect(() => getPacks(fallback)).toThrow(`mk7s-holochart-core-${pkg.version}.tgz`);
  expect(existsSync(fallback)).toBe(false);
});
