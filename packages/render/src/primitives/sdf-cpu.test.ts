import { describe, expect, it, vi } from 'vitest';
import { cpuSdfAtlas } from './sdf-cpu.ts';

describe('CPU glyph atlas (C8)', () => {
  it('packs independent channels in bottom-up atlas order without creating a context', () => {
    const canvas = { width: 2, height: 2, getContext: vi.fn() };
    const generate = vi.fn(() => Uint8Array.of(10, 20, 30, 40));
    const atlas = cpuSdfAtlas({ javascript: { generate } });
    atlas.webgl.isSupported(canvas);
    for (const channel of [0, 1, 2, 3])
      atlas.webgl.generateIntoCanvas(2, 2, 'path', [0, 0, 2, 2], 1, 1, canvas, 0, 0, channel);
    expect(canvas.getContext).not.toHaveBeenCalled();
    const image = (canvas as typeof canvas & { __holochartSdfImage: { data: Uint8Array } })
      .__holochartSdfImage;
    expect([...image.data]).toEqual([
      10, 10, 10, 10, 20, 20, 20, 20, 30, 30, 30, 30, 40, 40, 40, 40,
    ]);
  });

  it('preserves other glyph channels when alpha data is zero', () => {
    const canvas = { width: 1, height: 1 };
    const atlas = cpuSdfAtlas({ javascript: { generate: () => new Uint8Array() } });
    atlas.webglUtils.renderImageData(canvas, Uint8Array.of(90, 80, 70, 60), 0, 0, 1, 1);
    atlas.webglUtils.renderImageData(canvas, Uint8Array.of(0, 0, 0, 0), 0, 0, 1, 1, 1);
    expect([
      ...(canvas as typeof canvas & { __holochartSdfImage: { data: Uint8Array } })
        .__holochartSdfImage.data,
    ]).toEqual([90, 80, 70, 0]);
  });

  it('retains the image identity, row placement and glyphs when growing the atlas', () => {
    const canvas = { width: 1, height: 2 };
    const atlas = cpuSdfAtlas({ javascript: { generate: () => new Uint8Array() } });
    atlas.webglUtils.renderImageData(canvas, Uint8Array.of(1, 2, 3, 4, 5, 6, 7, 8), 0, 0, 1, 2);
    const image = (
      canvas as typeof canvas & {
        __holochartSdfImage: { data: Uint8Array; width: number; height: number };
      }
    ).__holochartSdfImage;
    atlas.webglUtils.resizeWebGLCanvasWithoutClearing(canvas, 2, 3);
    expect((canvas as typeof canvas & { __holochartSdfImage: object }).__holochartSdfImage).toBe(
      image,
    );
    expect([...image.data]).toEqual([
      1, 2, 3, 4, 0, 0, 0, 0, 5, 6, 7, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0,
    ]);
    expect([image.width, image.height]).toEqual([2, 3]);
  });
});
