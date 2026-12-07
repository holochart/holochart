import { execFile, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { expect, test } from '@playwright/test';
import { createRenderer, render } from '../../packages/export/src/index.ts';

const exec = promisify(execFile);
const cli = fileURLToPath(new URL('../../packages/export/dist/cli.js', import.meta.url));
const figure = { data: [{ x: [1, 2, 3], y: [2, 1, 3] }], layout: { title: { text: 'From Node' } } };
const dims = { width: 360, height: 240 };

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

    const valid = await exec(process.execPath, [cli, 'validate', input], { env });
    expect(valid.stdout).toBe('Figure is valid.\n');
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
