/**
 * The script files each library loads in the comparison page, and where they come from.
 *
 * Holochart is the repository's own script-tag build (`packages/holochart/dist`, run
 * `pnpm build:packages` first). plotly.js and d3 are the packages' own prebuilt browser files at
 * pinned versions, fetched with `npm pack` into `tools/bench/.vendor/` (ignored by git) and
 * checked against the integrity hash pinned here. They are not workspace dependencies: nothing
 * else in the repository uses them, and a benchmark should not move when the lockfile does.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import type { LibraryId } from './types.ts';

export const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');
export const VENDOR_DIR = path.join(REPO_ROOT, 'tools/bench/.vendor');
export const HOLOCHART_DIST = path.join(REPO_ROOT, 'packages/holochart/dist');

export interface VendorPackage {
  name: string;
  version: string;
  /** `dist.integrity` from the registry: the tarball must match it. */
  integrity: string;
  /** The browser file inside the package. */
  file: string;
}

export const PLOTLY: VendorPackage = {
  name: 'plotly.js-dist-min',
  version: '4.3.1',
  integrity:
    'sha512-l+I30mRR6RGc531WCrXHl2E8K17lVvsWBQFkYzz870FudpGLY3g3W/fgU97fP1Pt2fZXAV90miV56AvMufA9Eg==',
  file: 'plotly.min.js',
};

export const D3: VendorPackage = {
  name: 'd3',
  version: '7.9.2',
  integrity:
    'sha512-ZKb/mONPVKzaO5UlcWcwN8bS4ezvQaYu+bsou+XgNABdGC800kwH651ADTbbTxMPHW13UlvbQafdmJQDk1w7Mg==',
  file: 'dist/d3.min.js',
};

/** Where a package's browser file is served from (`/vendor/<name>@<version>/<file>`). */
export function vendorUrl(pkg: VendorPackage): string {
  return `/vendor/${pkg.name}@${pkg.version}/${pkg.file}`;
}

function vendorPath(pkg: VendorPackage): string {
  return path.join(VENDOR_DIR, `${pkg.name}@${pkg.version}`, pkg.file);
}

/** Fetch and unpack `pkg` unless it is already there; refuse a tarball with another hash. */
export function ensureVendored(pkg: VendorPackage): void {
  if (existsSync(vendorPath(pkg))) return;
  const target = path.join(VENDOR_DIR, `${pkg.name}@${pkg.version}`);
  mkdirSync(target, { recursive: true });
  console.log(`Fetching ${pkg.name}@${pkg.version} from the npm registry`);
  execFileSync('npm', ['pack', `${pkg.name}@${pkg.version}`, '--pack-destination', target], {
    stdio: ['ignore', 'ignore', 'inherit'],
  });
  const tarball = readdirSync(target).find((f) => f.endsWith('.tgz'));
  if (!tarball) throw new Error(`npm pack left no tarball for ${pkg.name}@${pkg.version}.`);
  const tarPath = path.join(target, tarball);
  const digest = `sha512-${createHash('sha512').update(readFileSync(tarPath)).digest('base64')}`;
  if (digest !== pkg.integrity) {
    throw new Error(
      `${pkg.name}@${pkg.version}: integrity ${digest} does not match the pinned ${pkg.integrity}.`,
    );
  }
  execFileSync('tar', ['-xzf', tarPath, '-C', target, '--strip-components=1'], {
    stdio: 'inherit',
  });
  if (!existsSync(vendorPath(pkg))) {
    throw new Error(`${pkg.name}@${pkg.version} has no ${pkg.file}.`);
  }
}

/** Map a served URL path to a file on disk, or `null` when it is not one of the library files. */
export function resolveServed(urlPath: string): string | null {
  const clean = decodeURIComponent(urlPath.split('?')[0] ?? '');
  if (clean.includes('..')) return null;
  if (clean.startsWith('/holochart/')) {
    return path.join(HOLOCHART_DIST, clean.slice('/holochart/'.length));
  }
  if (clean.startsWith('/vendor/')) return path.join(VENDOR_DIR, clean.slice('/vendor/'.length));
  return null;
}

/** The scripts a library's page loads, in order. 3D charts add Holochart's 3D add-on. */
export function scriptsFor(library: LibraryId, needs3D: boolean): string[] {
  switch (library) {
    case 'holochart':
      return [
        '/holochart/holochart.iife.min.js',
        ...(needs3D ? ['/holochart/holochart-3d.iife.min.js'] : []),
      ];
    case 'plotly':
    case 'plotly-gl':
      return [vendorUrl(PLOTLY)];
    case 'd3-svg':
    case 'd3-canvas':
      return [vendorUrl(D3)];
  }
}

/** The version string shown in the report. */
export function libraryVersion(library: LibraryId): string {
  if (library === 'holochart') {
    const pkg = JSON.parse(
      readFileSync(path.join(REPO_ROOT, 'packages/holochart/package.json'), 'utf8'),
    ) as { version: string };
    return `${pkg.version} (this checkout)`;
  }
  return library.startsWith('plotly') ? PLOTLY.version : D3.version;
}
