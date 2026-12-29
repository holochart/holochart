import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { captureFigures, indexEntries, MAX_FIGURE_BYTES } from './example-index.ts';
import { MANIFEST_FILE, type GalleryManifest } from './manifest.ts';

interface Figure {
  readonly data: readonly { readonly type?: string }[];
}

const { examples } = JSON.parse(readFileSync(MANIFEST_FILE, 'utf8')) as GalleryManifest;

it('indexes examples with valid figures, collected without a browser', async () => {
  const ids = [
    'bar/basic',
    'sankey/basic', // another trace type
    'pie/text-orientation', // draws after loading something
    'bar/uniformtext', // several charts
  ];
  const figures = captureFigures(ids);
  expect(Object.keys(figures).sort()).toEqual([...ids].sort());

  const entries = await indexEntries(
    examples.filter((e) => ids.includes(e.id)),
    figures,
  );
  const byId = new Map(entries.map((e) => [e.id, e]));
  const bar = byId.get('bar/basic')!;
  expect(bar).toMatchObject({
    title: 'Bar: basic',
    url: 'https://mk7s.dev/holochart/gallery/example/bar/basic',
    thumbnail: 'https://mk7s.dev/holochart/gallery/thumbs/bar/basic.webp',
  });
  for (const id of ids.slice(0, 3)) {
    const figure = byId.get(id)!.figure as Figure;
    expect(figure.data.map((trace) => trace.type)).toEqual(
      expect.arrayContaining([...byId.get(id)!.traceTypes]),
    );
  }
  expect(byId.get('bar/uniformtext')!.figure).toBeUndefined();
}, 60_000);

it('leaves out a figure that is too large, or that needs code from its page', async () => {
  const entry = examples.slice(0, 1);
  const kept = async (figure: object) =>
    (await indexEntries(entry, { [entry[0]!.id]: [figure] }))[0]!.figure !== undefined;
  expect(await kept({ data: [{ type: 'bar', y: [1, 2] }] })).toBe(true);
  expect(await kept({ data: [{ type: 'bar', text: 'x'.repeat(MAX_FIGURE_BYTES) }] })).toBe(false);
  expect(await kept({ data: [{ type: 'scatter', marker: { symbol: 'my-pin' } }] })).toBe(false);
});
