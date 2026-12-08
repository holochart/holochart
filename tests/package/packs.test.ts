import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, expect, it } from 'vitest';
import { publishablePackages, publishPlanPacks } from './packs.ts';

let directory: string;
const pkg = publishablePackages().find(({ name }) => name === '@mk7s/holochart-core')!;
const tarballPath = `packages/mk7s-holochart-core-${pkg.version}.tgz`;

beforeEach(() => {
  directory = mkdtempSync(join(tmpdir(), 'publish-plan-test-'));
  mkdirSync(join(directory, 'packages'));
});
afterEach(() => rmSync(directory, { recursive: true, force: true }));

function writePlan(path: string): string {
  const planFile = join(directory, 'publish-plan.json');
  const publish = { kind: 'publish', name: pkg.name, version: pkg.version, tarball: { path } };
  const tag = { kind: 'tag-only', name: '@mk7s/holochart', version: pkg.version };
  writeFileSync(planFile, JSON.stringify({ version: 1, plan: [[publish], [tag]] }));
  return planFile;
}

it('checks only the packages slated to publish and does not repack the workspace', () => {
  const tarball = join(directory, tarballPath);
  writeFileSync(tarball, 'packed bytes');
  expect(publishPlanPacks(writePlan(tarballPath))).toEqual([{ ...pkg, tarball }]);
});

it('rejects a missing or redirected planned tarball instead of packing a replacement', () => {
  expect(() => publishPlanPacks(writePlan(tarballPath))).toThrow('Missing planned tarball');
  expect(() => publishPlanPacks(writePlan('../other.tgz'))).toThrow('Unexpected tarball path');
});
