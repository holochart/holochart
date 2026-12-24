/**
 * The Holochart MCP server (backlogv3 V3-AG4): the validate–render–describe loop as MCP tools,
 * the docs and gallery as resources, and a prompt that walks the loop.
 *
 * Every figure a client sends is untrusted (V3-AG12): size limits apply, and links, URLs outside
 * `config.allowedOrigins` and custom modebar buttons are removed before anything reads it.
 */
import { readFileSync } from 'node:fs';
import { McpServer, ResourceTemplate } from '@modelcontextprotocol/sdk/server/mcp.js';
import { encodeFigure, type Issue } from '@mk7s/holochart-core';
import { guardUntrusted } from '@mk7s/holochart-core/untrusted';
import {
  convertPlotlyFigure,
  createRenderer,
  descriptionMarkdown,
  expandFigure,
  figureSchema,
  loadRegistry,
  repairFigure,
  shareLink,
  validateFigure,
  type FigureJson,
  type HeadlessRenderer,
} from '@mk7s/holochart-export';
import { z } from 'zod';
import info from '../package.json' with { type: 'json' };
import { APP_CSP, APP_MIME_TYPE, APP_URI, appHtml } from './app.ts';
import { searchExamples, type ExampleEntry } from './examples.ts';

/** Options for {@link createHolochartServer}. */
export interface HolochartServerOptions {
  /** Renders and describes figures; one is created (and Chromium started) on first use. */
  renderer?: HeadlessRenderer;
  /** Chromium binary for the renderer created here. */
  executablePath?: string;
  /** Where the docs pages are fetched from as Markdown. Default the published site. */
  docsOrigin?: string;
  /** Override the origin and base of the viewer receiving private fragment links. */
  shareViewer?: string;
  /** Never fetch docs pages (the `holochart://docs/{path}` resource then fails). */
  offline?: boolean;
}

const VERSION = info.version;
const DOCS = 'https://mk7s.dev/holochart/';

function generated(file: string): string | undefined {
  try {
    return readFileSync(new URL(`../generated/${file}`, import.meta.url), 'utf8');
  } catch {
    return undefined;
  }
}

/** The gallery index shipped with the package (see `scripts/gen-data.ts`). */
export function loadExamples(): ExampleEntry[] {
  const json = generated('examples.json');
  return json === undefined ? [] : (JSON.parse(json) as ExampleEntry[]);
}

const figureInput = z
  .union([z.string(), z.record(z.string(), z.unknown())])
  .describe(
    'A Holochart figure: an object { data, layout, config } (Plotly’s figure format), or its JSON text. Or, shorter, an Express spec: { "express": "bar", "data": rows or columns (or "dataset": a name in "datasets"), "x": "month", "y": "revenue", "color": "region", "layout": {…} }, which names an hx function and its options.',
  );

/** An issue for a tool result: long array values cut to their first items. */
function compactIssue(issue: Issue): Issue {
  const v = issue.value;
  if (!(Array.isArray(v) || ArrayBuffer.isView(v))) return issue;
  const list = Array.from(v as ArrayLike<unknown>);
  return list.length > 10
    ? { ...issue, value: { length: list.length, first: list.slice(0, 10) } }
    : { ...issue, value: list };
}

function text(value: unknown): { type: 'text'; text: string } {
  return { type: 'text', text: typeof value === 'string' ? value : JSON.stringify(value, null, 2) };
}

/** A figure as JSON that the tools read back: `JSON.stringify` alone turns typed arrays into objects. */
function figureOutput(figure: unknown): Record<string, unknown> {
  return encodeFigure(figure as Parameters<typeof encodeFigure>[0]) as Record<string, unknown>;
}

function failure(error: unknown): { content: { type: 'text'; text: string }[]; isError: true } {
  const issue = (error as { issue?: Issue }).issue;
  return {
    content: [
      text(
        issue
          ? { error: issue.message, issue: compactIssue(issue) }
          : { error: error instanceof Error ? error.message : String(error) },
      ),
    ],
    isError: true,
  };
}

const MAKE_CHART = `You are making a chart with Holochart, a WebGL charting library that takes Plotly's
figure format ({ data, layout, config }). Work in this loop, with the Holochart tools:

1. Pick a chart type: call list_chart_types, and search_examples with what the chart should show.
   An example's figure is a working starting point; prefer it over writing from scratch.
2. Call get_schema for the trace type you chose (the "core" profile lists the attributes the
   gallery uses) and for "layout" if you need axes, legends or annotations.
3. Write the figure. For a common chart from a table, the shortest form is an Express spec, which
   every tool accepts: { "express": "bar", "data": { "month": [...], "revenue": [...] },
   "x": "month", "y": "revenue", "color": "region", "layout": {...} } (express is scatter, line,
   bar, histogram, box, pie, … with Plotly Express's option names). Otherwise put the data in the
   traces' x / y (or values, labels, z, …). Keep it small: no attribute that only repeats a
   default.
4. Call validate_figure with fix: "safe". Apply what it reports; every issue says how to fix it,
   and its url explains the code. Repeat until no error remains. Read "suspicious" warnings: they
   mean the chart is valid but probably does not show what was meant.
5. Call render_figure and look at the image: are the axes, labels and colors right? Is anything
   cut off or unreadable?
6. Call describe_figure and check that the description matches what the chart should say.

Give the final figure as JSON.`;

/**
 * Create the server with every tool, resource and prompt registered. Connect it to a transport
 * (`StdioServerTransport`, `StreamableHTTPServerTransport`) to serve it.
 */
export function createHolochartServer(options: HolochartServerOptions = {}): McpServer {
  const server = new McpServer(
    { name: 'holochart', title: 'Holochart', version: VERSION },
    {
      instructions:
        "Holochart draws charts from Plotly-format figures. Use the make_chart prompt's loop: search_examples, get_schema, write the figure, validate_figure (fix: 'safe'), render_figure, describe_figure.",
    },
  );
  let renderer = options.renderer;
  const getRenderer = (): HeadlessRenderer =>
    (renderer ??= createRenderer({
      untrusted: true,
      ...(options.executablePath === undefined ? {} : { executablePath: options.executablePath }),
    }));
  let examples: ExampleEntry[] | undefined;
  const allExamples = (): ExampleEntry[] => (examples ??= loadExamples());

  server.registerTool(
    'list_chart_types',
    {
      title: 'List chart types',
      description:
        'Every trace type Holochart draws (scatter, bar, pie, heatmap, sankey, choropleth, …), with a one-line description and its categories.',
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async () => {
      const { registry } = await loadRegistry();
      const types = registry.traceTypes().map((type) => {
        const module = registry.getModule(type) as
          { meta?: { description?: string }; categories?: readonly string[] } | undefined;
        return {
          type,
          description: module?.meta?.description ?? '',
          categories: [...(module?.categories ?? [])],
        };
      });
      return { content: [text(types)] };
    },
  );

  server.registerTool(
    'get_schema',
    {
      title: 'Get a JSON Schema',
      description:
        'The JSON Schema (draft 2020-12) of one trace type, of "layout", of "config", or of the whole "figure". The "core" profile (default) has the attributes the gallery uses and fits a context window; "full" has every attribute.',
      inputSchema: {
        name: z.string().describe("A trace type (e.g. 'scatter'), 'layout', 'config' or 'figure'."),
        profile: z.enum(['core', 'full']).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ name, profile }) => {
      const schema = await figureSchema(name, profile ?? 'core');
      if (!schema) return failure(new Error(`No schema '${name}'. Call list_chart_types.`));
      return { content: [text(JSON.stringify(schema))] };
    },
  );

  server.registerTool(
    'validate_figure',
    {
      title: 'Validate a figure',
      description:
        "Check a figure. Returns every issue with its path, a message, a fix (a JSON Patch) where one exists, and a docs url. fix: 'safe' also returns the figure with the safe fixes applied; 'all' applies the guesses too (nearest names and values). Also reports 'suspicious' figures: valid, but probably not what was meant.",
      inputSchema: {
        figure: figureInput,
        fix: z.enum(['none', 'safe', 'all']).optional(),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ figure, fix }) => {
      try {
        const input = figure as FigureJson;
        if (fix === 'safe' || fix === 'all') {
          const out = await repairFigure(input, { fixes: fix });
          const errors = out.remaining.filter((i) => i.severity === 'error').length;
          return {
            content: [
              text({
                valid: errors === 0,
                fixed: out.fixed.map((i) => `${i.path}: ${i.fix?.description ?? i.message}`),
                issues: out.remaining.map(compactIssue),
                figure: figureOutput(out.figure),
              }),
            ],
          };
        }
        const report = await validateFigure(input);
        return { content: [text({ ...report, issues: report.issues.map(compactIssue) })] };
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'render_figure',
    {
      title: 'Render a figure',
      description:
        'Draw a figure in headless Chromium and return it as a PNG image, to check how it looks. Request poster markup for a <holo-chart> element. Clients that support MCP Apps also show it as a live, interactive chart.',
      inputSchema: {
        figure: figureInput,
        width: z.number().int().min(50).max(4000).optional(),
        height: z.number().int().min(50).max(4000).optional(),
        scale: z.number().min(0.25).max(4).optional(),
        poster: z.boolean().optional().describe('Include HTML for the chart’s poster slot.'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
      // MCP Apps (V3-AG11): the view draws `figure` from the tool input; the PNG is the fallback.
      _meta: { ui: { resourceUri: APP_URI } },
    },
    async ({ figure, width = 800, height = 500, scale, poster }) => {
      try {
        const input = figure as FigureJson;
        const expanded = await expandFigure(input);
        const png = await getRenderer().render(expanded, {
          format: 'png',
          width,
          height,
          ...(scale === undefined ? {} : { scale }),
        });
        const data = png.toString('base64');
        const structuredContent: { figure?: Record<string, unknown>; posterHtml?: string } = {};
        // An Express spec's figure, for the MCP App view (which otherwise draws the input).
        if (expanded !== input) structuredContent.figure = figureOutput(expanded);
        if (poster) {
          const { label, overview, summary } = await getRenderer().describe(expanded);
          const alt = [label, overview || summary]
            .filter(Boolean)
            .join('. ')
            .replaceAll('&', '&amp;')
            .replaceAll('"', '&quot;')
            .replaceAll('<', '&lt;')
            .replaceAll('>', '&gt;');
          structuredContent.posterHtml = `<img slot="poster" src="data:image/png;base64,${data}" width="${width}" height="${height}" alt="${alt}">`;
        }
        return {
          content: [{ type: 'image', data, mimeType: 'image/png' }],
          ...(expanded === input && !poster ? {} : { structuredContent }),
        };
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'share_chart',
    {
      title: 'Share a chart',
      description:
        'Create a private chart link without an upload. Optionally attach a PNG preview as a data URL.',
      inputSchema: { figure: figureInput, preview: z.boolean().optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ figure, preview }) => {
      try {
        const expanded = await expandFigure(figure as FigureJson);
        const raw = typeof expanded === 'string' ? JSON.parse(expanded) : expanded;
        const input = guardUntrusted(raw, { allowedOrigins: [] }).figure as FigureJson;
        const url = await shareLink(input, options.shareViewer);
        if (!preview) return { content: [text({ url })], structuredContent: { url } };
        try {
          const png = await getRenderer().render(input, { format: 'png', width: 600, height: 360 });
          const previewUrl = `data:image/png;base64,${png.toString('base64')}`;
          return {
            content: [
              text({ url }),
              { type: 'image' as const, data: png.toString('base64'), mimeType: 'image/png' },
            ],
            structuredContent: { url, previewUrl },
          };
        } catch {
          const note = 'The viewer link is ready, but the local PNG renderer was unavailable.';
          return { content: [text({ url, note })], structuredContent: { url, note } };
        }
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'describe_figure',
    {
      title: 'Describe a figure',
      description:
        'What the chart says, as its screen-reader description: the accessible name, a summary, the trend and extremes, one line per axis and trace, and the data tables. Markdown (default) or JSON; JSON adds `insights`, the same facts as data (trend, extremes, shares, distributions, with values and their text) and the view (axis ranges, hidden traces). Use it to check that a chart shows what it should.',
      inputSchema: { figure: figureInput, format: z.enum(['markdown', 'json']).optional() },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ figure, format }) => {
      try {
        const d = await getRenderer().describe(figure as FigureJson);
        return { content: [text(format === 'json' ? d : descriptionMarkdown(d))] };
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerTool(
    'search_examples',
    {
      title: 'Search the gallery',
      description:
        "Find gallery examples by what they show ('stacked bar with negative values', 'sankey', 'log axis'). Each result has a title, a description, links, and, for most, a working figure to start from.",
      inputSchema: {
        query: z.string(),
        limit: z.number().int().min(1).max(20).optional(),
        includeFigures: z.boolean().optional().describe('Include each figure (default true).'),
      },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    ({ query, limit, includeFigures }) => {
      const results = searchExamples(allExamples(), query, limit ?? 5).map((e) =>
        includeFigures === false ? { ...e, figure: undefined } : e,
      );
      return { content: [text(results)] };
    },
  );

  server.registerTool(
    'convert_plotly_figure',
    {
      title: 'Convert a Plotly figure',
      description:
        'A Plotly figure in, a Holochart figure and a loss report out: renamed trace types (scattergl → scatter), older forms rewritten, unknown attributes removed, and every trace Holochart does not draw.',
      inputSchema: { figure: figureInput },
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ figure }) => {
      try {
        const out = await convertPlotlyFigure(figure as FigureJson);
        return { content: [text({ ...out, figure: figureOutput(out.figure) })] };
      } catch (error) {
        return failure(error);
      }
    },
  );

  server.registerResource(
    'chart-app',
    APP_URI,
    {
      title: 'Interactive chart (MCP App)',
      description:
        "The view render_figure shows in clients that support MCP Apps: the figure as a live chart, from the tool's input.",
      mimeType: APP_MIME_TYPE,
      _meta: { ui: { csp: APP_CSP, prefersBorder: false } },
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: APP_MIME_TYPE,
          text: await appHtml(VERSION),
          _meta: { ui: { csp: APP_CSP, prefersBorder: false } },
        },
      ],
    }),
  );

  server.registerResource(
    'llms-txt',
    'holochart://docs/llms.txt',
    {
      title: 'Holochart docs index (llms.txt)',
      description: 'What Holochart is, the figure model, and links to every docs page as Markdown.',
      mimeType: 'text/markdown',
    },
    (uri) => ({
      contents: [{ uri: uri.href, mimeType: 'text/markdown', text: generated('llms.txt') ?? '' }],
    }),
  );

  server.registerResource(
    'docs-page',
    new ResourceTemplate('holochart://docs/{+path}', { list: undefined }),
    {
      title: 'A docs page as Markdown',
      description:
        "Any page of the Holochart docs, e.g. holochart://docs/fundamentals/figures (the links in llms.txt, without the site's origin and .md).",
      mimeType: 'text/markdown',
    },
    async (uri, { path }) => {
      const page = String(path).replace(/^\/+|\.md$/g, '');
      if (options.offline === true) throw new Error('Docs pages are not fetched in offline mode');
      if (!/^[\w./-]+$/.test(page) || page.includes('..')) throw new Error('Not a docs path');
      const url = new URL(`${page}.md`, options.docsOrigin ?? DOCS);
      const response = await fetch(url, { signal: AbortSignal.timeout(10_000) });
      if (!response.ok) throw new Error(`${url.href}: HTTP ${response.status}`);
      return {
        contents: [{ uri: uri.href, mimeType: 'text/markdown', text: await response.text() }],
      };
    },
  );

  server.registerResource(
    'example',
    new ResourceTemplate('holochart://examples/{+id}', {
      list: () => ({
        resources: allExamples().map((e) => ({
          uri: `holochart://examples/${e.id}`,
          name: e.id,
          title: e.title,
          description: e.description,
          mimeType: 'application/json',
        })),
      }),
    }),
    {
      title: 'A gallery example',
      description: 'One gallery example: its description, links and, for most, its figure JSON.',
      mimeType: 'application/json',
    },
    (uri, { id }) => {
      const entry = allExamples().find((e) => e.id === String(id));
      if (!entry) throw new Error(`No example '${String(id)}'`);
      return {
        contents: [{ uri: uri.href, mimeType: 'application/json', text: JSON.stringify(entry) }],
      };
    },
  );

  server.registerPrompt(
    'make_chart',
    {
      title: 'Make a chart from this data',
      description: 'Walks the search, schema, validate, render and describe loop.',
      argsSchema: {
        data: z.string().describe('The data, or where it is and what it holds.'),
        goal: z.string().optional().describe('What the chart should show.'),
      },
    },
    ({ data, goal }) => ({
      messages: [
        {
          role: 'user',
          content: {
            type: 'text',
            text: `${MAKE_CHART}\n\nThe data:\n${data}${goal ? `\n\nThe chart should show: ${goal}` : ''}`,
          },
        },
      ],
    }),
  );

  // Close Chromium with the server.
  const close = server.close.bind(server);
  server.close = async () => {
    await close();
    if (renderer && renderer !== options.renderer) await renderer.close();
  };
  return server;
}
