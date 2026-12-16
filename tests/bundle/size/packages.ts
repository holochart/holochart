import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { ROOT, SIZE_ENTRIES, type SizeEntry } from './entries.ts';

/** Existing published packages had report-only rows before C9; future packages need budgets. */
const REPORT_ONLY_AT_ADOPTION = new Set([
  'components',
  'core',
  'express',
  'holochart',
  'locales',
  'render',
  'runtime',
  'themes',
  'traces-3d',
  'traces-basic',
  'traces-finance',
  'traces-geo',
  'traces-graph',
  'traces-hier',
  'traces-sci',
  'traces-stats',
]);

export interface PublishedPackage {
  readonly dir: string;
  readonly private?: boolean;
}

export function checkPublishedPackageBudgets(
  packages: readonly PublishedPackage[],
  entries: readonly Pick<SizeEntry, 'id' | 'imports' | 'limit'>[],
): string[] {
  const violations: string[] = [];
  for (const pkg of packages) {
    if (pkg.private) continue;
    const whole = entries.filter((entry) =>
      entry.imports?.some(
        (imp) =>
          imp.pkg === pkg.dir &&
          imp.names === undefined &&
          (imp.entry ?? 'index.js') === 'index.js',
      ),
    );
    if (whole.length === 0)
      violations.push(`${pkg.dir}: published package needs a whole-package size entry.`);
    else if (!REPORT_ONLY_AT_ADOPTION.has(pkg.dir) && !whole.some((entry) => entry.limit)) {
      violations.push(
        `${pkg.dir}: new published package needs a size budget and ledger entry (C9).`,
      );
    }
  }
  return violations;
}

export function publishedPackages(): PublishedPackage[] {
  const root = path.join(ROOT, 'packages');
  return readdirSync(root, { withFileTypes: true }).flatMap((entry) => {
    const manifest = path.join(root, entry.name, 'package.json');
    if (!entry.isDirectory() || !existsSync(manifest)) return [];
    const pkg = JSON.parse(readFileSync(manifest, 'utf8')) as { private?: boolean };
    return [{ dir: entry.name, ...(pkg.private !== undefined ? { private: pkg.private } : {}) }];
  });
}

export function assertPublishedPackageBudgets(): void {
  const violations = checkPublishedPackageBudgets(publishedPackages(), SIZE_ENTRIES);
  if (violations.length) throw new Error(`Package size policy (C9):\n- ${violations.join('\n- ')}`);
}
