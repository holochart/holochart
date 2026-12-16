import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import pngjs from 'pngjs';
import { describeInBrowser } from '../../packages/export/src/browser.ts';
import { prepareBrowserFigure } from '../../packages/export/src/figure.ts';
import { createRenderer, describeFigure, render } from '../../packages/export/src/index.ts';
import { zipEntry } from '../helpers/zip.ts';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../../packages/export/dist/cli.js', import.meta.url));
const figure = { data: [{ x: [1, 2, 3], y: [2, 1, 3] }], layout: { title: { text: 'From Node' } } };
const dims = { width: 360, height: 240 };

test('the CLI writes an accessible SVG poster or two WebP resolutions', async ({
  browserName,
  page,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  test.setTimeout(120_000);
  const directory = await mkdtemp(join(tmpdir(), 'holochart-poster-'));
  try {
    const input = join(directory, 'figure.json');
    const svgDir = join(directory, 'vector');
    const webpDir = join(directory, 'raster');
    const poster = (out: string) =>
      exec(process.execPath, [
        cli,
        'render',
        input,
        '--poster',
        '-o',
        out,
        '--width',
        '360',
        '--height',
        '240',
      ]);
    const layout = { title: { text: 'Revenue & expenses' } };
    await writeFile(
      input,
      JSON.stringify({
        data: [{ type: 'bar', y: [1, 2, 3], name: 'Poster series' }],
        layout: { ...layout, showlegend: true },
      }),
    );
    await poster(svgDir);
    const svg = await readFile(join(svgDir, 'poster.svg'), 'utf8');
    expect(svg).toMatch(/^<svg/);
    expect(svg).toContain('Poster series');
    expect(svg).toContain('text-rendering="geometricPrecision"');
    expect(svg).not.toContain('data-holochart-raster=');
    const html = await readFile(join(svgDir, 'index.html'), 'utf8');
    expect(html).toContain('<img slot="poster" src="poster.svg" width="360" height="240"');
    expect(html).toMatch(/alt="Revenue &amp; expenses[^"]*"/);

    const rasterFigure = {
      data: [
        {
          type: 'heatmap',
          colorbar: { title: { text: 'Poster scale' } },
          z: [
            [1, 7, 3],
            [4, 2, 6],
          ],
        },
      ],
      layout,
    };
    await writeFile(input, JSON.stringify(rasterFigure));
    await poster(webpDir);
    expect(await readFile(join(webpDir, 'index.html'), 'utf8')).toContain(
      'srcset="poster.webp 1x, poster@2x.webp 2x" width="360" height="240"',
    );
    const webp = await Promise.all(
      ['poster.webp', 'poster@2x.webp'].map((file) => readFile(join(webpDir, file), 'base64')),
    );
    const renderer = createRenderer({ untrusted: true });
    const png: string[] = [];
    try {
      const vector = await renderer.render(rasterFigure, { ...dims, format: 'svg' });
      expect(vector.toString()).toContain('Poster scale');
      for (const scale of [1, 2]) {
        const reference = await renderer.render(rasterFigure, { ...dims, format: 'png', scale });
        png.push(reference.toString('base64'));
      }
    } finally {
      await renderer.close();
    }
    const { sizes, matchingPixels } = await page.evaluate(
      async ({ webp, png }) => {
        const read = async (src: string) => {
          const image = new Image();
          image.src = src;
          await image.decode();
          return image;
        };
        const pixels = (image: HTMLImageElement) => {
          const canvas = document.createElement('canvas');
          canvas.width = image.naturalWidth;
          canvas.height = image.naturalHeight;
          const context = canvas.getContext('2d')!;
          context.drawImage(image, 0, 0);
          return context.getImageData(0, 0, canvas.width, canvas.height).data;
        };
        const images = await Promise.all(
          webp.map((data) => read(`data:image/webp;base64,${data}`)),
        );
        const references = await Promise.all(
          png.map((data) => read(`data:image/png;base64,${data}`)),
        );
        const matchingPixels = images.map((image, index) => {
          const actual = pixels(image);
          const expected = pixels(references[index]!);
          return (
            actual.length === expected.length && actual.every((value, i) => value === expected[i])
          );
        });
        return {
          sizes: images.map((image) => [image.naturalWidth, image.naturalHeight]),
          matchingPixels,
        };
      },
      { webp, png },
    );
    expect(sizes).toEqual([
      [360, 240],
      [720, 480],
    ]);
    expect(matchingPixels).toEqual([true, true]);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('Node and the CLI export a PowerPoint deck with vector and raster pictures, alt text and notes', async ({
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const titles = ['North & West', 'Second chart'];
  const charts = titles.map((text, i) => ({
    data: [{ type: 'bar', y: [2 + i, 4 + i, 6 + i] }],
    layout: { title: { text } },
  }));
  const link = 'https://mk7s.dev/holochart/v/#sample';
  const file = await render(charts, { ...dims, format: 'pptx', shareUrls: [link, null] });
  const xml = zipEntry(file, 'ppt/slides/slide1.xml').toString();
  expect(xml).toContain('North &amp; West');
  expect(xml).toMatch(/descr="[^"]*(?:bar chart|highest|largest)/i);
  expect(xml).toContain('<asvg:svgBlip');
  expect(zipEntry(file, 'ppt/media/chart1.svg').toString()).toContain('<svg');
  expect(zipEntry(file, 'ppt/media/chart1.png').subarray(0, 8).toString('hex')).toBe(
    '89504e470d0a1a0a',
  );
  expect(zipEntry(file, 'ppt/notesSlides/notesSlide1.xml').toString()).toContain(link);
  expect(zipEntry(file, 'ppt/notesSlides/notesSlide2.xml').toString()).not.toContain(link);
  expect(zipEntry(file, 'ppt/slides/slide2.xml').toString()).toContain('Second chart');

  const directory = await mkdtemp(join(tmpdir(), 'holochart-pptx-'));
  try {
    const input = join(directory, 'figures.json');
    const output = join(directory, 'deck.pptx');
    await writeFile(input, JSON.stringify(charts));
    await exec(process.execPath, [
      cli,
      'export',
      input,
      '--format',
      'pptx',
      '--preset',
      'slide-4:3',
      '--width',
      '360',
      '--height',
      '240',
      '-o',
      output,
    ]);
    const deck = await readFile(output);
    expect(zipEntry(deck, 'ppt/presentation.xml').toString()).toContain(
      'cx="9144000" cy="6858000"',
    );
    expect(zipEntry(deck, 'ppt/slides/slide2.xml').toString()).toContain('Second chart');
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('the Node API reuses the browser exporters for typed figures, JSON and 3D', async ({
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const renderer = createRenderer();
  try {
    const [png, svg] = await Promise.all([
      renderer.render(
        { ...figure, data: [{ x: new Float64Array([1, 2, 3]), y: [2, 1, 3] }] },
        { ...dims, scale: 2 },
      ),
      renderer.render(JSON.stringify(figure), { ...dims, format: 'svg' }),
    ]);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([720, 480]);
    expect(png.toString()).toContain('Iptc4xmpCore:AltTextAccessibility');
    expect(png.toString()).toContain('From Node');
    expect(svg.toString('utf8', 0, 512)).toContain('<title>From Node. Line chart.</title>');
    expect(svg.toString('utf8', 0, 512)).toMatch(/<desc>[^<]+<\/desc>/);
    expect(svg.toString()).toMatch(/<tspan [^>]*>From Node<\/tspan>/);
    expect(svg.toString().includes('<circle ')).toBe(true);

    const scene = await renderer.render(
      {
        data: [{ type: 'scatter3d', mode: 'markers', x: [1, 2], y: [2, 1], z: [0, 1] }],
      },
      { ...dims, format: 'svg' },
    );
    expect(scene.toString().includes('data-holochart-raster=')).toBe(true);
  } finally {
    await renderer.close();
  }
});

test('maps render and describe headlessly; unknown trace types fail', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const renderer = createRenderer();
  try {
    const choropleth = {
      data: [{ type: 'choropleth', locations: ['USA', 'CAN', 'MEX'], z: [10, 4, 6] }],
    };
    const png = await renderer.render(choropleth, dims);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    const described = await renderer.describe(choropleth);
    expect(described.traces).toEqual([expect.stringContaining('3 regions')]);
    expect(described.insights?.traces[0]?.type).toBe('choropleth');
    // 1:50m data is served from next to the geo add-on, inside the page's own origin.
    const fine = await renderer.describe({
      data: [{ type: 'scattergeo', lon: [2.35, 13.4], lat: [48.85, 52.5] }],
      layout: { geo: { resolution: 50, scope: 'europe' } },
    });
    expect(fine.traces).toEqual([expect.stringContaining('2 points')]);
    await expect(renderer.describe({ data: [{ type: 'nonsense', x: [1] }] })).rejects.toThrow(
      /Unsupported trace type in the headless bundle: nonsense/,
    );
  } finally {
    await renderer.close();
  }
});

test('the tile-map companion renders and describes all three tile traces offline', async ({
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const points = { lon: [0], lat: [0] };
  const square = [
    [-4, -4],
    [4, -4],
    [4, 4],
    [-4, 4],
    [-4, -4],
  ];
  const cases = [
    {
      trace: { type: 'scattermap' as const, ...points, marker: { size: 18, color: '#ff0099' } },
      color: [255, 0, 153],
      kind: 'map scatter',
      columns: ['Longitude', 'Latitude'],
      rows: [['0°', '0°']],
    },
    {
      trace: {
        type: 'choroplethmap' as const,
        geojson: {
          type: 'FeatureCollection',
          features: [
            {
              type: 'Feature',
              id: 'region',
              geometry: { type: 'Polygon', coordinates: [square] },
              properties: {},
            },
          ],
        },
        locations: ['region', 'unmatched'],
        z: [1, 2],
        colorscale: [
          [0, '#15cc53'],
          [1, '#15cc53'],
        ],
        showscale: false,
      },
      color: [21, 204, 83],
      kind: 'choropleth map',
      columns: ['Location', 'Value'],
      rows: [
        ['region', '1'],
        ['unmatched', '2'],
      ],
    },
    {
      trace: {
        type: 'densitymap' as const,
        ...points,
        z: [1],
        radius: 30,
        colorscale: [
          [0, '#0044ff'],
          [1, '#0044ff'],
        ],
        showscale: false,
      },
      color: [0, 68, 255],
      kind: 'density map',
      columns: ['Longitude', 'Latitude', 'Weight'],
      rows: [['0°', '0°', '1']],
    },
  ];
  const layout = {
    margin: { l: 0, r: 0, t: 0, b: 0 },
    showlegend: false,
    map: { center: { lon: 0, lat: 0 }, zoom: 3, style: 'white-bg' },
  };
  const renderer = createRenderer({ untrusted: true });
  try {
    for (const { trace, color, kind, columns, rows } of cases) {
      const name = `Offline ${trace.type}`;
      const input = JSON.stringify({ data: [{ ...trace, name }], layout });
      const [png, description] = await Promise.all([
        renderer.render(input, dims),
        renderer.describe(input),
      ]);
      const image = pngjs.PNG.sync.read(png);
      expect([image.width, image.height]).toEqual([dims.width, dims.height]);
      const mid = 4 * ((image.height / 2) * image.width + image.width / 2);
      expect([...image.data.subarray(mid, mid + 3)], trace.type).toEqual(color);
      expect(description.traces).toEqual([expect.stringContaining(name)]);
      expect(description.summary.toLowerCase()).toContain(kind);
      expect(description.tables).toMatchObject([
        { title: name, columns, rows, total: rows.length },
      ]);
      if (trace.type === 'scattermap') {
        const svg = (await renderer.render(input, { ...dims, format: 'svg' })).toString();
        const basemap = svg.indexOf('data-holochart-raster="DOM subplot background"');
        expect(basemap).toBeGreaterThan(0);
        expect(svg.indexOf('data-holochart-raster="subplot-map"')).toBeGreaterThan(basemap);
        const withIcon = await renderer.render(
          { data: [{ ...trace, name, marker: { ...trace.marker, symbol: 'airport' } }], layout },
          dims,
        );
        const icon = pngjs.PNG.sync.read(withIcon);
        expect(icon.data.equals(image.data)).toBe(false);
        expect(icon.data.some((c, i) => i % 4 === 1 && c === 0 && icon.data[i - 1] === 255)).toBe(
          true,
        );
      }
    }
    const sites = { lon: new Array(12).fill(0), lat: new Array(12).fill(0) };
    const densityScatter = {
      type: 'scattermap',
      ...sites,
      marker: { aggregate: 'density', color: '#ff0099', colorscale: ['#148045', '#148045'] },
    };
    const unitDensity = {
      type: 'densitymap',
      ...sites,
      radius: 4,
      zmax: 8,
      showscale: false,
      colorscale: [
        [0, '#148045'],
        [1, '#148045'],
      ],
    };
    const scatterImage = pngjs.PNG.sync.read(
      await renderer.render({ data: [densityScatter], layout }, dims),
    );
    const densityImage = pngjs.PNG.sync.read(
      await renderer.render({ data: [unitDensity], layout }, dims),
    );
    expect(scatterImage.data.equals(densityImage.data)).toBe(true);
    const mid = 4 * ((scatterImage.height / 2) * scatterImage.width + scatterImage.width / 2);
    expect(scatterImage.data[mid + 1]).toBeGreaterThan(scatterImage.data[mid]!);
  } finally {
    await renderer.close();
  }
});

test('tile-map descriptions include bounded previews and the original row count', async ({
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const renderer = createRenderer({ untrusted: true });
  try {
    const description = await renderer.describe(
      JSON.stringify({
        data: [
          {
            type: 'scattermapbox',
            name: 'Ports',
            lon: Array.from({ length: 101 }, (_, i) => (i === 0 ? null : -i / 10)),
            lat: new Array(101).fill(41),
            text: Array.from({ length: 101 }, (_, i) => `<b>Pier ${i + 1}</b>`),
          },
          {
            type: 'densitymapbox',
            name: 'Cargo density',
            lon: [0, 1, 2, 3],
            lat: [0, 1, null, 3],
            z: [1, 0, 2, 6],
            radius: [20, 20, 20, 0],
            showscale: false,
          },
        ],
        layout: { map: { center: { lon: 0, lat: 20 }, zoom: 1 } },
      }),
    );
    const [ports, density] = description.tables;
    expect(ports).toMatchObject({
      title: 'Ports',
      caption: 'Ports (first 100 of 101 rows)',
      columns: ['Longitude', 'Latitude', 'Text'],
      total: 101,
    });
    expect(ports?.rows).toHaveLength(100);
    expect(ports?.rows[0]).toEqual(['', '41°', 'Pier 1']);
    expect(ports?.rows.at(-1)).toEqual(['-9.9°', '41°', 'Pier 100']);
    expect(description.traces[0]).toContain('100 positioned points');
    expect(description.traces[1]).toContain('1 contributing sample out of 4 samples');
    expect(density?.rows).toEqual([
      ['0°', '0°', '1'],
      ['1°', '1°', '0'],
      ['2°', '', '2'],
      ['3°', '3°', '6'],
    ]);
  } finally {
    await renderer.close();
  }
});

test('the classic tile-map companion supplies keyboard stops', async ({ browserName, context }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const figure = prepareBrowserFigure(
    {
      data: [
        {
          type: 'scattermap',
          name: 'Ports',
          lon: [0, 3],
          lat: [0, 0],
          text: ['West dock', 'East dock'],
          hoverinfo: 'text',
        },
      ],
      layout: { map: { zoom: 3, style: 'white-bg' } },
    },
    true,
  );
  await describeInBrowser(context, figure);
  const page = context.pages()[0]!;
  await page.getByRole('application', { name: /^Chart data/ }).focus();
  await page.keyboard.press('End');
  await expect(page.locator('.holochart-live')).toContainText('Ports: East dock, point 2 of 2');
});

const dataDescriptionFigure = {
  data: [
    {
      type: 'scattermapbox',
      name: 'Ports',
      lon: [-9, -8],
      lat: [36, 38],
      text: ['<b>South</b>', 'North'],
      selectedpoints: [1],
    },
    {
      type: 'densitymap',
      name: 'Cargo',
      lon: [-9, -8],
      lat: [36, 38],
      z: [3, 6],
      visible: 'legendonly',
    },
    {
      type: 'choroplethmap',
      name: 'Areas',
      locations: ['west'],
      z: [9],
      geojson: {
        type: 'Feature',
        id: 'west',
        geometry: {
          type: 'Polygon',
          coordinates: [
            [
              [-10, 37],
              [-8, 37],
              [-8, 39],
              [-10, 39],
              [-10, 37],
            ],
          ],
        },
      },
    },
  ],
  layout: { title: { text: 'Harbor traffic' }, map: { center: { lon: -9, lat: 38 }, zoom: 3 } },
};

test('tile-map data descriptions match Chromium', async ({ browserName, context }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const expected = await describeInBrowser(
    context,
    prepareBrowserFigure(dataDescriptionFigure, true),
  );
  expect(expected.tables).toHaveLength(3);
  expect(expected.insights?.view).toMatchObject({
    hiddenTraces: [{ trace: 1, name: 'Cargo' }],
    selected: [{ trace: 0, points: [1] }],
  });
  await expect(
    describeFigure(dataDescriptionFigure, { executablePath: 'missing-chromium', untrusted: true }),
  ).resolves.toEqual(expected);
});

test('the CLI describes tile maps without an installed browser', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'holochart-describe-data-'));
  try {
    const input = join(temp, 'figure.json');
    await writeFile(input, JSON.stringify(dataDescriptionFigure));
    const { stdout } = await exec(process.execPath, [cli, 'describe', input, '--format', 'json'], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: temp },
    });
    expect(JSON.parse(stdout)).toEqual(
      await describeFigure(dataDescriptionFigure, {
        executablePath: join(temp, 'missing-chromium'),
        untrusted: true,
      }),
    );
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

const domainDescriptionFigure = {
  data: [
    {
      type: 'pie',
      name: 'Channels',
      hole: 0.35,
      labels: ['North', '<b>West</b>', 'North'],
      values: [12, 7, 5],
      domain: { x: [0, 0.48], y: [0.55, 1] },
    },
    {
      type: 'funnelarea',
      name: 'Process',
      labels: ['Started', 'Complete'],
      values: [30, 13],
      domain: { x: [0.52, 1], y: [0.55, 1] },
    },
    {
      type: 'indicator',
      name: 'Sales',
      mode: 'number+delta',
      value: 125,
      delta: { reference: 100 },
      number: { prefix: '$' },
      domain: { x: [0, 0.48], y: [0, 0.45] },
    },
    {
      type: 'table',
      name: 'Audit',
      header: { values: [['<b>Label</b>'], ['Amount']] },
      cells: {
        values: [
          Array.from({ length: 105 }, (_, i) => `Row ${i + 1}`),
          Array.from({ length: 105 }, (_, i) => i + 0.5),
        ],
        format: ['', '.2f'],
      },
      domain: { x: [0.52, 1], y: [0, 0.45] },
    },
  ],
  layout: { title: { text: 'Report' }, hiddenlabels: ['Started'] },
};

test('pie, funnel-area, indicator and table descriptions match Chromium', async ({
  browserName,
  context,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const expected = await describeInBrowser(
    context,
    prepareBrowserFigure(domainDescriptionFigure, true),
  );
  expect(expected.tables.map(({ title, total }) => ({ title, total }))).toEqual([
    { title: 'Channels', total: 2 },
    { title: 'Process', total: 1 },
    { title: 'Audit', total: 105 },
  ]);
  expect(expected.tables[2]?.rows).toHaveLength(100);
  expect(expected.tables[2]?.rows[0]).toEqual(['Row 1', '0.50']);
  expect(expected.traces[2]).toContain('$125');
  await expect(
    describeFigure(domainDescriptionFigure, {
      executablePath: 'missing-chromium',
      untrusted: true,
    }),
  ).resolves.toEqual(expected);
});

test('hierarchy and Sankey data descriptions match Chromium', async ({ browserName, context }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const hierarchy = {
    ids: ['root', 'north', 'south', 'coast'],
    labels: ['Budget', 'North', 'South', 'Coast'],
    parents: ['', 'root', 'root', 'south'],
    values: [0, 12, 5, 7],
    maxdepth: 3,
  };
  const data = [
    { type: 'treemap', name: 'Budget tiles', ...hierarchy, domain: { x: [0, 0.48], y: [0.55, 1] } },
    {
      type: 'sunburst',
      name: 'Budget wedges',
      ...hierarchy,
      domain: { x: [0.52, 1], y: [0.55, 1] },
    },
    { type: 'icicle', name: 'Budget strips', ...hierarchy, domain: { x: [0, 0.48], y: [0, 0.45] } },
    {
      type: 'sankey',
      name: 'Budget flows',
      node: { label: ['Budget', 'North', 'South'] },
      link: { source: [0, 0], target: [1, 2], value: [12, 5] },
      domain: { x: [0.52, 1], y: [0, 0.45] },
    },
  ];
  const input = { data, layout: { title: { text: 'Budget report' } } };
  const expected = await describeInBrowser(context, prepareBrowserFigure(input, true));
  expect(expected.tables).toHaveLength(4);
  expect(expected.tables.map(({ title }) => title)).toEqual(data.map(({ name }) => name));
  await expect(
    describeFigure(input, { executablePath: 'missing-chromium', untrusted: true }),
  ).resolves.toEqual(expected);
});

test('parallel trace descriptions match Chromium', async ({ browserName, context }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const input = {
    data: [
      {
        type: 'parcoords',
        name: 'Regional totals',
        dimensions: [
          { label: 'Target', values: [2, 7, 4], range: [0, 10], constraintrange: [3, 8] },
          { label: 'Actual', values: [3, 9, 6], range: [10, 0] },
        ],
        line: { color: [0, 10, 5] },
        domain: { y: [0.55, 1] },
      },
      {
        type: 'parcats',
        name: 'Routes',
        dimensions: [
          { label: 'Destination', values: ['g', 'h', 'g'], displayindex: 1 },
          { label: 'Origin', values: ['e', 'e', 'f'], displayindex: 0 },
        ],
        counts: [2, 3, 4],
        line: { color: [2, 5, 3] },
        domain: { y: [0, 0.45] },
      },
    ],
    layout: { title: { text: 'Parallel report' } },
  };
  const expected = await describeInBrowser(context, prepareBrowserFigure(input, true));
  expect(expected.tables[0]).toMatchObject({
    columns: ['Target', 'Actual', 'Color value', 'Selected'],
    rows: [
      ['2', '3', '0', 'no'],
      ['7', '9', '10', 'yes'],
      ['4', '6', '5', 'yes'],
    ],
  });
  expect(expected.tables[1]).toMatchObject({
    columns: ['Origin', 'Destination', 'Count', 'Color'],
    total: 3,
  });
  await expect(
    describeFigure(input, { executablePath: 'missing-chromium', untrusted: true }),
  ).resolves.toEqual(expected);
});

const optionalDescriptionFigure = {
  data: [
    {
      type: 'chord',
      name: 'Transfers',
      directed: true,
      matrix: [
        [0, 2, 4],
        [3, 0, 0],
        [5, 0, 0],
      ],
      labels: ['Alpha', 'Beta', 'Gamma'],
      domain: { x: [0, 0.48] },
    },
    {
      type: 'decisiontree',
      name: 'Predictor',
      ids: ['root', 'yes', 'no'],
      labels: ['Eligible?', 'Approve', 'Hold'],
      parents: ['', 'root', 'root'],
      status: ['', 'ok', 'stop'],
      domain: { x: [0.52, 1] },
    },
  ],
  layout: { title: { text: 'Decisions' }, hiddenlabels: ['Gamma'] },
};

test('optional chord and decision-tree descriptions match Chromium', async ({
  browserName,
  context,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const expected = await describeInBrowser(
    context,
    prepareBrowserFigure(optionalDescriptionFigure, true),
  );
  expect(expected.traces[0]).toContain('2 nodes, 2 links, total flow 5');
  expect(expected.traces[1]).toContain('3 nodes on 2 levels');
  expect(expected.tables[0]).toMatchObject({
    title: 'Transfers',
    columns: ['Source', 'Target', 'Value'],
    total: 2,
  });
  expect(expected.tables[1]).toMatchObject({
    title: 'Predictor',
    columns: ['Node', 'Parent', 'Status', 'Condition', 'Text'],
    rows: [
      ['Eligible?', '', '', '', ''],
      ['Approve', 'Eligible?', 'ok', '', ''],
      ['Hold', 'Eligible?', 'stop', '', ''],
    ],
  });
  await expect(
    describeFigure(optionalDescriptionFigure, {
      executablePath: 'missing-chromium',
      untrusted: true,
    }),
  ).resolves.toEqual(expected);
});

test('the CLI describes optional chord and decision-tree traces without a browser', async () => {
  const temp = await mkdtemp(join(tmpdir(), 'holochart-describe-optional-'));
  try {
    const input = join(temp, 'figure.json');
    await writeFile(input, JSON.stringify(optionalDescriptionFigure));
    const { stdout } = await exec(process.execPath, [cli, 'describe', input, '--format', 'json'], {
      env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: temp, DISPLAY: '', WAYLAND_DISPLAY: '' },
    });
    const result = JSON.parse(stdout) as { traces: string[] };
    expect(result.traces).toEqual([
      expect.stringContaining('Directed chord diagram "Transfers"'),
      expect.stringContaining('Decision tree "Predictor"'),
    ]);
  } finally {
    await rm(temp, { recursive: true, force: true });
  }
});

test('descriptions that need layout still use Chromium', async () => {
  const mixed = {
    ...dataDescriptionFigure,
    data: [...dataDescriptionFigure.data, ...figure.data],
  };
  const auto = { ...domainDescriptionFigure, layout: { template: 'auto' } };
  for (const input of [figure, mixed, auto]) {
    await expect(describeFigure(input, { executablePath: 'missing-chromium' })).rejects.toThrow(
      /Unable to launch headless Chromium/,
    );
  }
});

test('optional network, decision tree and distribution traces render and describe headlessly', async ({
  browserName,
}) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const link = { source: [0, 1], target: [1, 2] };
  const label = ['Alpha', 'Beta', 'Gamma'];
  const cases = [
    {
      trace: { type: 'graph', arrangement: 'tree', worker: true, node: { label }, link },
      summary: '3 nodes, 2 links',
    },
    {
      trace: {
        type: 'graph3d',
        node: { label, x: [0, 1, 3], y: [0, 1, 2], z: [0, 2, 1] },
        link,
      },
      summary: '3 nodes, 2 links',
    },
    {
      trace: {
        type: 'chord',
        matrix: [
          [0, 2],
          [3, 0],
        ],
        labels: ['Alpha', 'Beta'],
      },
      summary: '2 nodes, 2 links',
    },
    {
      trace: { type: 'decisiontree', ids: ['a', 'b'], labels: ['A', 'B'], parents: ['', 'a'] },
      summary: '2 nodes on 2 levels',
    },
    {
      trace: { type: 'ridgeline', x: [1, 2, 3, 4, 5, 6], y: ['a', 'a', 'a', 'b', 'b', 'b'] },
      summary: '2 rows, 6 samples',
    },
    {
      trace: {
        type: 'horizon',
        z: [
          [1, 2, -1, 0],
          [2, -1, 0, 3],
        ],
        y: ['a', 'b'],
      },
      summary: '2 series over 4 points',
    },
    {
      trace: { type: 'beeswarm', x: [2, 3, 4, 5, 6], marker: { colorscale: 'Viridis' } },
      summary: '5 points',
    },
  ];
  const renderer = createRenderer({ untrusted: true });
  try {
    for (const { trace, summary } of cases) {
      const input = JSON.stringify({ data: [trace] });
      const [png, description] = await Promise.all([
        renderer.render(input, { ...dims, format: 'png' }),
        renderer.describe(input),
      ]);
      expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([dims.width, dims.height]);
      expect(description.traces).toEqual([expect.stringContaining(summary)]);
    }
  } finally {
    await renderer.close();
  }
});

test('headless figures can embed images but cannot fetch remote URLs', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const png = await readFile(new URL('../../examples/_lib/assets/logo.png', import.meta.url));
  let requests = 0;
  const server = createServer((_request, response) => {
    requests++;
    response.writeHead(200, { 'content-type': 'image/png' });
    response.end(png);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', resolve);
  });
  const renderer = createRenderer();
  try {
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP address');
    const withImage = (source: string) => ({
      ...figure,
      layout: {
        images: [{ source, xref: 'paper', yref: 'paper', x: 0.1, y: 0.9, sizex: 0.5, sizey: 0.5 }],
      },
    });
    const remote = await renderer.render(withImage(`http://127.0.0.1:${address.port}/image.png`), {
      ...dims,
      format: 'svg',
    });
    expect(remote.toString()).toContain('<svg ');
    expect(requests).toBe(0);
    const inline = await renderer.render(
      withImage(`data:image/png;base64,${png.toString('base64')}`),
      { ...dims, format: 'svg' },
    );
    expect(inline.toString().includes('data-holochart-raster="holochart:image"')).toBe(true);
    await renderer.render(
      {
        data: [{ type: 'scattermap', lon: [0], lat: [0] }],
        layout: {
          map: {
            style: {
              version: 8,
              sources: {
                tiles: {
                  type: 'raster',
                  tiles: [`http://127.0.0.1:${address.port}/tiles/{z}/{x}/{y}.png`],
                  tileSize: 256,
                },
              },
              layers: [{ id: 'tiles', type: 'raster', source: 'tiles' }],
            },
          },
        },
      },
      dims,
    );
    expect(requests).toBe(0);
  } finally {
    await renderer.close();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});

test('the one-shot Node API returns a browser-generated PDF', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const pdf = await render(figure, { ...dims, format: 'pdf' });
  expect(pdf.subarray(0, 5).toString()).toBe('%PDF-');
  expect(pdf.toString('latin1').includes('/FontFile3')).toBe(true);
});

test('the CLI validates and renders a file without a display', async ({ browserName }) => {
  test.skip(browserName !== 'chromium', 'This package manages Chromium');
  const dir = await mkdtemp(join(tmpdir(), 'holochart-cli-'));
  try {
    const input = join(dir, 'fig.json');
    const output = join(dir, 'fig.png');
    await writeFile(input, JSON.stringify(figure));
    const env = { ...process.env };
    delete env.DISPLAY;
    delete env.WAYLAND_DISPLAY;
    // Playwright can enable FORCE_COLOR even when the parent shell disables color.
    delete env.FORCE_COLOR;

    const valid = await exec(process.execPath, [cli, 'validate', input], { env });
    // Status goes to stderr, so `validate --fix` can write the figure to stdout.
    expect(valid.stderr).toBe('Figure is valid.\n');
    await exec(
      process.execPath,
      [cli, 'export', input, '-o', output, '--width', '320', '--height', '200'],
      { env },
    );
    const png = await readFile(output);
    expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([320, 200]);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('CLI validation reads stdin and reports errors without requiring Chromium', () => {
  const invalid = spawnSync(process.execPath, [cli, 'validate', '-'], {
    input: '{"data":[{"type":"not-a-trace"}]}',
    encoding: 'utf8',
  });
  expect(invalid.status).toBe(1);
  expect(invalid.stderr).toContain('error: data[0].type');
});
