import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { addedDebt, compareExamples, missingExamples } from '../../tools/lint/public-examples.mjs';

describe('public @example lint', () => {
  it('follows re-exports and namespaces, but ignores private and internal declarations', () => {
    const root = mkdtempSync(join(tmpdir(), 'hc-public-examples-'));
    const write = (name: string, content: string) => {
      const path = join(root, name);
      writeFileSync(path, content);
      return path;
    };
    try {
      write(
        'impl.ts',
        [
          'export function missing() {}',
          '/** @internal */ export interface Internal {}',
          'export class Widget { method() {} }',
          '/** @example documented() */ export function documented() {}',
          '/** @example */ export const empty = 0;',
          'function notExported() {}',
        ].join('\n'),
      );
      const index = write(
        'index.ts',
        "export * as kit from './impl.ts';\nexport { missing as alias } from './impl.ts';",
      );
      const sub = write('sub.ts', "export * from './impl.ts';");
      expect([...missingExamples([index, sub], root)]).toEqual([
        ['impl.ts#Widget', 3],
        ['impl.ts#empty', 5],
        ['impl.ts#missing', 1],
      ]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('does not let fixing one missing example pay for a different missing example', () => {
    expect(compareExamples(['a#unchanged', 'c#new'], ['a#unchanged', 'b#fixed'])).toEqual({
      added: ['c#new'],
      fixed: ['b#fixed'],
    });
    expect(compareExamples(['a#unchanged'], ['a#unchanged', 'b#fixed'])).toEqual({
      added: [],
      fixed: ['b#fixed'],
    });
  });

  it('lets a baseline entry move with its export, but not stand in for another', () => {
    const older = ['packages/a/src/x.ts#Moved', 'packages/a/src/x.ts#Fixed'];
    expect(addedDebt(['packages/a/src/shared/x.ts#Moved'], older)).toEqual([]);
    // A fixed export does not excuse a different one, or the same name in another package.
    expect(addedDebt(['packages/a/src/y.ts#Other', 'packages/b/src/x.ts#Fixed'], older)).toEqual([
      'packages/a/src/y.ts#Other',
      'packages/b/src/x.ts#Fixed',
    ]);
    // One dropped entry excuses one added entry.
    expect(addedDebt(['packages/a/src/y.ts#Moved', 'packages/a/src/z.ts#Moved'], older)).toEqual([
      'packages/a/src/z.ts#Moved',
    ]);
  });
});
