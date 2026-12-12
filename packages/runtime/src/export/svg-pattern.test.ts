import { patternsReady, withPatterns, type PatternFill } from '@mk7s/holochart-render';
import { describe, expect, it } from 'vitest';
import { svgPatterns } from './svg-pattern.ts';

describe('SVG pattern tiles', () => {
  it('reuses a tile for identical styles and keeps crossed hatches in one outline', async () => {
    withPatterns(() => undefined);
    await patternsReady();
    const pattern: PatternFill = {
      pattern: { shape: 'x', size: 10, solidity: 0.75, fillmode: 'overlay', fgopacity: 0.4 },
      color: [1, 0, 0, 1],
      index: [-1, 0, 0],
      parse: () => null,
    };
    const definitions: string[] = [];
    const tiles = svgPatterns(pattern, 3, definitions, () => definitions.length);

    expect(tiles?.fill(0, 30, 15, 1)).toBeUndefined();
    expect(tiles?.fill(1, 30, 15, 0.5)).toBe('fill="url(#hc-pattern-0)" fill-opacity="0.5"');
    expect(tiles?.fill(2, 30, 15, 1)).toBe('fill="url(#hc-pattern-0)"');
    expect(definitions).toHaveLength(1);
    const tile = definitions[0]!;
    const side = 10 * Math.SQRT2;
    expect(tile).toContain(
      `patternUnits="userSpaceOnUse" x="30" y="15" width="${side}" height="${side}"`,
    );
    expect(tile.match(/<path /g)).toHaveLength(1);
    expect(tile).toContain('fill-opacity="0.4"');
  });

  it('uses the resolved background for zero solidity and creates no transparent tiles', async () => {
    withPatterns(() => undefined);
    await patternsReady();
    const fill: PatternFill = {
      pattern: { shape: '.', solidity: [0, 0.5], fillmode: 'overlay' },
      color: [0, 0, 1, 0.75, 0, 0, 1, 1],
      parse: () => null,
    };
    const definitions: string[] = [];
    const tiles = svgPatterns(fill, 2, definitions, () => definitions.length);

    expect(tiles?.fill(0, 0, 0, 0.8)).toBe('fill="rgb(0,0,255)" fill-opacity="0.6"');
    expect(tiles?.fill(1, 0, 0, 0)).toBe('fill="none"');
    expect(definitions).toHaveLength(0);
  });
});
