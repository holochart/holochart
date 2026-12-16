import { describe, expect, it } from 'vitest';
import { createScale, isBuiltinScale } from './scales/scale.ts';
import { createBreakMap } from './scales/breaks.ts';
import { scales } from './scales/registry.ts';
import { createWorkerScale, createWorkerBreakMap, isWorkerScaleType } from './worker.ts';
import type { BuiltinAxisType } from './scales/types.ts';

const types: BuiltinAxisType[] = [
  'linear',
  'log',
  'date',
  'category',
  'multicategory',
  'symlog',
  'sqrt',
  'logit',
];
describe('registry-free worker scales', () => {
  it.each(types)(
    'matches native scalar/array conversions, ranges, ticks and mapping identity for %s',
    (type) => {
      const options = {
        type,
        range: [-2, 3] as const,
        length: 480,
        categories: ['a', 'b'],
        multicategories: [
          ['g', 'a'],
          ['g', 'b'],
        ] as const,
        onWarning: () => {},
      };
      const native = createScale(options),
        worker = createWorkerScale(options);
      const values = [
        -10,
        -0,
        0,
        0.2,
        0.8,
        2,
        100,
        '$1,200',
        '2024',
        '2024-03-01',
        'a',
        ['g', 'b'],
        null,
        Infinity,
      ];
      expect(isWorkerScaleType(type)).toBe(true);
      expect(worker.d2lArray(values)).toEqual(native.d2lArray(values));
      for (const value of values) {
        expect(worker.d2l(value)).toBe(native.d2l(value));
        expect(worker.r2l(value)).toBe(native.r2l(value));
      }
      for (const value of [-2, -0, 0, 0.5, 2]) {
        expect(worker.l2d(value)).toBe(native.l2d(value));
        expect(worker.l2r(value)).toBe(native.l2r(value));
        expect(worker.l2p(value)).toBe(native.l2p(value));
      }
      expect(isBuiltinScale(worker)).toBe(isBuiltinScale(native));
      if (worker.definition) {
        expect(Object.isFrozen(worker.definition)).toBe(true);
        expect(worker.definition.ticks({ range: [0.1, 0.9], length: 480, count: 5 })).toEqual(
          native.definition!.ticks({ range: [0.1, 0.9], length: 480, count: 5 }),
        );
      }
      worker.setRange(8, -3);
      native.setRange(8, -3);
      worker.setLength(512);
      native.setLength(512);
      expect(worker.affine()).toEqual(native.affine());
    },
  );
  it('preserves range-break compression and masking exactly', () => {
    const items = [{ bounds: [2, 4] }, { values: [8], dvalue: 1 }];
    const native = createScale({ type: 'linear', breaks: createBreakMap(items, 'linear') }),
      worker = createWorkerScale({ type: 'linear', breaks: createWorkerBreakMap(items, 'linear') });
    expect(worker.breaks?.key).toBe(native.breaks?.key);
    expect(worker.d2lArray([0, 2, 3, 4, 8, 9, 10])).toEqual(
      native.d2lArray([0, 2, 3, 4, 8, 9, 10]),
    );
  });
  it('rejects plugin reconstruction while the main factory retains registration', () => {
    const stop = scales.register({
      type: 'worker-scale-plugin',
      forward: (v) => v ** 3,
      inverse: Math.cbrt,
      ticks: () => [],
    });
    try {
      const mapping = createScale({ type: 'worker-scale-plugin' });
      expect(mapping.d2l(2)).toBe(8);
      expect(isWorkerScaleType(mapping.type)).toBe(false);
      expect(isWorkerScaleType(null)).toBe(false);
      expect(() => createWorkerScale({ type: mapping.type })).toThrow('cannot be reconstructed');
      expect(() => createWorkerScale({ type: 'linear', definition: mapping.definition })).toThrow(
        'cannot be reconstructed',
      );
    } finally {
      stop();
    }
  });
});
