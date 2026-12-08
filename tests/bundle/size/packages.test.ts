import { describe, expect, it } from 'vitest';
import { SIZE_ENTRIES } from './entries.ts';
import { budgetKB } from './policy.ts';
import { checkPublishedPackageBudgets, publishedPackages } from './packages.ts';

describe('package size coverage and working room (C9)', () => {
  it('measures every current published package and budgets each new package', () => {
    expect(checkPublishedPackageBudgets(publishedPackages(), SIZE_ENTRIES)).toEqual([]);
  });
  it('rejects unmeasured, partially measured and unbudgeted new published packages', () => {
    const pkg = [{ dir: 'new-package' }];
    expect(checkPublishedPackageBudgets(pkg, [])).toHaveLength(1);
    expect(
      checkPublishedPackageBudgets(pkg, [
        { id: 'partial', limit: '1 kB', imports: [{ pkg: 'new-package', names: ['oneExport'] }] },
      ]),
    ).toHaveLength(1);
    expect(
      checkPublishedPackageBudgets(pkg, [{ id: 'new', imports: [{ pkg: 'new-package' }] }]),
    ).toHaveLength(1);
    expect(
      checkPublishedPackageBudgets(pkg, [
        { id: 'new', limit: '1 kB', imports: [{ pkg: 'new-package' }] },
      ]),
    ).toEqual([]);
    expect(checkPublishedPackageBudgets([{ dir: 'private', private: true }], [])).toEqual([]);
  });
  it('gates the full initial entry at 97% of its ordinary budget', () => {
    const full = SIZE_ENTRIES.find((entry) => entry.id === 'full')!;
    const room = SIZE_ENTRIES.find((entry) => entry.id === 'full-headroom')!;
    expect(room.file).toBe('tests/bundle/size/dist/full.js');
    expect(budgetKB(room.limit!)).toBeCloseTo(budgetKB(full.limit!) * 0.97, 6);
  });
});
