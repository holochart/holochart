/**
 * Markdown for agents (backlogv3 V3-AG1): `llms.txt`, `llms-full.txt`, and every docs page as
 * `.md` at the same path as its HTML.
 *
 * - Pages are converted from their VitePress source: front matter becomes a title and a
 *   description line, Vue components become Markdown (a live `<Example>` becomes its title,
 *   description and TypeScript source, an `<ExampleLink>` a link), VitePress containers become
 *   blockquotes, and site links become absolute links to the `.md` pages.
 * - `llms.txt` is the curated index in `apps/docs/.vitepress/llms-index.md`, followed by
 *   generated link lists.
 * - `llms-full.txt` holds the "Get started", "Fundamentals" and "Guides" pages in sidebar order,
 *   filled up to {@link FULL_TOKEN_BUDGET}. Those three sections are about 157k tokens together,
 *   so pages that would pass the budget are left out and listed, with links, at the end.
 *   `tests/docs/llms.test.ts` checks the budget and that the core pages are in.
 *
 * Written into the build output by `buildEnd` in `config.ts`; nothing here is committed output.
 */
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { buildAgentRules } from './agent-rules.ts';
import { stripClaimMarkers } from '../scripts/plotly-compat/support-claims.ts';
import { sinceLabel, unpublishedDocs } from './release-state.ts';
import { buildSidebar } from './sidebar.ts';
import { NOTES } from './notes.ts';

/** `llms-full.txt` budget, in estimated tokens (V3-AG1: "under 100k tokens"). */
export const FULL_TOKEN_BUDGET = 100_000;

/** Examples longer than this are linked from a page's `.md` instead of inlined. */
const MAX_INLINE_SOURCE_LINES = 160;

/** Sidebar groups concatenated into `llms-full.txt`, in this order. */
const FULL_GROUPS = ['Get started', 'Fundamentals', 'Guides'] as const;

/**
 * Pages chosen first for `llms-full.txt`, most useful to someone writing a chart first; the rest
 * of {@link FULL_GROUPS} fills what budget is left. Output stays in sidebar order.
 */
export const FULL_PRIORITY = [
  '/getting-started/',
  '/getting-started/installation',
  '/getting-started/choosing-an-import',
  '/getting-started/first-chart',
  '/getting-started/core-concepts',
  '/getting-started/from-plotly',
  '/fundamentals/traces',
  '/fundamentals/data-formats',
  '/fundamentals/configuration',
  '/fundamentals/layout-axes-subplots',
  '/fundamentals/updating-charts',
  '/fundamentals/styling-themes',
  '/fundamentals/hover-text-templates',
  '/fundamentals/interaction-events',
  '/fundamentals/colors-colorscales',
  '/fundamentals/dates-time-series',
  '/fundamentals/shapes-images',
  '/fundamentals/conditional-styling',
  '/guides/troubleshooting',
  '/guides/performance',
  '/getting-started/javascript',
  '/getting-started/python-jupyter',
] as const;

/** Room kept for the header and the list of pages left out. */
const FULL_MARGIN = 2_000;

interface SidebarItem {
  readonly text?: string;
  readonly link?: string;
  readonly items?: readonly SidebarItem[];
}

function collectRoutes(items: readonly SidebarItem[] | undefined, routes: string[]): void {
  for (const item of items ?? []) {
    if (item.link) routes.push(item.link.split('#')[0]!);
    collectRoutes(item.items, routes);
  }
}

/** Every route in the sidebar, first appearance first: the reading order of the docs. */
function sidebarOrder(docsRoot: string): Map<string, number> {
  const sidebar = buildSidebar(docsRoot) as Record<string, readonly SidebarItem[]>;
  const routes: string[] = [];
  // The guide sidebar first, so pages it shares with others take its order.
  collectRoutes(sidebar['/fundamentals/'], routes);
  for (const items of Object.values(sidebar)) collectRoutes(items, routes);
  const rank = new Map<string, number>();
  for (const route of routes) if (!rank.has(route)) rank.set(route, rank.size);
  return rank;
}

/** Routes of the guide sidebar's groups named in {@link FULL_GROUPS}, in sidebar order. */
function fullRoutes(docsRoot: string): string[] {
  const sidebar = buildSidebar(docsRoot) as Record<string, readonly SidebarItem[]>;
  const guide = sidebar['/fundamentals/'] ?? [];
  const routes: string[] = [];
  for (const name of FULL_GROUPS) collectRoutes(guide.find((g) => g.text === name)?.items, routes);
  return [...new Set(routes)];
}

/** Rough token count: about four characters per token for English prose and code. */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

export interface LlmsOptions {
  /** `apps/docs`. */
  readonly docsRoot: string;
  /** The repository root (example sources live in `examples/`). */
  readonly repoRoot: string;
  /** Site base, e.g. `/holochart/`. */
  readonly base: string;
  /** Site origin, e.g. `https://mk7s.dev`. */
  readonly origin: string;
}

export interface ExampleInfo {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly docs: readonly string[];
}

export interface DocsPage {
  /** Path of the `.md` output relative to the site root, e.g. `fundamentals/shapes-images.md`. */
  readonly output: string;
  /** Route without base, e.g. `/fundamentals/shapes-images` or `/charts/`. */
  readonly route: string;
  /** Source file relative to `docsRoot`. */
  readonly source: string;
  readonly title: string;
  readonly description: string;
  readonly status: string | undefined;
  /** The version the page's feature first ships in. */
  readonly since: string | undefined;
  readonly body: string;
}

export interface LlmsResult {
  /** Output path (relative to the site root) → contents. */
  readonly files: Map<string, string>;
  readonly pages: readonly DocsPage[];
  readonly fullTokens: number;
  /** Routes (with base) of the pages in `llms-full.txt`. */
  readonly fullRoutes: readonly string[];
  /** Component tags left in a converted page, by output path (should be empty). */
  readonly leftovers: Map<string, string[]>;
}

// ---------------------------------------------------------------------------------------------
// Front matter and discovery

/** The top-level `key: value` pairs of a page's front matter, and the body after it. */
export function splitFrontMatter(text: string): { data: Record<string, string>; body: string } {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(text);
  if (!match) return { data: {}, body: text };
  const data: Record<string, string> = {};
  for (const line of match[1]!.split(/\r?\n/)) {
    const pair = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(line);
    if (!pair) continue;
    let value = pair[2]!.trim();
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1).replace(/''/g, "'");
    data[pair[1]!] = value;
  }
  return { data, body: text.slice(match[0].length) };
}

const SKIP_DIRS = new Set(['node_modules', '.vitepress', 'public', 'scripts']);

function walk(dir: string, rel = ''): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir).sort()) {
    if (name.startsWith('.') || SKIP_DIRS.has(name)) continue;
    const full = path.join(dir, name);
    const relPath = rel ? `${rel}/${name}` : name;
    if (statSync(full).isDirectory()) out.push(...walk(full, relPath));
    else if (name.endsWith('.md')) out.push(relPath);
  }
  return out;
}

/** Site path of a source page: VitePress rewrites, then `index`, then `.md` → route. */
export function routeOf(source: string): string {
  const rewritten = source.replace(/^reference\/attributes\/([^/]+)$/, 'reference/$1');
  const withoutExt = rewritten.replace(/\.md$/, '');
  if (withoutExt === 'index') return '/';
  if (withoutExt.endsWith('/index')) return `/${withoutExt.slice(0, -'index'.length)}`;
  return `/${withoutExt}`;
}

function outputOf(route: string): string {
  if (route.endsWith('/')) return `${route.slice(1)}index.md`;
  return `${route.slice(1)}.md`;
}

/** Every docs page that VitePress builds from a file (dynamic `[param]` routes excluded). */
export function readPages(docsRoot: string): DocsPage[] {
  return walk(docsRoot)
    .filter((rel) => {
      const name = path.basename(rel);
      return !NOTES.includes(rel) && !name.startsWith('_') && !rel.includes('[');
    })
    .map((source) => {
      const { data, body } = splitFrontMatter(readFileSync(path.join(docsRoot, source), 'utf8'));
      const route = routeOf(source);
      const heading = /^#\s+(.+)$/m.exec(body)?.[1]?.trim();
      return {
        output: outputOf(route),
        route,
        source,
        title: data['title'] || heading || route,
        description: data['description'] ?? '',
        status: data['status'],
        since: data['since'],
        body,
      };
    });
}

/** Gallery examples from the generated manifest (empty when it has not been generated). */
export function readExamples(docsRoot: string): Map<string, ExampleInfo> {
  const file = path.join(docsRoot, 'public/gallery/manifest.json');
  const map = new Map<string, ExampleInfo>();
  if (!existsSync(file)) return map;
  const manifest = JSON.parse(readFileSync(file, 'utf8')) as {
    examples: { id: string; title: string; description?: string; docs?: string[] }[];
  };
  for (const e of manifest.examples) {
    map.set(e.id, {
      id: e.id,
      title: e.title,
      description: e.description ?? '',
      docs: e.docs ?? [],
    });
  }
  return map;
}

// ---------------------------------------------------------------------------------------------
// Conversion

export interface ConvertContext {
  readonly options: LlmsOptions;
  readonly page: Pick<DocsPage, 'route' | 'source'>;
  readonly examples: ReadonlyMap<string, ExampleInfo>;
  /** `page`: inline example sources. `full`: one line per example, to save tokens. */
  readonly mode: 'page' | 'full';
}

function siteUrl(options: LlmsOptions, sitePath: string): string {
  return `${options.origin}${options.base}${sitePath.replace(/^\/+/, '')}`;
}

/** The `.md` URL for a site route (keeps `#anchor`); asset links keep their extension. */
export function markdownUrl(options: LlmsOptions, target: string): string {
  const [pathPart = '', hash] = target.split('#', 2);
  const anchor = hash === undefined ? '' : `#${hash}`;
  if (/\.[a-z0-9]+$/i.test(pathPart) && !pathPart.endsWith('.md'))
    return `${siteUrl(options, pathPart)}${anchor}`;
  const route = pathPart.replace(/\.md$/, '').replace(/\/index$/, '/');
  const out =
    route === '' || route === '/'
      ? 'index.md'
      : outputOf(route.startsWith('/') ? route : `/${route}`);
  return `${siteUrl(options, out)}${anchor}`;
}

function resolveLink(ctx: ConvertContext, href: string): string {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href) || href.startsWith('#') || href.startsWith('//'))
    return href;
  if (href.startsWith('/')) return markdownUrl(ctx.options, href);
  // Relative to the page's directory.
  const dir = ctx.page.route.endsWith('/')
    ? ctx.page.route
    : ctx.page.route.slice(0, ctx.page.route.lastIndexOf('/') + 1);
  const joined = path.posix.normalize(path.posix.join(dir, href));
  return markdownUrl(ctx.options, joined);
}

function attr(tag: string, name: string): string | undefined {
  return new RegExp(`(?:^|\\s):?${name}="([^"]*)"`).exec(tag)?.[1];
}

function exampleUrl(ctx: ConvertContext, id: string): string {
  return siteUrl(ctx.options, `gallery/example/${id}`);
}

function exampleSource(ctx: ConvertContext, id: string): string | undefined {
  const file = path.join(ctx.options.repoRoot, 'examples', `${id}.ts`);
  if (!existsSync(file)) return undefined;
  return readFileSync(file, 'utf8').trimEnd();
}

function renderExample(ctx: ConvertContext, id: string): string {
  const info = ctx.examples.get(id);
  const title = info?.title ?? id;
  const description = info?.description ? ` ${info.description}` : '';
  const head = `**Example: ${title}.**${description} Live example: ${exampleUrl(ctx, id)}`;
  if (ctx.mode === 'full') return head;
  const source = exampleSource(ctx, id);
  if (source === undefined) return head;
  const lines = source.split('\n').length;
  if (lines > MAX_INLINE_SOURCE_LINES) {
    return `${head}\nSource (${lines} lines): https://github.com/holochart/holochart/blob/main/examples/${id}.ts`;
  }
  const helpers = /from '\.\.\/_lib\//.test(source)
    ? '\nIt imports data helpers from the repository (`examples/_lib`); the live example page links a standalone version.'
    : '';
  return `${head}${helpers}\n\n\`\`\`ts\n${source}\n\`\`\``;
}

function renderVariations(ctx: ConvertContext): string {
  const route = ctx.page.route.replace(/\/$/, '');
  const list = [...ctx.examples.values()].filter((e) =>
    e.docs.some((d) => d.replace(/\/$/, '') === route),
  );
  if (list.length === 0) return '';
  return list
    .map(
      (e) => `- [${e.title}](${exampleUrl(ctx, e.id)})${e.description ? `: ${e.description}` : ''}`,
    )
    .join('\n');
}

const CONTAINER_LABELS: Record<string, string> = {
  tip: 'Tip',
  info: 'Note',
  note: 'Note',
  warning: 'Warning',
  danger: 'Warning',
  details: 'Details',
};

/** Convert one stretch of Markdown that holds no code fence. */
function convertProse(text: string, ctx: ConvertContext): string {
  let out = text;
  // Script and style blocks, HTML comments (includes are resolved before this).
  out = out.replace(/<script\b[^>]*>[\s\S]*?<\/script>\s*/g, '');
  out = out.replace(/<style\b[^>]*>[\s\S]*?<\/style>\s*/g, '');
  out = out.replace(/<!--[\s\S]*?-->/g, '');

  // Components with a meaning.
  out = out.replace(/<Example\b([^>]*?)\/>/g, (_m, attrs: string) => {
    const id = attr(attrs, 'id');
    return id ? renderExample(ctx, id) : '';
  });
  out = out.replace(
    /<ExampleLink\b([^>]*?)(?:\/>|>([\s\S]*?)<\/ExampleLink>)/g,
    (_m, attrs: string, inner?: string) => {
      const id = attr(attrs, 'id');
      if (!id) return inner ?? '';
      const text = inner?.trim() || ctx.examples.get(id)?.title || id;
      return `[${text}](${exampleUrl(ctx, id)})`;
    },
  );
  out = out.replace(/<ChartVariations\b[^>]*\/>/g, () => renderVariations(ctx));
  out = out.replace(
    /<InstallStatus\b[^>]*\/>/g,
    `Install: ${markdownUrl(ctx.options, '/getting-started/installation')}`,
  );
  out = out.replace(
    /<NotebookLinks\b[^>]*\/>/g,
    `Notebooks: ${markdownUrl(ctx.options, '/python/notebooks/')}`,
  );

  out = out.replace(/<Since\b([^>]*?)\/>/g, (_m, attrs: string) => {
    const label = sinceLabel(attr(attrs, 'version') ?? '');
    if (!label) return '';
    return /(?:^|\s)inline\b/.test(attrs) ? `(${label.replace(/\.$/, '')})` : `*${label}*`;
  });

  // Every other component: drop self-closing ones, unwrap paired ones.
  out = out.replace(/<([A-Z][A-Za-z0-9]*)\b[^>]*\/>/g, '');
  out = out.replace(/<\/?([A-Z][A-Za-z0-9]*)\b[^>]*>/g, '');

  // Layout-only HTML: unwrap.
  out = out.replace(
    /<\/?(div|section|article|aside|span|figure|figcaption|main|nav|header|footer)\b[^>]*>/g,
    '',
  );
  // Simple anchors.
  out = out.replace(
    /<a\s+[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g,
    (_m, href: string, label: string) =>
      `[${label.replace(/<[^>]+>/g, '').trim()}](${resolveLink(ctx, href)})`,
  );

  // Markdown links and images: [text](target "title").
  out = out.replace(
    /(!?\[[^\]]*\]\()([^)\s]+)((?:\s+"[^"]*")?\))/g,
    (_m, open: string, href: string, close: string) => {
      if (open.startsWith('!') && href.startsWith('/'))
        return `${open}${siteUrl(ctx.options, href)}${close}`;
      return `${open}${resolveLink(ctx, href)}${close}`;
    },
  );

  // VitePress containers → blockquotes; code groups unwrap.
  const lines = out.split('\n');
  const result: string[] = [];
  let quote = false;
  for (const line of lines) {
    const open = /^:::\s*([a-z-]+)\s*(.*)$/.exec(line);
    if (open) {
      const kind = open[1]!;
      if (kind === 'code-group') continue;
      const label = CONTAINER_LABELS[kind] ?? kind;
      const title = open[2]!.trim();
      result.push(`> **${title || label}**`, '>');
      quote = true;
      continue;
    }
    if (/^:::\s*$/.test(line)) {
      if (quote) quote = false;
      continue;
    }
    result.push(quote ? (line ? `> ${line}` : '>') : line);
  }
  return result.join('\n');
}

/** Resolve `<!--@include: path-->` relative to the page's source file. */
function resolveIncludes(body: string, docsRoot: string, source: string): string {
  return body.replace(/<!--@include:\s*([^>]+?)\s*-->/g, (match, rel: string) => {
    const file = path.resolve(docsRoot, path.dirname(source), rel);
    if (!existsSync(file)) return '';
    return splitFrontMatter(readFileSync(file, 'utf8')).body;
  });
}

/** Convert a page body, leaving fenced code alone apart from VitePress fence labels. */
export function convertBody(body: string, ctx: ConvertContext): string {
  const resolved = resolveIncludes(body, ctx.options.docsRoot, ctx.page.source);
  const lines = resolved.split('\n');
  const out: string[] = [];
  let prose: string[] = [];
  let fence: string | undefined;
  const flush = (): void => {
    if (prose.length) out.push(convertProse(prose.join('\n'), ctx));
    prose = [];
  };
  for (const line of lines) {
    if (fence === undefined) {
      const open = /^(\s{0,3})(`{3,}|~{3,})(.*)$/.exec(line);
      if (open) {
        flush();
        fence = open[2]!;
        // ```ts [file.ts] {1,3} → ```ts
        const info = open[3]!
          .replace(/\s*\[[^\]]*\]/, '')
          .replace(/\s*\{[^}]*\}/, '')
          .trim();
        out.push(`${open[1]}${fence}${info}`);
        continue;
      }
      // `## Title {#anchor}` → `## Title`: the anchor syntax is VitePress's, not Markdown's.
      prose.push(line.replace(/^(#{1,6}\s.*?)\s*\{#[\w-]+\}\s*$/, '$1'));
    } else {
      out.push(line);
      if (new RegExp(`^\\s{0,3}${fence[0]}{${fence.length},}\\s*$`).test(line)) fence = undefined;
    }
  }
  flush();
  return out
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Component tags left outside code fences. */
export function findLeftovers(markdown: string): string[] {
  const found: string[] = [];
  let fence: string | undefined;
  for (const line of markdown.split('\n')) {
    const marker = /^\s{0,3}(`{3,}|~{3,})/.exec(line)?.[1];
    if (marker) {
      if (fence === undefined) fence = marker;
      else if (marker[0] === fence[0] && marker.length >= fence.length) fence = undefined;
      continue;
    }
    if (fence !== undefined) continue;
    // Inline code spans may mention components.
    const prose = line.replace(/`[^`]*`/g, '');
    for (const m of prose.matchAll(/<\/?([A-Z][A-Za-z0-9]*)\b/g)) found.push(m[1]!);
    if (/^:::/.test(line)) found.push(':::');
  }
  return found;
}

/** A page as standalone Markdown: title, description, source URL, converted body. */
export function pageMarkdown(page: DocsPage, ctx: ConvertContext): string {
  let body = convertBody(page.body, ctx);
  const header: string[] = [];
  if (!/^#\s/.test(body)) header.push(`# ${page.title}`, '');
  else {
    // Keep the page's own H1 first.
    const h1 = /^#\s.*$/m.exec(body)![0];
    header.push(h1, '');
    body = body.replace(h1, '').trim();
  }
  if (page.description) header.push(`> ${page.description}`, '');
  const since = page.since && sinceLabel(page.since);
  if (since) header.push(`*${since}*`, '');
  header.push(`Source: ${siteUrl(ctx.options, page.route)}`, '');
  return `${header.join('\n')}\n${body}\n`;
}

// ---------------------------------------------------------------------------------------------
// llms.txt and llms-full.txt

function linkLine(options: LlmsOptions, page: DocsPage): string {
  const description = page.description ? `: ${page.description}` : '';
  return `- [${page.title}](${siteUrl(options, page.output)})${description}`;
}

/** Pages under a folder, in sidebar order; pages not in the sidebar follow, alphabetically. */
function pagesUnder(
  pages: readonly DocsPage[],
  prefix: string,
  rank: ReadonlyMap<string, number>,
): DocsPage[] {
  const at = (p: DocsPage): number => rank.get(p.route) ?? Number.MAX_SAFE_INTEGER;
  return pages
    .filter((p) => p.source.startsWith(prefix) && p.status !== 'stub')
    .sort((a, b) => at(a) - at(b) || a.source.localeCompare(b.source));
}

const INDEX_SECTIONS: readonly { title: string; prefix: string; optional?: boolean }[] = [
  { title: 'Get started', prefix: 'getting-started/' },
  { title: 'Fundamentals', prefix: 'fundamentals/' },
  { title: 'Chart guides', prefix: 'charts/' },
  { title: 'Python and Jupyter', prefix: 'python/' },
  { title: 'Guides', prefix: 'guides/' },
  { title: 'Customization', prefix: 'customization/' },
  { title: 'Express API', prefix: 'express/' },
  { title: 'Cookbook', prefix: 'cookbook/', optional: true },
  { title: 'Extending Holochart', prefix: 'extending/', optional: true },
];

/** Tells agents that some pages describe features the install command doesn't give them yet. */
function releaseNote(options: LlmsOptions): string {
  const file = path.join(options.docsRoot, '.vitepress/generated/changelog.md');
  const ahead = existsSync(file) ? unpublishedDocs(readFileSync(file, 'utf8')) : undefined;
  if (!ahead) return '';
  return (
    `These docs describe the next release. The published version is ${ahead.published}; pages and ` +
    `sections about features it lacks say which version ships them. Changes since it: ` +
    markdownUrl(options, `/changelog${ahead.anchor}`)
  );
}

function buildIndex(options: LlmsOptions, pages: readonly DocsPage[]): string {
  const curatedFile = path.join(options.docsRoot, '.vitepress/llms-index.md');
  const curated = stripClaimMarkers(readFileSync(curatedFile, 'utf8'))
    .replaceAll('{{site}}', `${options.origin}${options.base}`)
    .replace('{{release}}', releaseNote(options))
    .replace(/\n{3,}/g, '\n\n')
    .trim();
  const rank = sidebarOrder(options.docsRoot);
  const parts = [curated, ''];
  const reference = pages.filter(
    (p) =>
      p.source === 'reference/index.md' ||
      p.source === 'reference/plotly-compat.md' ||
      p.source === 'reference/errors.md',
  );
  for (const section of INDEX_SECTIONS.filter((s) => !s.optional)) {
    const list = pagesUnder(pages, section.prefix, rank);
    if (!list.length) continue;
    parts.push(`## ${section.title}`, '', ...list.map((p) => linkLine(options, p)), '');
  }
  if (reference.length) {
    parts.push('## Reference', '', ...reference.map((p) => linkLine(options, p)));
    parts.push(
      `- [Attribute schema (Plotly dialect, large)](${siteUrl(options, 'plot-schema.json')}): every trace, layout and config attribute with types, enums and defaults`,
      '',
    );
  }
  parts.push('## Optional', '');
  for (const section of INDEX_SECTIONS.filter((s) => s.optional)) {
    parts.push(...pagesUnder(pages, section.prefix, rank).map((p) => linkLine(options, p)));
  }
  parts.push(
    `- [Gallery examples as JSON (large)](${siteUrl(options, 'examples.json')}): every example's title, description, tags, trace types, thumbnail and, for most, its figure`,
    `- [Everything above as one file](${siteUrl(options, 'llms-full.txt')}): the get-started pages, fundamentals and guides concatenated`,
    '',
  );
  return `${parts.join('\n').trim()}\n`;
}

/** Build every agent-facing file from the docs sources. */
export function buildLlms(options: LlmsOptions): LlmsResult {
  const pages = readPages(options.docsRoot);
  const examples = readExamples(options.docsRoot);
  const files = new Map<string, string>();
  const leftovers = new Map<string, string[]>();
  for (const page of pages) {
    const md = pageMarkdown(page, { options, page, examples, mode: 'page' });
    files.set(page.output, md);
    const left = findLeftovers(md);
    if (left.length) leftovers.set(page.output, left);
  }

  files.set('llms.txt', buildIndex(options, pages));
  // Agent skill and editor rules (V3-AG10), from the same sources.
  for (const [file, text] of buildAgentRules(
    options.docsRoot,
    `${options.origin}${options.base}`,
  )) {
    files.set(`agents/${file}`, text);
  }

  const byRoute = new Map(pages.map((p) => [p.route, p]));
  const header = [
    '# Holochart documentation: get started, fundamentals, guides',
    '',
    `> Generated from ${options.origin}${options.base}, in the order of the docs sidebar. Chart guides, the attribute reference and the API reference are not included; ${siteUrl(options, 'llms.txt')} links every page as Markdown.`,
    '',
  ].join('\n');
  const order = fullRoutes(options.docsRoot).filter((route) => {
    const page = byRoute.get(route);
    return page !== undefined && page.status !== 'stub';
  });
  const markdown = new Map(
    order.map((route) => {
      const page = byRoute.get(route)!;
      return [route, `---\n\n${pageMarkdown(page, { options, page, examples, mode: 'full' })}`];
    }),
  );
  const chosen = new Set<string>();
  let tokens = estimateTokens(header);
  const priority = [...FULL_PRIORITY.filter((r) => markdown.has(r)), ...order];
  for (const route of priority) {
    if (chosen.has(route)) continue;
    const cost = estimateTokens(markdown.get(route)!);
    if (tokens + cost > FULL_TOKEN_BUDGET - FULL_MARGIN) continue;
    chosen.add(route);
    tokens += cost;
  }
  const included = order.filter((r) => chosen.has(r)).map((r) => markdown.get(r)!);
  const omitted = order.filter((r) => !chosen.has(r)).map((r) => byRoute.get(r)!);
  const tail = omitted.length
    ? [
        '---',
        '',
        '## Pages left out to stay within the size budget',
        '',
        ...omitted.map((p) => linkLine(options, p)),
      ].join('\n')
    : '';
  const full = `${[header, ...included, tail].filter(Boolean).join('\n').trim()}\n`;
  files.set('llms-full.txt', full);
  return {
    files,
    pages,
    fullTokens: estimateTokens(full),
    fullRoutes: included.map((md) => /^Source: \S+?\/\/[^/]+(\S*)$/m.exec(md)?.[1] ?? ''),
    leftovers,
  };
}
