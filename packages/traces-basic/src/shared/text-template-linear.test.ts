import { describe, expect, it } from 'vitest';
import { formatTemplate } from './text-template.ts';

describe('bar and pie text templates', () => {
  it('stay linear on unclosed variables (code scanning `js/polynomial-redos`)', () => {
    const start = performance.now();
    formatTemplate(`%{{9:${'%{{9:|'.repeat(100_000)}`, {} as never);
    expect(performance.now() - start).toBeLessThan(1000);
  });
});
