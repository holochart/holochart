import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writePresentation } from '../../runtime/src/export/presentation-file.ts';
import { refreshPictures } from '../src/deck-refresh.ts';

const base = 'https://charts.example/holochart/';
const old = `${base}c/${'a'.repeat(43)}`;
const revised = `${base}c/${'b'.repeat(43)}`;
const trusted = { shareBases: [base] };
const picture = {
  width: 640,
  height: 480,
  title: 'Original title',
  alt: 'Old summary',
  notes: ['A note from the editor', 'Old summary', `Shared chart: ${old}`],
  png: new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  svg: strToU8('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"/>'),
};
const record = { payload: { v: 1, holochart: '0.1.0', figure: { data: [{ y: [4, 5] }] } } };
const updated = writePresentation([
  {
    ...picture,
    alt: 'New summary',
    png: Uint8Array.of(4, 5),
    svg: strToU8('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><g/></svg>'),
  },
]);

afterEach(() => vi.unstubAllGlobals());

describe('refreshing linked PowerPoint pictures', () => {
  it('uses the explicit new revision and preserves the other slide and authored notes', async () => {
    const fetch = vi.fn(async () => Response.json(record));
    vi.stubGlobal('fetch', fetch);
    const render = vi.fn(async () => Buffer.from(updated));
    const input = writePresentation([{ ...picture, pictureLink: old }, picture], true);
    const { deck, updated: count } = await refreshPictures(
      input,
      { render },
      {
        ...trusted,
        revisions: { [old]: revised },
      },
    );
    expect(count).toBe(1);
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      new URL(`api/shares/${'b'.repeat(43)}`, base),
      expect.objectContaining({ redirect: 'error' }),
    );
    expect(render).toHaveBeenCalledExactlyOnceWith(
      record.payload.figure,
      expect.objectContaining({
        width: 640,
        height: 480,
        preset: 'slide-4:3',
        format: 'pptx',
      }),
    );
    const before = unzipSync(input);
    const result = unzipSync(deck);
    const slide = strFromU8(result['ppt/slides/slide1.xml']!);
    const notes = strFromU8(result['ppt/notesSlides/notesSlide1.xml']!);
    expect(slide).toContain('Original title');
    expect(slide).toContain('descr="New summary"');
    expect(notes).toContain('A note from the editor');
    expect(notes).toContain('New summary');
    expect(notes).toContain(revised);
    expect(notes).not.toContain(old);
    expect(strFromU8(result['ppt/slides/_rels/slide1.xml.rels']!)).toContain(revised);
    expect(result['ppt/media/chart-refresh-1.png']).toEqual(Uint8Array.of(4, 5));
    expect(result['ppt/media/chart1.png']).toBeUndefined();
    for (const part of ['ppt/presentation.xml', 'ppt/slides/slide2.xml', 'ppt/media/chart2.svg'])
      expect(result[part]).toEqual(before[part]);
  });

  it('refreshes a trusted immutable revision without needing a mapping', async () => {
    const fetch = vi.fn(async () => Response.json(record));
    vi.stubGlobal('fetch', fetch);
    await refreshPictures(
      writePresentation([{ ...picture, pictureLink: old }]),
      {
        render: async () => Buffer.from(updated),
      },
      trusted,
    );
    expect(fetch).toHaveBeenCalledExactlyOnceWith(
      new URL(`api/shares/${'a'.repeat(43)}`, base),
      expect.anything(),
    );
  });

  it('refreshes the full generated note paragraph without touching a matching author run', async () => {
    vi.stubGlobal('fetch', async () => Response.json(record));
    const input = unzipSync(writePresentation([{ ...picture, pictureLink: old }]));
    const notes = 'ppt/notesSlides/notesSlide1.xml';
    const boldRun = (text: string) => `<a:r><a:rPr b="1"/><a:t>${text}</a:t></a:r>`;
    const author = `<a:p>${boldRun('Old summary')}<a:r><a:t> My own words.</a:t></a:r></a:p>`;
    input[notes] = strToU8(
      strFromU8(input[notes]!)
        .replace('<a:t>Old summary</a:t></a:r>', `<a:t>Old </a:t></a:r>${boldRun('summary')}`)
        .replace(
          `<a:t>Shared chart: ${old}</a:t></a:r>`,
          `<a:t>Shared </a:t></a:r>${boldRun(`chart: ${old}`)}`,
        )
        .replace('</p:txBody>', `${author}</p:txBody>`),
    );
    const { deck } = await refreshPictures(
      zipSync(input),
      { render: async () => Buffer.from(updated) },
      { ...trusted, revisions: { [old]: revised } },
    );
    const output = strFromU8(unzipSync(deck)[notes]!);
    expect(output).toContain(`<a:t>New </a:t></a:r>${boldRun('summary')}`);
    expect(output).toContain(`<a:t>Shared </a:t></a:r>${boldRun(`chart: ${revised}`)}`);
    expect(output).toContain(author);
    expect(output).not.toContain(old);
  });

  it('keeps the original picture preset and projection after the slide aspect changes', async () => {
    vi.stubGlobal('fetch', async () => Response.json(record));
    const render = vi.fn(async () => Buffer.from(updated));
    const svg = strToU8(
      '<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480" ' +
        'data-holochart-preset="slide-4:3" data-holochart-projection="large"/>',
    );
    // The widescreen deck no longer matches the original 4:3 picture's export preset.
    const input = writePresentation([{ ...picture, svg, pictureLink: old }]);
    await refreshPictures(input, { render }, trusted);
    expect(render).toHaveBeenLastCalledWith(
      record.payload.figure,
      expect.objectContaining({ preset: 'slide-4:3', projection: 'large' }),
    );

    await refreshPictures(input, { render }, { ...trusted, projection: 'standard' });
    expect(render).toHaveBeenLastCalledWith(
      record.payload.figure,
      expect.objectContaining({ preset: 'slide-4:3', projection: 'standard' }),
    );
  });

  it('does not contact a host named only in the deck or imported through a revision map', async () => {
    const fetch = vi.fn();
    const render = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const input = writePresentation([{ ...picture, pictureLink: old }]);
    await expect(refreshPictures(input, { render }, {})).rejects.toThrow('publication bases');
    await expect(
      refreshPictures(
        input,
        { render },
        {
          ...trusted,
          revisions: { [old]: `https://otherwise.invalid/c/${'a'.repeat(43)}` },
        },
      ),
    ).rejects.toThrow('publication bases');
    expect(fetch).not.toHaveBeenCalled();
    expect(render).not.toHaveBeenCalled();
  });

  it('restores the vector when an editor kept the linked PNG and its image extensions', async () => {
    vi.stubGlobal('fetch', async () => Response.json(record));
    const render = vi.fn(async () => Buffer.from(updated));
    const files = unzipSync(writePresentation([{ ...picture, pictureLink: old }], true));
    const slide = 'ppt/slides/slide1.xml';
    const rels = 'ppt/slides/_rels/slide1.xml.rels';
    const types = '[Content_Types].xml';
    files[slide] = strToU8(
      strFromU8(files[slide]!).replace(
        /<a:ext uri="\{96DAC[^>]*>.*?<\/a:ext>/,
        '<a:ext uri="keep"/>',
      ),
    );
    files[rels] = strToU8(strFromU8(files[rels]!).replace(/<Relationship Id="rId3"[^>]*\/>/, ''));
    files[types] = strToU8(
      strFromU8(files[types]!).replace(/<Default Extension="svg"[^>]*\/>/, ''),
    );
    delete files['ppt/media/chart1.svg'];
    // The mock renderer only consumes the 641 × 481 PNG header, like the refresh reader.
    files['ppt/media/chart1.png'] = Buffer.from(
      '89504e470d0a1a0a0000000d4948445200000281000001e1',
      'hex',
    );
    const { deck } = await refreshPictures(zipSync(files), { render }, trusted);
    expect(render).toHaveBeenCalledExactlyOnceWith(
      record.payload.figure,
      expect.objectContaining({ width: 641, height: 481, preset: 'slide-4:3', scale: 1 }),
    );
    const output = unzipSync(deck);
    expect(strFromU8(output[slide]!)).toContain('<a:ext uri="keep"/>');
    expect(strFromU8(output[slide]!)).toContain('<asvg:svgBlip');
    expect(strFromU8(output[rels]!)).toContain('../media/chart-refresh-1.svg');
    expect(strFromU8(output[types]!)).toContain('Extension="svg" ContentType="image/svg+xml"');
    expect(output['ppt/media/chart1.png']).toBeUndefined();
    expect(output['ppt/media/chart-refresh-1.png']).toEqual(Uint8Array.of(4, 5));
    expect(output['ppt/media/chart-refresh-1.svg']).toBeDefined();
  });

  it('rejects a broken vector relationship without trying to fetch a publication', async () => {
    const fetch = vi.fn();
    const render = vi.fn();
    vi.stubGlobal('fetch', fetch);
    const files = unzipSync(writePresentation([{ ...picture, pictureLink: old }]));
    const rels = 'ppt/slides/_rels/slide1.xml.rels';
    files[rels] = strToU8(strFromU8(files[rels]!).replace(/<Relationship Id="rId3"[^>]*\/>/, ''));
    await expect(refreshPictures(zipSync(files), { render }, trusted)).rejects.toThrow(
      'invalid embedded image relationship',
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it('leaves a still-shared image part available to the other slide', async () => {
    vi.stubGlobal('fetch', async () => Response.json(record));
    const inputs = unzipSync(writePresentation([{ ...picture, pictureLink: old }, picture]));
    const shared = 'ppt/slides/_rels/slide2.xml.rels';
    inputs[shared] = strToU8(strFromU8(inputs[shared]!).replace('chart2.png', 'chart1.png'));
    const { deck } = await refreshPictures(
      zipSync(inputs),
      { render: async () => Buffer.from(updated) },
      trusted,
    );
    const result = unzipSync(deck);
    expect(result['ppt/media/chart1.png']).toEqual(picture.png);
    expect(result[shared]).toEqual(inputs[shared]);
  });
});
