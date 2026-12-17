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

  // Vitest checks `fails` on every repeat, so every attempt throws: the odd ones after running a
  // property (reported) and the even ones before (not reported, as nothing was replayed).
  it.fails(
    'reports failures outside fast-check on the attempts that ran a property',
    { repeats: 3 },
    () => {
      attempt++;
      if (attempt % 2 === 0) throw new Error('Intentional failure before any property');
      fc.assert(fc.property(fc.integer(), () => true));
      throw new Error('Intentional failure outside fast-check');
    },
  );
});
