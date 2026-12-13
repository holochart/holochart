import { execFile } from 'node:child_process';
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { promisify } from 'node:util';
import { brotliDecompressSync, gunzipSync } from 'node:zlib';
import { expect, test } from '@playwright/test';
import { zipEntry } from '../helpers/zip.ts';
import { withoutNpmConfig } from './fixtures.ts';
import { fixtureDir, runIn } from './run.ts';

/**
 * Node consumers of the installed tarballs (`fixtures/node-esm`): every package imports in plain
 * Node ESM, without a DOM or a bundler, and the full bundle's key exports and figure pipeline work
 * (`check.mjs`); CommonJS gets the same module through require(esm) (`require.cjs`, backlog
 * decision 3).
 */
test('Node ESM: every package imports, key exports and the figure pipeline work', () => {
  expect(runIn('node-esm', 'node', ['check.mjs'])).toContain('node-esm: ok');
});

test('Node CommonJS: require() loads the ESM-only packages (require(esm))', () => {
  expect(runIn('node-esm', 'node', ['require.cjs'])).toContain('node-cjs: ok');
});

test('the packed Holochart scripts include matching Brotli and gzip files', async () => {
  const dist = join(fixtureDir('node-esm'), 'node_modules/@mk7s/holochart/dist');
  const files = await readdir(dist, { recursive: true, withFileTypes: true });
  const scripts = files.filter((file) => file.isFile() && /\.[cm]?js$/.test(file.name));
  expect(scripts.map(({ name }) => name)).toContain('holochart.iife.min.js');
  for (const script of scripts) {
    const file = join(script.parentPath, script.name);
    const [raw, br, gz] = await Promise.all([
      readFile(file),
      readFile(`${file}.br`),
      readFile(`${file}.gz`),
    ]);
    expect(brotliDecompressSync(br).equals(raw), `${script.name}.br`).toBe(true);
    expect(gunzipSync(gz).equals(raw), `${script.name}.gz`).toBe(true);
  }
});

test('the installed holochart CLI describes tile maps, tables and Sankey without Chromium', async () => {
  const input = test.info().outputPath('figure.json');
  await writeFile(
    input,
    JSON.stringify({
      data: [
        { type: 'densitymap', name: 'Cargo', lon: [0], lat: [4], z: [7] },
        {
          type: 'table',
          name: 'Audit',
          header: { values: [['Status']] },
          cells: { values: [['Ready']] },
        },
        {
          type: 'sankey',
          name: 'Handoffs',
          node: { label: ['Receiving', 'Shipping'] },
          link: { source: [0], target: [1], value: [2], label: ['Moved'] },
        },
      ],
    }),
  );
  const cwd = fixtureDir('node-esm');
  const { stdout } = await promisify(execFile)(
    join(cwd, 'node_modules/.bin/holochart'),
    ['describe', input, '--format', 'json'],
    {
      cwd,
      env: {
        ...withoutNpmConfig(process.env),
        DISPLAY: undefined,
        WAYLAND_DISPLAY: undefined,
        PLAYWRIGHT_BROWSERS_PATH: test.info().outputPath('missing-browsers'),
      },
    },
  );
  expect(JSON.parse(stdout)).toMatchObject({
    tables: [
      { title: 'Cargo', columns: ['Longitude', 'Latitude', 'Weight'], rows: [['0°', '4°', '7']] },
      { title: 'Audit', columns: ['Status'], rows: [['Ready']] },
      {
        title: 'Handoffs',
        columns: ['Source', 'Target', 'Value', 'Label'],
        rows: [['Receiving', 'Shipping', '2', 'Moved']],
      },
    ],
  });
});

test('the installed holochart CLI renders and refreshes a 4:3 PowerPoint deck', async () => {
  const out = test.info().outputPath('packed-export.pptx');
  runIn('node-esm', 'holochart', [
    'export',
    'pptx-figures.json',
    '--preset',
    'slide-4:3',
    '--projection',
    'large',
    '--width',
    '640',
    '--height',
    '480',
    '-o',
    out,
  ]);
  const deck = await readFile(out);
  expect(zipEntry(deck, 'ppt/presentation.xml').toString()).toContain('cx="9144000" cy="6858000"');
  expect(zipEntry(deck, 'ppt/slides/slide1.xml').toString()).toContain('Packed revenue');
  expect(zipEntry(deck, 'ppt/slides/slide2.xml').toString()).toContain('Packed retention');
  expect(zipEntry(deck, 'ppt/slides/slide3.xml').toString()).toContain('Packed demand');
  expect(zipEntry(deck, 'ppt/media/chart1.svg').toString()).toContain('font-size="32"');
  expect(zipEntry(deck, 'ppt/media/chart1.png').subarray(0, 8).toString('hex')).toBe(
    '89504e470d0a1a0a',
  );
  const published = `https://example.test/holochart/c/${'a'.repeat(43)}`;
  const publishedDemand = `https://example.test/holochart/c/${'c'.repeat(43)}`;
  expect(zipEntry(deck, 'ppt/notesSlides/notesSlide1.xml').toString()).toContain(published);
  expect(zipEntry(deck, 'ppt/slides/_rels/slide1.xml.rels').toString()).toContain(
    `Target="${published}" TargetMode="External"`,
  );

  const records = new Map([
    ['b'.repeat(43), { type: 'bar', x: ['North', 'South'], y: [9, 12] }],
    ['d'.repeat(43), { type: 'bar', x: ['East', 'West'], y: [14, 17] }],
  ]);
  const requests: string[] = [];
  const origin = createServer((request, response) => {
    const url = request.url ?? '';
    requests.push(url);
    const id = /^\/holochart\/api\/shares\/([a-z]{43})$/.exec(url)?.[1];
    const trace = id && records.get(id);
    if (!trace) {
      response.writeHead(404).end();
      return;
    }
    response.setHeader('Content-Type', 'application/json');
    response.end(
      JSON.stringify({
        payload: {
          v: 1,
          holochart: '0.1.0',
          figure: { data: [trace] },
        },
      }),
    );
  });
  await new Promise<void>((resolve) => origin.listen(0, '127.0.0.1', resolve));
  try {
    const base = `http://127.0.0.1:${(origin.address() as AddressInfo).port}/holochart/`;
    const revision = `${base}c/${'b'.repeat(43)}`;
    const demandRevision = `${base}c/${'d'.repeat(43)}`;
    const map = test.info().outputPath('revision-map.json');
    const refreshed = test.info().outputPath('packed-refreshed.pptx');
    await writeFile(
      map,
      JSON.stringify({ [published]: revision, [publishedDemand]: demandRevision }),
    );
    const cwd = fixtureDir('node-esm');
    await promisify(execFile)(
      join(cwd, 'node_modules/.bin/holochart'),
      [
        'refresh',
        out,
        '--share-base',
        'https://example.test/holochart/',
        '--share-base',
        base,
        '--revisions',
        map,
        '-o',
        refreshed,
      ],
      { cwd, env: withoutNpmConfig(process.env), timeout: 60_000 },
    );
    const result = await readFile(refreshed);
    expect(requests.sort()).toEqual([...records.keys()].map((id) => `/holochart/api/shares/${id}`));
    for (const { slide, media, oldLink, link, label } of [
      { slide: 1, media: 1, oldLink: published, link: revision, label: 'South (12)' },
      { slide: 3, media: 2, oldLink: publishedDemand, link: demandRevision, label: 'West (17)' },
    ]) {
      expect(zipEntry(result, `ppt/slides/slide${slide}.xml`).toString()).toContain(label);
      const rels = zipEntry(result, `ppt/slides/_rels/slide${slide}.xml.rels`).toString();
      expect(rels).toContain(`Target="${link}" TargetMode="External"`);
      expect(rels).toContain(`../media/chart-refresh-${media}.svg`);
      expect(rels).toContain(`../media/chart-refresh-${media}.png`);
      expect(rels).not.toContain(oldLink);
      const notes = zipEntry(result, `ppt/notesSlides/notesSlide${slide}.xml`).toString();
      expect(notes).toContain(link);
      expect(notes).not.toContain(oldLink);
      expect(zipEntry(result, `ppt/media/chart-refresh-${media}.svg`).toString()).toContain(
        'font-size="32"',
      );
      expect(zipEntry(result, `ppt/media/chart-refresh-${media}.png`)).not.toEqual(
        zipEntry(deck, `ppt/media/chart${slide}.png`),
      );
    }
    for (const part of [
      'ppt/slides/slide2.xml',
      'ppt/slides/_rels/slide2.xml.rels',
      'ppt/notesSlides/notesSlide2.xml',
      'ppt/media/chart2.svg',
      'ppt/media/chart2.png',
    ]) {
      expect(zipEntry(result, part)).toEqual(zipEntry(deck, part));
    }
  } finally {
    await new Promise<void>((resolve, reject) =>
      origin.close((error) => (error ? reject(error) : resolve())),
    );
  }
});
