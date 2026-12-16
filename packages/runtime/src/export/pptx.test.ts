// @vitest-environment jsdom
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it, vi } from 'vitest';
import type { ExportSource } from './types.ts';
import { renderDeck } from './pptx.ts';

function figureSource() {
  const destroy = vi.fn();
  const create = vi.fn<ExportSource['create']>(() => ({
    ready: Promise.resolve(),
    three: {
      root: { canvas: document.createElement('canvas'), renderNow: () => {}, renderer: {} },
    },
    describe: async () => ({
      label: 'Revenue',
      summary: 'Bar chart.',
      overview: 'It peaks at 6.',
      traces: [],
    }),
    destroy,
  }));
  const source: ExportSource = {
    width: 640,
    height: 400,
    document,
    create,
    figure: { data: [{ y: [3, 6] }], layout: { title: { text: 'Revenue' }, margin: { l: 200 } } },
  };
  return { source, create, destroy };
}

describe('rendering chart slides', () => {
  it('describes the original figure, keeps the title editable and adds room for chart labels', async () => {
    const { source, create, destroy } = figureSource();
    const draw = vi.fn<Parameters<typeof renderDeck>[2]>(async (_, options) =>
      btoa(options.format === 'svg' ? '<svg xmlns="http://www.w3.org/2000/svg"/>' : 'picture'),
    );
    const deck = await renderDeck(
      [source],
      {
        format: 'pptx',
        preset: 'slide-4:3',
        projection: 'large',
        scale: 2,
        imageDataOnly: true,
      },
      draw,
    );
    expect(create.mock.lastCall?.[1].layout?.title).toEqual({ text: 'Revenue' });
    expect(destroy).toHaveBeenCalledOnce();
    expect(draw).toHaveBeenCalledTimes(2);
    const [png, p] = draw.mock.calls[0]!;
    const [, s] = draw.mock.calls[1]!;
    expect(png.figure.layout).toMatchObject({
      title: { text: '' },
      margin: { l: 200, r: 152, b: 152, gutter: 24 },
    });
    expect(p).toMatchObject({ width: 1440, height: 1080, format: 'png', scale: 2 });
    expect(s).toMatchObject({ width: 1440, height: 1080, format: 'svg', scale: 1 });
    expect(source.figure.layout).toEqual({ title: { text: 'Revenue' }, margin: { l: 200 } });
    const files = unzipSync(Uint8Array.from(atob(deck), (char) => char.charCodeAt(0)));
    expect(strFromU8(files['ppt/slides/slide1.xml']!)).toContain(
      'descr="Bar chart. It peaks at 6."',
    );
    expect(strFromU8(files['ppt/notesSlides/notesSlide1.xml']!)).toContain(
      'Bar chart. It peaks at 6.',
    );
    expect(strFromU8(files['ppt/media/chart1.svg']!)).toContain(
      'data-holochart-preset="slide-4:3" data-holochart-projection="large"',
    );
  });

  it('rejects invalid link, slide-count and size options before drawing', async () => {
    const { source, create } = figureSource();
    const draw = vi.fn(async () => '');
    await expect(
      renderDeck([source], { shareUrls: ['javascript:alert(1)'] }, draw),
    ).rejects.toThrow('HTTP(S)');
    await expect(renderDeck([source], { shareUrls: [] }, draw)).rejects.toThrow(
      'number of figures',
    );
    await expect(renderDeck([source], { width: 0.5 }, draw)).rejects.toThrow('dimensions');
    expect(draw).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  it('links only published short URLs and keeps private URLs in notes', async () => {
    const { source } = figureSource();
    const slug = '9'.repeat(43);
    const published = `https://charts.example/custom/c/${slug}`;
    const links = [
      published,
      'https://charts.example/custom/v/#hc1.private',
      `${published}#hc1.private`,
      `${published}?preview=1`,
      `https://embed.example/custom/e/${slug}`,
    ];
    const deck = await renderDeck(
      links.map(() => source),
      { shareUrls: links, imageDataOnly: true },
      async () => btoa('picture'),
    );
    const files = unzipSync(Uint8Array.from(atob(deck), (char) => char.charCodeAt(0)));
    for (const [index, href] of links.entries()) {
      const n = index + 1;
      const rels = strFromU8(files[`ppt/slides/_rels/slide${n}.xml.rels`]!);
      expect(strFromU8(files[`ppt/notesSlides/notesSlide${n}.xml`]!)).toContain(href);
      if (index === 0) expect(rels).toContain(`Target="${href}" TargetMode="External"`);
      else expect(rels).not.toContain('TargetMode="External"');
    }
  });
});
