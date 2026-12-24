import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { Buffer } from 'node:buffer';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { createServer, type AddressInfo } from 'node:net';
import { fileURLToPath } from 'node:url';
import { decodeShareFragment, shareFigure } from '@mk7s/holochart-core/share';
import info from '../package.json' with { type: 'json' };
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { HeadlessRenderer } from '@mk7s/holochart-export';
import { searchExamples, type ExampleEntry } from './examples.ts';
import { APP_URI } from './app.ts';
import { createHolochartServer } from './server.ts';

const renderer = {
  render: vi.fn(async () => Buffer.from('png')),
  describe: vi.fn(async () => ({
    label: 'Sales',
    summary: 'Bar chart.',
    overview: '',
    axes: [],
    traces: ['Revenue: 2 bars.'],
    tables: [],
  })),
  close: vi.fn(async () => undefined),
} satisfies HeadlessRenderer;

const client = new Client({ name: 'test', version: '1.0.0' });

beforeAll(async () => {
  const [a, b] = InMemoryTransport.createLinkedPair();
  await createHolochartServer({ renderer, offline: true }).connect(a);
  await client.connect(b);
}, 60_000);
afterAll(() => client.close());

const call = async (name: string, args: Record<string, unknown> = {}) => {
  const result = await client.callTool({ name, arguments: args });
  const [first] = result.content as { type: string; text?: string; data?: string }[];
  // Whatever the tool sent, as `JSON.parse` types it.
  let json: ReturnType<typeof JSON.parse>;
  try {
    json = first?.type === 'text' ? JSON.parse(first.text!) : undefined;
  } catch {
    json = undefined; // Markdown
  }
  return { result, first, json };
};

describe('the Holochart MCP server', () => {
  it('lists its tools, resources and prompt', async () => {
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual([
      'convert_plotly_figure',
      'describe_figure',
      'get_schema',
      'list_chart_types',
      'render_figure',
      'search_examples',
      'share_chart',
      'validate_figure',
    ]);
    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toEqual(['make_chart']);
    const { resources } = await client.listResources();
    expect(resources.some((r) => r.uri === 'holochart://docs/llms.txt')).toBe(true);
  });

  it('lists every chart type, add-ons included', async () => {
    const { json } = await call('list_chart_types');
    const types = (json as { type: string }[]).map((t) => t.type);
    expect(types).toEqual(expect.arrayContaining(['scatter', 'sankey', 'scattergeo', 'chord']));
  });

  it('returns a schema, and an error for an unknown name', async () => {
    const { json } = await call('get_schema', { name: 'scatter' });
    expect(json.$id).toMatch(/traces\/scatter\.core\.schema\.json$/);
    const missing = await call('get_schema', { name: 'nope' });
    expect(missing.result.isError).toBe(true);
  });

  it('validates, with fixes and links, and repairs on request', async () => {
    const figure = {
      data: [{ type: 'bar', y: [1, 2], makrer: { color: 'red' } }],
      layout: { title: 'T' },
    };
    const { json } = await call('validate_figure', { figure });
    expect(json.valid).toBe(false);
    expect(json.issues.map((i: { code: string }) => i.code)).toEqual([
      'unknown-attribute',
      'invalid-container',
    ]);
    const fixed = await call('validate_figure', { figure: JSON.stringify(figure), fix: 'all' });
    expect(fixed.json.valid).toBe(true);
    expect(fixed.json.figure).toEqual({
      data: [{ type: 'bar', y: [1, 2], marker: { color: 'red' } }],
      layout: { title: { text: 'T' } },
    });
  });

  it('treats figures as untrusted', async () => {
    const { json } = await call('validate_figure', {
      figure: { data: [], layout: { title: { text: '<a href="https://evil.example">x</a>' } } },
    });
    expect(json.issues[0].code).toBe('blocked-content');
  });

  it('renders to a PNG image and describes', async () => {
    const { first } = await call('render_figure', { figure: { data: [{ y: [1] }] }, width: 400 });
    expect(first).toMatchObject({ type: 'image', mimeType: 'image/png' });
    expect(Buffer.from(first!.data!, 'base64').toString()).toBe('png');
    expect(renderer.render).toHaveBeenCalledWith(
      { data: [{ y: [1] }] },
      expect.objectContaining({ width: 400, height: 500, format: 'png' }),
    );
    const described = await call('describe_figure', { figure: { data: [] } });
    expect(described.first?.text).toMatch(/^# Sales/);
  });

  it('returns an accessible poster using the same PNG when requested', async () => {
    const figure = { data: [{ type: 'bar', y: [5, 8] }] };
    renderer.describe.mockResolvedValueOnce({
      label: 'Sales "Q1" & <Q2>',
      summary: 'Bar chart.',
      overview: '',
      axes: [],
      traces: [],
      tables: [],
    });
    const { result, first } = await call('render_figure', {
      figure,
      width: 320,
      height: 200,
      scale: 2,
      poster: true,
    });
    expect(first).toMatchObject({ type: 'image', mimeType: 'image/png', data: 'cG5n' });
    expect(renderer.render).toHaveBeenLastCalledWith(figure, {
      format: 'png',
      width: 320,
      height: 200,
      scale: 2,
    });
    expect(renderer.describe).toHaveBeenLastCalledWith(figure);
    expect(result.structuredContent).toEqual({
      posterHtml:
        '<img slot="poster" src="data:image/png;base64,cG5n" width="320" height="200" alt="Sales &quot;Q1&quot; &amp; &lt;Q2&gt;. Bar chart.">',
    });
  });

  it('returns a private viewer link and an optional inline preview without publishing', async () => {
    const { result, json } = await call('share_chart', {
      figure: { data: [{ type: 'bar', y: [5, 8] }] },
      preview: true,
    });
    expect(json.url).toMatch(/^https:\/\/mk7s\.dev\/holochart\/v\/#hc1\./);
    expect(result.structuredContent).toEqual({
      url: json.url,
      previewUrl: 'data:image/png;base64,cG5n',
    });
  });

  it('converts a Plotly figure', async () => {
    const { json } = await call('convert_plotly_figure', {
      figure: { data: [{ type: 'scattergl', y: [1] }] },
    });
    expect(json.figure.data[0].type).toBe('scatter');
    expect(json.report.renamed).toHaveLength(1);
  });

  it('serves the docs index and refuses to fetch offline', async () => {
    const { contents } = await client.readResource({ uri: 'holochart://docs/llms.txt' });
    expect((contents[0] as { text: string }).text).toMatch(/^# Holochart/);
    await expect(
      client.readResource({ uri: 'holochart://docs/fundamentals/figures' }),
    ).rejects.toThrow(/offline/);
  });

  it('expands an Express spec, and gives its figure to the app view', async () => {
    const spec = { express: 'bar', data: { k: ['a', 'b'], v: [1, 2] }, x: 'k', y: 'v' };
    const { result } = await call('render_figure', { figure: spec });
    const figure = (result.structuredContent as { figure: { data: { type: string }[] } }).figure;
    expect(figure.data[0]?.type).toBe('bar');
    expect(renderer.render).toHaveBeenLastCalledWith(figure, expect.anything());
    const plain = await call('render_figure', { figure: { data: [] } });
    expect(plain.result.structuredContent).toBe(undefined);
    const { json } = await call('validate_figure', { figure: spec });
    expect(json).toMatchObject({ valid: true, errors: 0 });
  });

  it('shares the figure of an Express spec', async () => {
    const spec = { express: 'bar', data: [{ k: 'a', v: 1 }], x: 'k', y: 'v' };
    for (const figure of [spec, JSON.stringify(spec)]) {
      const { json } = await call('share_chart', { figure });
      const shared = shareFigure(await decodeShareFragment(new URL(json.url).hash));
      expect(shared?.data).toMatchObject([{ type: 'bar', x: ['a'], y: [1] }]);
    }
  });

  it('returns figures whose typed arrays its other tools can read', async () => {
    const bdata = Buffer.from(new Float64Array([1, 2, 3]).buffer).toString('base64');
    const figure = { data: [{ type: 'scatter', y: { dtype: 'f8', bdata } }] };
    for (const [tool, args] of [
      ['convert_plotly_figure', {}],
      ['validate_figure', { fix: 'safe' }],
    ] as const) {
      const { json } = await call(tool, { figure, ...args });
      expect(json.figure.data[0].y).toEqual({ dtype: 'f8', bdata });
    }
  });

  it('reports the version of the package', () => {
    expect(client.getServerVersion()?.version).toBe(info.version);
  });

  it('shows render_figure as an MCP App, the PNG as the fallback', async () => {
    const { tools } = await client.listTools();
    const render = tools.find((t) => t.name === 'render_figure');
    expect(render?._meta).toEqual({ ui: { resourceUri: APP_URI } });
    const { resources } = await client.listResources();
    expect(resources.find((r) => r.uri === APP_URI)?.mimeType).toBe('text/html;profile=mcp-app');
    const { contents } = await client.readResource({ uri: APP_URI });
    const [view] = contents as { mimeType: string; text: string; _meta?: unknown }[];
    expect(view?.mimeType).toBe('text/html;profile=mcp-app');
    expect(view?._meta).toMatchObject({
      ui: { csp: { resourceDomains: ['https://cdn.jsdelivr.net'] } },
    });
    const html = view?.text ?? '';
    // Booleans: a failure must not print the 2.6 MB page.
    const shell = html.slice(0, html.indexOf('<script>'));
    expect(shell.startsWith('<!doctype html>') && !shell.includes('src=')).toBe(true);
    const viewScript = html.slice(html.lastIndexOf('<script>'));
    expect(
      viewScript.includes("'ui/initialize'") && viewScript.includes('ui/notifications/tool-input'),
    ).toBe(true);
    // The model's config may neither turn the guard off nor allow origins (REVIEW-2).
    expect(viewScript.includes('untrusted: true, allowedOrigins: []')).toBe(true);
    expect(
      /https:\/\/cdn\.jsdelivr\.net\/npm\/@mk7s\/holochart@[^/]+\/dist\/fonts\//.test(viewScript),
    ).toBe(true);
    expect(/'(PROTOCOL|VERSION|FONTS)'/.test(viewScript)).toBe(false);
    // The bundle is inlined, and nothing in it ends its script element early.
    expect(html.match(/<script>/g)?.length).toBe(2);
    expect(html.match(/<\/script>/g)?.length).toBe(2);
  });

  it('walks the loop in its prompt', async () => {
    const { messages } = await client.getPrompt({
      name: 'make_chart',
      arguments: { data: 'month,sales\nJan,3', goal: 'sales by month' },
    });
    const prompt = (messages[0]?.content as { text: string }).text;
    expect(prompt).toMatch(/validate_figure/);
    expect(prompt).toMatch(/sales by month/);
  });
});

describe('holochart-mcp --http', () => {
  it('answers a request for // and keeps serving', async () => {
    const probe = createServer().listen(0, '127.0.0.1');
    await once(probe, 'listening');
    const { port } = probe.address() as AddressInfo;
    await new Promise((resolve) => probe.close(resolve));
    const cli = fileURLToPath(new URL('./cli.ts', import.meta.url));
    const server = spawn(
      process.execPath,
      ['--conditions=source', cli, '--http', '--port', String(port)],
      { stdio: ['ignore', 'ignore', 'pipe'] },
    );
    try {
      await once(server.stderr, 'data');
      const status = async (path: string) =>
        (await fetch(`http://127.0.0.1:${port}${path}`)).status;
      expect(await status('//')).toBe(404);
      expect(await status('/other')).toBe(404);
      expect(await status('/mcp?x=1')).not.toBe(404);
    } finally {
      server.kill();
    }
  }, 60_000);
});

describe('searchExamples', () => {
  const entry = (id: string, extra: Partial<ExampleEntry> = {}): ExampleEntry => ({
    id,
    title: id,
    description: '',
    tags: [],
    category: id.split('/')[0]!,
    traceTypes: [],
    url: '',
    source: '',
    ...extra,
  });
  const examples = [
    entry('bar/basic', { traceTypes: ['bar'], title: 'Bars' }),
    entry('bar/stacked', { traceTypes: ['bar'], tags: ['stacked', 'negative'] }),
    entry('sankey/energy', { traceTypes: ['sankey'], description: 'Energy flows' }),
    entry('graph/basic', { traceTypes: ['graph'] }),
  ];

  it('ranks trace types and tags over words in the description', () => {
    expect(searchExamples(examples, 'stacked bars with negative values').map((e) => e.id)).toEqual([
      'bar/stacked',
      'bar/basic',
    ]);
    expect(searchExamples(examples, 'energy flow sankey')[0]?.id).toBe('sankey/energy');
    expect(searchExamples(examples, 'network graph')[0]?.id).toBe('graph/basic');
    expect(searchExamples(examples, 'zzz')).toEqual([]);
  });

  it('finds real gallery examples', async () => {
    const { json } = await call('search_examples', { query: 'sankey', limit: 3 });
    expect((json as ExampleEntry[]).every((e) => e.traceTypes.includes('sankey'))).toBe(true);
  });
});
