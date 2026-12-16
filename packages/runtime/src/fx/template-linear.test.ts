import { describe, expect, it } from 'vitest';
import { formatTemplate, splitExtra } from './template.ts';

/** These used to take quadratic time (code scanning `js/polynomial-redos`); hover text is untrusted. */
const N = 100_000;
const fast = (run: () => unknown) => {
  const start = performance.now();
  run();
  expect(performance.now() - start).toBeLessThan(1000);
};

describe('hover templates stay linear on adversarial text', () => {
  it('formatTemplate with unclosed variables', () => {
    fast(() => formatTemplate(`%{{${'%{{|'.repeat(N)}`, {}));
  });

  it('splitExtra with unclosed <extra> tags', () => {
    fast(() => splitExtra(`<extra>${'<extra>a'.repeat(N)}`));
    expect(splitExtra('a<EXTRA>b</extra>c<extra>d</extra>')).toEqual({
      text: 'ac<extra>d</extra>',
      extra: 'b',
    });
    expect(splitExtra('a<extra>b')).toEqual({ text: 'a<extra>b', extra: undefined });
    expect(splitExtra('x<extra></extra>')).toEqual({ text: 'x', extra: '' });
  });
});
