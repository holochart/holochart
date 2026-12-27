import { describe, expect, it } from 'vitest';
import { valueCategoryOrder } from './category-values.ts';

describe('valueCategoryOrder', () => {
  it('parses the value-based orders only', () => {
    expect(valueCategoryOrder('total descending')).toEqual({
      aggregate: 'total',
      descending: true,
    });
    expect(valueCategoryOrder('geometric mean descending')).toEqual({
      aggregate: 'geometric mean',
      descending: true,
    });
    expect(valueCategoryOrder('median ascending')).toEqual({
      aggregate: 'median',
      descending: false,
    });
    for (const o of [
      undefined,
      'trace',
      'array',
      'category ascending',
      'total',
      'total up',
      'geometric median ascending',
      'geometric mean  ascending',
      'geometric mean ascending extra',
    ]) {
      expect(valueCategoryOrder(o)).toBeUndefined();
    }
  });
});
