import * as fc from 'fast-check';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

describe('property replay diagnostics', () => {
  let attempt = 0;
  const reportedAttempts: number[] = [];

  beforeAll(() => {
    const log = vi.spyOn(console, 'error').mockImplementation((message) => {
      if (String(message).includes('failed after running a property.')) {
        reportedAttempts.push(attempt);
      }
    });
    return () => log.mockRestore();
  });

  afterAll(() => {
    expect(attempt).toBeGreaterThanOrEqual(4);
    expect(reportedAttempts).toEqual([1, 3]);
  });

  it.fails('reports failures outside fast-check on the attempts that threw', { repeats: 3 }, () => {
    fc.assert(fc.property(fc.integer(), () => true));
    attempt++;
    if (attempt === 1 || attempt === 3) throw new Error('Intentional failure outside fast-check');
  });
});
