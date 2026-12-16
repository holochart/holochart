import { afterEach, describe, expect, it, vi } from 'vitest';
import { scales, type NumericScaleModule } from './registry.ts';
import { createScale, isBuiltinScale } from './scale.ts';
import { computeTicks } from './ticks.ts';
import { createBreakMap, rawScale } from './breaks.ts';
import { createTickFormatter } from './format.ts';
import { supplyDefaults } from '../defaults/supply-defaults.ts';
import { createRegistry } from '../registry/registry.ts';
import type { FullAxis } from '../defaults/types.ts';

const cleanup: (() => void)[] = [];
function register(module: NumericScaleModule) {
  const stop = scales.register(module);
  cleanup.push(stop);
  return stop;
}
afterEach(() => {
  for (const stop of cleanup.splice(0)) stop();
});
const cube = (): NumericScaleModule => ({
  type: 'cube-test',
  forward: (value) => value ** 3,
  inverse: Math.cbrt,
  ticks: () => [0, 5, 10],
});

describe('numeric scale registry', () => {
  it('preserves native names, rejects collisions and returns snapshots', () => {
    expect(scales.names()).toContain('date');
    expect(scales.has(123)).toBe(false);
    expect(scales.get('date')).toBeUndefined();
    expect(() => register({ ...cube(), type: 'log' })).toThrow('reserved');
    expect(() => register({ ...cube(), type: 'not a name' })).toThrow('Invalid');
    register(cube());
    expect(() => register(cube())).toThrow('already registered');
    expect(scales.get('cube-test')).toBeDefined();
    const names = scales.names() as string[];
    names.push('fake');
    expect(scales.has('fake')).toBe(false);
  });

  it('validates methods provided by JavaScript plugins', () => {
    for (const key of ['forward', 'inverse', 'ticks', 'linearize'] as const) {
      expect(() => register({ ...cube(), [key]: 1 } as unknown as NumericScaleModule)).toThrow(key);
    }
  });

  it('captures mappings and makes disposal idempotent without removing a later definition', () => {
    const module = cube();
    const stop = register(module);
    const scale = createScale({ type: module.type, range: [0, 1000], length: 100 });
    module.forward = () => 0;
    expect(scale.d2l('$2')).toBe(8);
    expect(scale.d2l(null)).toBeNaN();
    expect(scale.r2l(10)).toBe(1000);
    expect(scale.l2r(125)).toBe(5);
    expect(scale.d2p(5)).toBe(12.5);
    expect(Number(scale.p2d(12.5))).toBeCloseTo(5);
    expect(isBuiltinScale(scale)).toBe(false);
    stop();
    expect(() => createScale({ type: module.type })).toThrow('Unknown scale');
    expect(scale.d2l(2)).toBe(8);
    register(cube());
    stop();
    expect(scales.has(module.type)).toBe(true);
  });

  it('prepares GPU columns through a private bulk hook without overwriting output tails', () => {
    const module = cube();
    const linearize = vi.fn((values: Float64Array, output: Float64Array) => {
      for (let i = 0; i < values.length; i++) output[i] = values[i]! ** 3;
      values.fill(99);
    });
    register({ ...module, linearize });
    const scale = createScale({ type: module.type });
    const source = new Float64Array([2, NaN, 3]);
    const output = new Float64Array([7, 7, 7, 7]);
    expect(scale.d2lArray(source, output)).toBe(output);
    expect([...output]).toEqual([8, NaN, 27, 7]);
    expect([...source]).toEqual([2, NaN, 3]);
    expect(linearize).toHaveBeenCalledOnce();
    expect(() => scale.d2lArray(source, new Float64Array(1))).toThrow('output');
  });

  it('compresses data-space breaks after mapping and keeps inverse ranges and raw scales', () => {
    const module = cube();
    const stop = register({
      ...module,
      linearize: (input, out) => {
        for (let i = 0; i < input.length; i++) out[i] = input[i]! ** 3;
      },
    });
    const breaks = createBreakMap([{ bounds: [2, 3] }, { values: [4], dvalue: 1 }], module.type)!;
    const scale = createScale({ type: module.type, breaks, range: [0, 920], length: 920 });
    expect([...scale.d2lArray([1, 2.5, 3, 4.5, 5, 8])]).toEqual([1, NaN, 8, NaN, 45, 432]);
    expect(scale.r2l(8)).toBe(432);
    expect(scale.l2r(432)).toBe(8);
    expect(scale.l2d(45)).toBe(5);
    stop();
    expect(rawScale(scale).definition).toBe(scale.definition);
    expect(rawScale(scale).d2l(2.5)).toBe(15.625);
    expect(() => createScale({ type: 'other', definition: scale.definition })).toThrow('mismatch');
  });

  it('accepts registered layout names and labels ticks and hover in data units', () => {
    const module = cube();
    register(module);
    const full = supplyDefaults(
      { layout: { xaxis: { type: module.type, range: [0, 10] } } },
      createRegistry(),
    );
    const axis = full.fullLayout['xaxis'] as FullAxis;
    expect(axis.type).toBe(module.type);
    const scale = createScale({ type: module.type, range: [0, 1000], length: 400 });
    expect(computeTicks(scale, axis)).toEqual([
      { l: 0, text: '0' },
      { l: 125, text: '5' },
      { l: 1000, text: '10' },
    ]);
    expect(createTickFormatter(scale, axis).label(125, true).text).toBe('5');
    expect(
      computeTicks(scale, {
        ...axis,
        tickmode: 'array',
        tickvals: [2, 8],
        ticktext: ['two', 'eight'],
      }),
    ).toEqual([
      { l: 8, text: 'two' },
      { l: 512, text: 'eight' },
    ]);
    scale.setRange(1000, 0);
    expect(computeTicks(scale, axis).map((tick) => tick.l)).toEqual([1000, 125, 0]);
  });
});
