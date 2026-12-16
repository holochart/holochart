import { afterEach, describe, expect, it } from 'vitest';
import { subplots, type SubplotModule } from './registry.ts';
import { makeSubplots } from './make-subplots.ts';

const cleanup: (() => void)[] = [];
const register = (module: SubplotModule) => {
  const stop = subplots.register(module);
  cleanup.push(stop);
  return stop;
};
afterEach(() => {
  for (const stop of cleanup.splice(0)) stop();
});

describe('subplot placement registry', () => {
  it('places scene, polar and geo domains with independent numbering and references', () => {
    const sp = makeSubplots({
      rows: 2,
      cols: 3,
      specs: [
        [{ type: 'scene' }, { type: 'polar' }, { type: 'geo' }],
        [{ type: 'scene' }, { type: 'polar' }, { type: 'geo' }],
      ],
    });
    expect(sp.cells.flat().map((cell) => cell?.id)).toEqual([
      'scene',
      'polar',
      'geo',
      'scene2',
      'polar2',
      'geo2',
    ]);
    for (const cell of sp.cells.flat()) {
      expect(sp.layout[cell!.id!]).toEqual({ domain: cell!.domain });
      expect(cell!.domain.y).toEqual(cell!.row === 1 ? [0.575, 1] : [0, 0.425]);
    }
    expect(sp.place({ type: 'scatter3d', scene: 'scene99' }, 2, 1).scene).toBe('scene2');
    expect(sp.place({ type: 'scatterpolar' }, 2, 2).subplot).toBe('polar2');
    expect(sp.place({ type: 'scattergeo' }, 2, 3).geo).toBe('geo2');
    expect(() => sp.place({}, 1, 1, { secondaryY: true })).toThrow('no secondary');
  });

  it('preserves xy sharing, spans and domain trace properties in mixed grids', () => {
    const sp = makeSubplots({
      rows: 2,
      cols: 3,
      sharedX: true,
      specs: [
        [{ secondaryY: true }, { type: 'scene', rowspan: 2 }, { type: 'domain' }],
        [{}, null, { type: 'polar' }],
      ],
    });
    expect(sp.cells[0]![0]!.xaxis).toBe(sp.cells[1]![0]!.xaxis);
    expect(sp.cells[0]![1]!.domain.y).toEqual([0, 1]);
    const original = { type: 'pie', domain: { column: 1 } };
    const placed = sp.place(original, 1, 3);
    expect(placed.domain?.column).toBe(1);
    expect(placed.domain?.x).toEqual(sp.cells[0]![2]!.domain.x);
    expect(original.domain).toEqual({ column: 1 });
    expect(() => sp.place({}, 2, 2)).toThrow('covered by the span');
    expect(() => makeSubplots({ specs: [[{ type: 'geo', secondaryY: true }]] })).toThrow(
      'secondaryY',
    );
  });

  it('makes future families available on registration and captures the placement metadata', () => {
    for (const type of ['ternary', 'smith', 'map']) {
      const stop = register({ type, kind: 'container', layoutKey: type, traceKey: 'subplot' });
      const sp = makeSubplots({ rows: 1, cols: 2, specs: [[{ type }, { type }]] });
      stop();
      expect(sp.cells[0]![1]!.id).toBe(`${type}2`);
      expect(sp.place({}, 1, 2)).toEqual({ subplot: `${type}2` });
      expect(() => makeSubplots({ specs: [[{ type }]] })).toThrow('unregistered');
      register({ type, kind: 'container', layoutKey: type, traceKey: 'subplot' });
      stop();
      expect(subplots.get(type)).toBeDefined();
    }
  });

  it('rejects invalid metadata and duplicates without changing the registry', () => {
    expect(() => register({ type: 'xy', kind: 'cartesian' })).toThrow('already registered');
    expect(() => register({ type: 'bad name', kind: 'domain' })).toThrow('Invalid');
    expect(() => register({ type: 'bad', kind: 'other' } as unknown as SubplotModule)).toThrow(
      'kind',
    );
    expect(() => register({ type: 'bad', kind: 'container' })).toThrow('layoutKey');
    expect(() =>
      register({ type: 'bad', kind: 'container', layoutKey: 'xaxis', traceKey: 'subplot' }),
    ).toThrow('reserved');
    expect(() =>
      register({ type: 'bad', kind: 'container', layoutKey: 'good', traceKey: 'type' }),
    ).toThrow('reserved');
    const names = subplots.names() as string[];
    names.push('extra');
    expect(subplots.get('extra')).toBeUndefined();
  });

  it('supports registered cartesian and domain aliases', () => {
    register({ type: 'custom-xy', kind: 'cartesian' });
    register({ type: 'custom-domain', kind: 'domain' });
    const sp = makeSubplots({
      cols: 2,
      specs: [[{ type: 'custom-xy', secondaryY: true }, { type: 'custom-domain' }]],
    });
    expect(sp.place({}, 1, 1, { secondaryY: true })).toEqual({ xaxis: 'x', yaxis: 'y2' });
    expect(sp.place({}, 1, 2).domain).toEqual(sp.cells[0]![1]!.domain);
  });
});
