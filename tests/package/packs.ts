import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The publishable packages (every non-private `packages/*`) packed as users download them:
 * `pnpm pack` applies `publishConfig` (e.g. the published `exports` without `source`) and turns
 * `workspace:*` into real versions, which `npm pack` does not. Needs the packages built.
 *
 * CLI: `node tests/package/packs.ts <dir>` packs them all into `<dir>`; point `HOLOCHART_PACKS` at
 * it so `lint.ts` and the smoke test check those same tarballs (CI does).
 */
export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..');

export interface Pack {
  name: string;
  version: string;
  /** The package's directory in the workspace. */
  dir: string;
  /** Absolute path of the tarball. */
  tarball: string;
}

/** The publishable packages' names, versions and directories, in `packages/` order. */
export function publishablePackages(): Omit<Pack, 'tarball'>[] {
  const dirs = readdirSync(resolve(ROOT, 'packages'), { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => resolve(ROOT, 'packages', entry.name))
    .sort();
  return dirs.flatMap((dir) => {
    const file = resolve(dir, 'package.json');
    if (!existsSync(file)) return [];
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
      name: string;
      version: string;
      private?: boolean;
    };
    return manifest.private ? [] : [{ name: manifest.name, version: manifest.version, dir }];
  });
}

/** `pnpm pack` every publishable package into `outDir`. */
export function packAll(outDir: string): Pack[] {
  mkdirSync(outDir, { recursive: true });
  return publishablePackages().map((pkg) => {
    const out = execFileSync('pnpm', ['pack', '--pack-destination', outDir, '--json'], {
      cwd: pkg.dir,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'inherit'],
    });
    const { filename } = JSON.parse(out) as { filename: string };
    return { ...pkg, tarball: resolve(outDir, filename) };
  });
}

/**
 * When `$HOLOCHART_PACKS` is set, check those exact tarballs at the workspace versions. Pack into
 * `fallbackDir` only when no artifact directory was requested.
 */
export function getPacks(fallbackDir: string): Pack[] {
  const given = process.env.HOLOCHART_PACKS;
  if (given) {
    const packs = publishablePackages().map((pkg) => ({
      ...pkg,
      // pnpm's tarball name: `@scope/name` → `scope-name-<version>.tgz`.
      tarball: resolve(given, `${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`),
    }));
    const missing = packs.filter(
      ({ tarball }) => !statSync(tarball, { throwIfNoEntry: false })?.isFile(),
    );
    if (missing.length) {
      throw new Error(
        `Missing tarballs from HOLOCHART_PACKS=${given} at the workspace versions:\n${missing
          .map(({ tarball }) => `  ${basename(tarball)}`)
          .join('\n')}`,
      );
    }
    return packs;
  }
  return packAll(fallbackDir);
}

/** Verify the exact tarballs slated for publication, which can be a subset of the workspace. */
export function publishPlanPacks(planFile: string): Pack[] {
  const definition = JSON.parse(readFileSync(planFile, 'utf8')) as {
    version: number;
    plan: {
      kind: string;
      name: string;
      version: string;
      tarball?: { path: string; integrity?: string };
    }[][];
  };
  if (definition.version !== 1) throw new Error('Unsupported Changesets publish plan.');
  const packages = new Map(publishablePackages().map((pkg) => [pkg.name, pkg]));
  const base = dirname(resolve(planFile));
  return definition.plan.flat().flatMap((entry) => {
    if (entry.kind !== 'publish') return [];
    const pkg = packages.get(entry.name);
    if (!pkg || pkg.version !== entry.version)
      throw new Error(
        `Publish plan does not match workspace package ${entry.name}@${entry.version}.`,
      );
    const expectedPath = `packages/${pkg.name.replace(/^@/, '').replace('/', '-')}-${pkg.version}.tgz`;
    if (entry.tarball?.path !== expectedPath)
      throw new Error(
        `Unexpected tarball path for ${pkg.name}: ${entry.tarball?.path ?? 'missing'}.`,
      );
    const tarball = resolve(base, expectedPath);
    if (!statSync(tarball, { throwIfNoEntry: false })?.isFile())
      throw new Error(`Missing planned tarball for ${pkg.name}: ${tarball}.`);
    // Changesets v1 plans record the SHA-256 of the archive, not its extracted files.
    const { integrity } = entry.tarball;
    if (typeof integrity !== 'string' || !/^sha256-[A-Za-z0-9+/]{43}=$/.test(integrity))
      throw new Error(`Invalid or missing planned integrity for ${pkg.name}: ${expectedPath}.`);
    const actual = `sha256-${createHash('sha256').update(readFileSync(tarball)).digest('base64')}`;
    if (integrity !== actual)
      throw new Error(
        `Tarball integrity does not match the publish plan for ${pkg.name}: ${expectedPath}.`,
      );
    return [{ ...pkg, tarball }];
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const outDir = process.argv[2];
  if (!outDir) {
    console.error('Usage: node tests/package/packs.ts <out-dir>');
    process.exit(2);
  }
  for (const pack of packAll(resolve(outDir))) console.log(`${pack.name}: ${pack.tarball}`);
}
