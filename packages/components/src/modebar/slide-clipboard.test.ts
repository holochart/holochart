import { describe, expect, it, vi } from 'vitest';
import { copySlideImages, copySlideWithFeedback } from './slide-clipboard.ts';

const PNG = 'image/png';
const SVG = 'image/svg+xml';
const draw = vi.fn(
  async ({ format }: { format: 'svg' | 'png' }) =>
    `data:${format === 'svg' ? SVG : PNG};base64,YQ==`,
);

function clipboard(svg: boolean, denied = false) {
  class Item {
    readonly representations: Record<string, Promise<Blob>>;

    constructor(representations: Record<string, Promise<Blob>>) {
      this.representations = representations;
    }

    static supports(type: string) {
      return svg && type === SVG;
    }
  }
  const write = vi.fn(async (items: Item[]) => {
    if (denied) throw new Error('Denied');
    await Promise.all(Object.values(items[0]!.representations));
  });
  const doc = { defaultView: { ClipboardItem: Item, atob, navigator: { clipboard: { write } } } };
  return { doc: doc as unknown as Document, write };
}

describe('copy for slides', () => {
  it('starts one write inside the gesture, before rendering, and supplies SVG then 2× PNG', async () => {
    const { doc, write } = clipboard(true);
    draw.mockClear();
    const pending = copySlideImages(doc, draw);
    expect(write).toHaveBeenCalledOnce();
    expect(draw).not.toHaveBeenCalled();
    expect(await pending).toBe('png+svg');
    expect(draw.mock.calls).toEqual([
      [{ format: 'png', width: 1920, height: 1080, scale: 2 }],
      [{ format: 'svg', width: 1920, height: 1080, scale: 1 }],
    ]);
    const [items] = write.mock.calls[0]!;
    expect(items).toHaveLength(1);
    expect(Object.keys(items[0]!.representations)).toEqual([SVG, PNG]);
    expect((await items[0]!.representations[SVG])?.type).toBe(SVG);
    expect((await items[0]!.representations[PNG])?.type).toBe(PNG);
  });

  it('does not render SVG when unsupported or when the user selects PNG only', async () => {
    for (const [supportsSvg, pngOnly] of [
      [false, false],
      [true, true],
    ] as const) {
      const { doc, write } = clipboard(supportsSvg);
      draw.mockClear();
      expect(await copySlideImages(doc, draw, pngOnly)).toBe('png');
      expect(draw).toHaveBeenCalledExactlyOnceWith({
        format: 'png',
        width: 1920,
        height: 1080,
        scale: 2,
      });
      expect(Object.keys(write.mock.calls[0]![0][0]!.representations)).toEqual([PNG]);
    }
  });

  it('offers a deliberate retry after a denied dual-format write and handles late render errors', async () => {
    const { doc } = clipboard(true, true);
    const rejectedDraw = vi.fn(async () => {
      throw new Error('Rendering failed');
    });
    expect(await copySlideWithFeedback(doc, rejectedDraw, false)).toMatchObject({ retry: true });
    expect(await copySlideWithFeedback(doc, rejectedDraw, true)).toMatchObject({ retry: false });
  });

  it('gives a download hint without rendering if the Clipboard API is unavailable', async () => {
    draw.mockClear();
    const doc = {} as Document;
    expect(await copySlideWithFeedback(doc, draw, false)).toMatchObject({
      message: /Download PNG or SVG/,
      retry: false,
    });
    expect(draw).not.toHaveBeenCalled();
  });
});
