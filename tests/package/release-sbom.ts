/** Build an npm-dependency SBOM from the exact archives slated for publication. */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { publishPlanPacks, type Pack } from './packs.ts';

interface Component {
  name: string;
  version: string;
  hashes?: { alg: string; content: string }[];
  externalReferences?: { url: string }[];
}

export function reviewSbom(source: string, expected: ReadonlyMap<string, string>): string {
  const document = JSON.parse(source) as { bomFormat?: string; components?: Component[] };
  if (document.bomFormat !== 'CycloneDX' || !Array.isArray(document.components)) {
    throw new Error('npm did not produce a CycloneDX SBOM.');
  }
  for (const [coordinate, checksum] of expected) {
    const matches = document.components.filter((c) => `${c.name}@${c.version}` === coordinate);
    if (
      !matches.length ||
      matches.some((c) => !c.hashes?.some((h) => h.alg === 'SHA-512' && h.content === checksum))
    ) {
      throw new Error(`SBOM does not describe the planned archive ${coordinate}.`);
    }
  }
  // npm emits absolute file: URLs for local tarballs. They are not portable distribution
  // links and disclose the packer's filesystem path. Keep package URLs and checksums instead.
  for (const component of document.components) {
    if (!component.externalReferences) continue;
    component.externalReferences = component.externalReferences.filter(
      (ref) => !ref.url.startsWith('file:'),
    );
    if (!component.externalReferences.length) delete component.externalReferences;
  }
  return JSON.stringify(document, null, 2) + '\n';
}

function releaseSbom(packs: Pack[]): string {
  const version =
    packs.find(({ name }) => name === '@mk7s/holochart')?.version ?? packs[0]?.version;
  if (!version) throw new Error('The release plan has no archives to describe.');
  const directory = mkdtempSync(join(tmpdir(), 'holochart-sbom-'));
  try {
    mkdirSync(join(directory, 'packages'));
    const local: Record<string, string> = {};
    const expected = new Map<string, string>();
    for (const { name, version, tarball } of packs) {
      const archive = `packages/${basename(tarball)}`;
      copyFileSync(tarball, join(directory, archive));
      local[name] = `file:${archive}`;
      expected.set(
        `${name}@${version}`,
        createHash('sha512').update(readFileSync(tarball)).digest('hex'),
      );
    }
    writeFileSync(
      join(directory, 'package.json'),
      JSON.stringify({
        name: 'holochart-npm-release',
        version,
        private: true,
        dependencies: local,
        overrides: local,
      }),
    );
    execFileSync(
      'npm',
      ['install', '--package-lock-only', '--ignore-scripts', '--no-audit', '--no-fund'],
      {
        cwd: directory,
        stdio: 'inherit',
      },
    );
    const document = execFileSync(
      'npm',
      ['sbom', '--package-lock-only', '--sbom-format=cyclonedx'],
      {
        cwd: directory,
        encoding: 'utf8',
      },
    );
    return reviewSbom(document, expected);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const plan = process.argv[2];
  if (!plan) throw new Error('Usage: node tests/package/release-sbom.ts <publish-plan.json>');
  const packs = publishPlanPacks(plan);
  const output = join(dirname(resolve(plan)), 'sbom.cdx.json');
  writeFileSync(output, releaseSbom(packs));
  console.log(`Wrote the npm dependency SBOM for ${packs.length} release archives to ${output}`);
}
