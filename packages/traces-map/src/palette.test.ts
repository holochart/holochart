import { type FullTrace } from '@mk7s/holochart-core';
import { describe, expect, it } from 'vitest';
import { mapHoverText } from './map-text.ts';
import { mapColorMapping, supplyMapColorscaleDefaults } from './palette.ts';

describe('z color range', () => {
  const domain = (input: Record<string, unknown>, extent: [number, number] = [-1, 6]) => {
    const trace: Record<string, unknown> = { type: 'choroplethmap' };
    supplyMapColorscaleDefaults(
      input,
      ((path: string, fallback: unknown) => (trace[path] = input[path] ?? fallback)) as never,
    );
    const mapping = mapColorMapping(trace as FullTrace, {} as never, extent)!;
    return [mapping.cmin, mapping.cmax];
  };

  it('follows the data, centered on `zmid`', () => {
    expect(domain({})).toEqual([-1, 6]);
    expect(domain({ zmid: 0 })).toEqual([-6, 6]);
    expect(domain({ zmid: 5 })).toEqual([-1, 11]);
  });

  it('takes one bound or both, unless `zauto` is on', () => {
    expect(domain({ zmin: 0, zmax: 4 })).toEqual([0, 4]);
    expect(domain({ zmax: 4 })).toEqual([-1, 4]);
    expect(domain({ zmin: 0, zmax: 4, zauto: true })).toEqual([-1, 6]);
  });
});

describe('map hover text', () => {
  const at = (hoverinfo: string | undefined, fields: Record<string, unknown>, more = {}) =>
    mapHoverText({ type: 'scattermap', hoverinfo, ...more } as unknown as FullTrace, 1, fields);

  it('follows `hoverinfo`', () => {
    const place = { lon: 2.35, lat: 48.86 };
    const text = { text: ['', 'Paris'] };
    expect(at(undefined, place, text)).toBe('(48.86°, 2.35°)<br>Paris');
    expect(at('lon+text', place, text)).toBe('lon: 2.35°<br>Paris');
    expect(at('y', place, text)).toBe('lat: 48.86°');
    expect(at('all', place, { ...text, hovertext: 'Here' })).toBe('(48.86°, 2.35°)<br>Here');
    const region = { location: 'district', z: 0 };
    expect(at('all', region)).toBe('district: 0');
    expect(at('z', region)).toBe('0');
    expect(at('location+text', region, { text: 'Center' })).toBe('district<br>Center');
    expect(at('name', region)).toBe('');
  });
});
