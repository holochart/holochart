import { describe, expect, it } from 'vitest';
import { cleanNumber } from '../scales/factory.ts';
import { numSeparate } from '../scales/format.ts';
import { splitSubplotKey } from '../schema/walk.ts';
import { guardUntrusted } from '../untrusted/untrusted.ts';
import { parseRichText } from './richtext.ts';

/**
 * Text that used to take quadratic time in these parsers (code scanning `js/polynomial-redos`):
 * 100 000 characters took tens of seconds. Figures can be untrusted, so each must stay linear.
 */
const N = 100_000;
const fast = (run: () => unknown) => {
  const start = performance.now();
  run();
  expect(performance.now() - start).toBeLessThan(1000);
};

describe('parsers stay linear on adversarial text', () => {
  it('cleanNumber', () => {
    fast(() => cleanNumber(`1${'\t'.repeat(N)}1`));
    expect(cleanNumber(' $1,200 ')).toBe(1200);
    expect(cleanNumber('1\t2')).toBeNaN();
  });

  it('numSeparate', () => {
    fast(() => numSeparate('9'.repeat(N)));
    expect(numSeparate('-1234567.5', '.,')).toBe('-1,234,567.5');
    expect(numSeparate('1234', '.,')).toBe('1234');
  });

  it('splitSubplotKey', () => {
    fast(() => splitSubplotKey(`${'1'.repeat(N)}x`));
    expect(splitSubplotKey('xaxis12')).toEqual(['xaxis', 12]);
    expect(splitSubplotKey('x010')).toEqual(['x0', 10]);
    expect(splitSubplotKey('xaxis1')).toEqual(['xaxis1', 1]);
    expect(splitSubplotKey('a\nb2')).toEqual(['a\nb2', 1]);
  });

  it('parseRichText', () => {
    fast(() => parseRichText(`<${'!'.repeat(N)}`));
    fast(() => parseRichText(`<b${' x'.repeat(N)}>bold</b>`));
  });

  it('guardUntrusted link removal', () => {
    fast(() => guardUntrusted({ data: [{ type: 'scatter', text: '<a '.repeat(30_000) }] }));
    const { figure } = guardUntrusted({
      data: [{ type: 'scatter', text: '<a href="https://x.org">go</a> <A\tHREF="y">on</A>' }],
    });
    expect(figure.data[0]!.text).toBe('go on');
  });
});
