import { color as d3color } from 'd3-color';
import fc from 'fast-check';
import { describe, expect, it } from 'vitest';
import { canonicalColor, toRGBA } from './color.ts';

/** What Holochart did when it parsed colors with d3-color. */
function reference(value: string): { text: string; rgba: number[] } | null {
  const c = d3color(value);
  if (!c) return null;
  const { r, g, b, opacity } = c.rgb();
  const unit = (v: number): number => (Number.isNaN(v) ? 0 : Math.min(1, Math.max(0, v)));
  return {
    text: c.rgb().formatRgb(),
    rgba: [...[r, g, b].map((v) => unit(v / 255)), unit(opacity)],
  };
}

function check(value: string): void {
  const expected = reference(value);
  expect(canonicalColor(value), value).toBe(expected?.text ?? null);
  const rgba = toRGBA(value);
  if (!expected) expect(rgba, value).toBeNull();
  else expected.rgba.forEach((v, i) => expect(rgba?.[i], value).toBeCloseTo(v, 9));
}

const NAMES =
  'aliceblue black BLUE rebeccapurple yellowgreen grey gray navy aqua cyan transparent Transparent';
const VALID =
  '#abc|#ABCD|#a1b2c3|#a1b2c3d4|#a1b2c300|#0000|rgb(1,2,3)|rgb( 1 , -2 , +300 )|rgb(10%,20.5%,.3%)|' +
  'rgba(1,2,3,.5)|rgba(1,2,3,0)|rgba(1,2,3,-1)|rgba(1,2,3,7)|rgba(1%,2%,3%,1e-1)|hsl(0,100%,50%)|' +
  'hsl(-30,50%,40%)|hsl(750.5,150%,40%)|hsl(120,-10%,40%)|hsl(200,50%,0%)|hsl(200,50%,100%)|' +
  'hsl(200,50%,130%)|hsla(200,50%,30%,.25)|hsla(200,50%,30%,0)| red ';
const INVALID =
  '|#|#ab|#abcde|#abcdefa|#ggg|rgb(1,2)|rgb(1,2,3,4)|rgba(1,2,3)|rgb(1.5,2,3)|rgb(1%,2,3)|rgb(1 2)|' +
  'rgb(1,2,3|rgb (1,2,3)|rgba(1,2,3,50%)|hsl(1,2,3)|hsl(10%,2%,3%)|hsl(1,2%,3%,1)|reddish|constructor|' +
  'rgb(1,,3)|rgb(1 %,2%,3%)|rgb(1.,2,3)|hsl(1e2,2%,3%)|lab(1,2,3)|var(--x)';

describe('parseColor', () => {
  it.each([...NAMES.split(' '), ...VALID.split('|'), ...INVALID.split('|')])(
    'reads %j as d3-color does',
    check,
  );

  it.each([
    ['rgb(255 165 0)', 'rgb(255,165,0)'],
    ['rgba(128 0 128 / 0.6)', 'rgba(128,0,128,0.6)'],
    ['rgb(100% 50% 0%/50%)', 'rgba(100%,50%,0%,0.5)'],
    ['hsl(120deg 60% 40%)', 'hsl(120,60%,40%)'],
    ['hsl( 180DEG 60% 40% )', 'hsl(180,60%,40%)'],
    ['hsl(0 60% 40% / .25)', 'hsla(0,60%,40%,.25)'],
  ])('reads %j, written with spaces', (value, commas) => {
    expect(toRGBA(value)).toEqual(toRGBA(commas));
  });

  it.each(['rgb(1 2 3 4)', 'rgb(1 2 3 /)', 'rgb(1deg 2 3)', 'hsl(10% 2% 3%)', 'hsl(1 2deg 3)'])(
    'does not read %j',
    (value) => {
      expect(toRGBA(value)).toBeNull();
    },
  );

  it('rounds whole percentages and hues as d3-color does', () => {
    for (let i = 0; i <= 100; i++) {
      check(`rgb(${i}%,${100 - i}%,50%)`);
      for (const [h, s] of [
        [i * 3.6, 100 - i],
        [i, 50],
        [360 - i, 35],
      ] as const) {
        check(`hsl(${h},${s}%,${i}%)`);
        check(`hsl(${Math.round(h)},${i}%,${s}%)`);
      }
    }
  });

  it('reads any color function, hex code and text as d3-color does', () => {
    const number = fc.oneof(
      fc.integer({ min: -400, max: 800 }).map(String),
      fc.double({ min: -2, max: 400, noNaN: true }).map(String),
    );
    const part = fc.tuple(number, fc.constantFrom('', '%', ' ')).map((p) => p.join(''));
    const name = fc.constantFrom('rgb', 'rgba', 'hsl', 'hsla');
    const functions = fc
      .tuple(name, fc.array(part, { minLength: 2, maxLength: 5 }))
      .map(([f, parts]) => `${f}(${parts.join(',')})`);
    const alike = fc
      .tuple(name, number, number, number, fc.constantFrom('', '%'), number)
      .map(([f, a, b, c, unit, alpha]) => {
        const first = f.startsWith('hsl') ? a : a + unit;
        return `${f}(${first},${b}${unit},${c}${unit}${f.endsWith('a') ? `,${alpha}` : ''})`;
      });
    const hex = fc.stringMatching(/^#[0-9a-fA-F]{2,9}$/);
    fc.assert(fc.property(fc.oneof(functions, alike, hex, fc.string()), check), { numRuns: 1000 });
  });
});
