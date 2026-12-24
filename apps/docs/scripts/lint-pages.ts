/**
 * Docs page lint (plan E19.4), run in CI: `pnpm --filter @mk7s/holochart-docs lint:pages`.
 *
 * Every page:
 * - has frontmatter with `title` and `status: stub | draft | complete`; stubs name a `milestone`,
 *   and `reviewed`, when present, is a past day.
 * - only embeds examples that exist (`<Example id="…" />` → `examples/<id>.ts`).
 * - only marks features with versions that exist or are still to come (`since: 0.1.0-alpha.1` in
 *   frontmatter for a page, `<Since version="0.1.0-alpha.1" />` under a heading for a section).
 * - pins the versions of `.vitepress/release-state.ts` in install commands and CDN URLs
 *   (`gen-versions.ts` corrects them; it also covers the README and other files outside the docs).
 * - never embeds an internal example (`_dev/…`, `_spikes/…`): those are fixtures of the test
 *   suites, kept out of the published docs and the gallery.
 *
 * Chart pages (`charts/<family>/<chart>.md`):
 * - name the trace type they document in `chart:`.
 * - when `status: complete`: have every required H2 section of `charts/_template.md` in order
 *   ("3D-native options" is optional), at least 5 unique live or linked examples, with 4 under
 *   "Variations" (5 for launch-featured pages), and link to the attribute reference `/reference/<chart>`.
 *   Draft and stub chart pages only get warnings for these, so work in progress can merge.
 *
 * Exits with 1 on errors. `--strict` turns warnings into errors. `--root <dir>` lints another docs
 * directory (used to test the linter itself).
 */
import { existsSync, readFileSync } from 'node:fs';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { DefaultTheme } from 'vitepress';
import { compareVersionsDesc, parseVersion } from '../.vitepress/versions.ts';
import { stalePins } from './gen-versions.ts';
import { buildSidebar, nav } from '../.vitepress/sidebar.ts';
import { NOTES } from '../.vitepress/notes.ts';
import { reviewedDate } from '../.vitepress/reviewed.ts';

const DOCS_ROOT = fileURLToPath(new URL('..', import.meta.url));
const EXAMPLES_DIR = path.resolve(DOCS_ROOT, '../../examples');

/** H2 sections of a chart page, in order (plan E19.4). */
export const CHART_SECTIONS = [
  'Overview',
  'Minimal example',
  'Data format',
  'Variations',
  'Styling',
  'Interactivity',
  '3D-native options',
  'Performance notes',
  'Accessibility notes',
  'Attribute reference',
  'Related charts',
  'Plotly migration notes',
] as const;
export const OPTIONAL_SECTIONS: ReadonlySet<string> = new Set(['3D-native options']);
export const MIN_EXAMPLES = 5;
export const MIN_VARIATIONS = 4;

const STATUSES = new Set(['stub', 'draft', 'complete']);
/** Generated or non-page directories that are not linted. */
const SKIP_DIRS = new Set(['node_modules', '.vitepress', 'public', 'scripts']);
const SKIP_PATHS = ['reference/api/', 'reference/attributes/'];

export interface Finding {
  file: string;
  level: 'error' | 'warning';
  message: string;
}

export interface Page {
  /** Path relative to the docs root, `/`-separated. */
  file: string;
  frontmatter: Record<string, string>;
  /** Body with frontmatter, fenced code blocks and HTML comments removed. */
  body: string;
}

type NavigationItem = {
  link?: string;
  base?: string;
  component?: string;
  items?: readonly NavigationItem[];
};

/** Match a local VitePress link to a Markdown source path, including rewritten reference pages. */
function navigationTargets(link: string): string[] {
  if (!link.startsWith('/') || link.startsWith('//')) return [];
  const url = new URL(link, 'https://docs.example');
  if (url.origin !== 'https://docs.example') return [];
  let relative: string;
  try {
    relative = decodeURIComponent(url.pathname).replace(/^\//, '');
  } catch {
    return [];
  }
  if (relative.includes('\\') || relative.split('/').includes('..')) return [];
  if (!relative || relative.endsWith('/')) return [`${relative}index.md`];
  const stem = relative.replace(/\.(?:html|md)$/, '');
  const candidates = [`${stem}.md`, `${stem}/index.md`];
  if (/^reference\/[^/]+$/.test(stem)) {
    candidates.push(stem.replace('reference/', 'reference/attributes/') + '.md');
  }
  return candidates;
}

/** Report pages that are explicitly linked by any part of the header or sidebar but still stubs. */
export function lintNavigationStubs(
  root: string,
  header: readonly NavigationItem[],
  sidebar: DefaultTheme.Sidebar,
): Finding[] {
  const links = new Set<string>();
  const visit = (items: readonly NavigationItem[], parentBase = ''): void => {
    for (const { link, base, items: children } of items) {
      const prefix = base || parentBase;
      if (link) links.add(prefix + link);
      if (children) visit(children, prefix);
    }
  };
  visit(header);
  if (Array.isArray(sidebar)) visit(sidebar);
  else {
    for (const group of Object.values(sidebar)) {
      if (Array.isArray(group)) visit(group);
      else visit(group.items, group.base);
    }
  }

  const linkedPages = new Set<string>();
  for (const link of links) {
    const file = navigationTargets(link).find((target) => existsSync(path.join(root, target)));
    if (file) linkedPages.add(file);
  }
  return [...linkedPages].sort().flatMap((file) => {
    const page = parsePage(file, readFileSync(path.join(root, file), 'utf8'));
    return page.frontmatter['status'] === 'stub'
      ? [{ file, level: 'error', message: 'Navigation links to a page marked `stub`.' }]
      : [];
  });
}

/** Check the same links as the CLI, before VitePress compiles a production build. */
export function navigationStubGate(
  root: string,
  header: readonly NavigationItem[],
  sidebar: DefaultTheme.Sidebar,
) {
  return {
    name: 'holochart-navigation-stub-gate',
    apply: 'build' as const,
    config() {
      const findings = lintNavigationStubs(root, header, sidebar);
      if (findings.length) {
        throw new Error(findings.map(({ file, message }) => `${file}: ${message}`).join('\n'));
      }
    },
  };
}

/** Parse flat `key: value` YAML frontmatter (all our pages need). */
export function parsePage(file: string, source: string): Page {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?/.exec(source);
  const frontmatter: Record<string, string> = {};
  for (const line of (fm?.[1] ?? '').split(/\r?\n/)) {
    const m = /^([\w-]+):\s*(.*)$/.exec(line);
    if (m) frontmatter[m[1] as string] = (m[2] as string).trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  const body = source
    .slice(fm ? fm[0].length : 0)
    .replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1\s*$/gm, '')
    .replace(/<!--[\s\S]*?-->/g, '');
  return { file, frontmatter, body };
}

/** Example ids embedded with `<Example id="…" />`. */
export function exampleIds(body: string): string[] {
  return [...body.matchAll(/<(?:Example|ExampleLink)\b[^>]*?\bid=(["'])(.+?)\1/g)].map(
    (m) => m[2] as string,
  );
}

/**
 * Internal examples: ids whose first segment starts with `_` (`_dev/…`, `_spikes/…`). The same
 * rule keeps them out of the gallery (`isInternalExample` in `tools/gallery-gen/src/manifest.ts`).
 */
export function isInternalExample(id: string): boolean {
  return id.startsWith('_');
}

/** H2 sections as `[title, content]`, in order. */
export function sections(body: string): [string, string][] {
  const parts = body.split(/^##\s+(.+?)\s*#*\s*$/m);
  const out: [string, string][] = [];
  for (let i = 1; i < parts.length; i += 2) out.push([parts[i] as string, parts[i + 1] ?? '']);
  return out;
}

export function isChartPage(file: string): boolean {
  return /^charts\/.+\.md$/.test(file) && !/(^|\/)(index|_[^/]*)\.md$/.test(file);
}

/** Versions a page says something ships in: `since` in frontmatter and `<Since version="…" />`. */
export function sinceVersions(page: Page): string[] {
  const inline = [...page.body.matchAll(/<Since\b([^>]*)>/g)].map(
    (m) => /(?:^|\s)version=(["'])(.*?)\1/.exec(m[1] as string)?.[2] ?? '',
  );
  const whole = page.frontmatter['since'];
  return whole === undefined ? inline : [whole, ...inline];
}

/** Released versions (from a package's `CHANGELOG.md`) and the version the package is at. */
export interface KnownVersions {
  released: readonly string[];
  current: string;
}

function readVersions(): KnownVersions {
  const dir = path.resolve(DOCS_ROOT, '../../packages/holochart');
  const { version } = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')) as {
    version: string;
  };
  const changelog = readFileSync(path.join(dir, 'CHANGELOG.md'), 'utf8');
  return {
    current: version,
    released: [...changelog.matchAll(/^## (\S+)\s*$/gm)].map((m) => m[1] as string),
  };
}

/** `since` versions that were neither released nor can still be: typos and skipped versions. */
export function lintSince(page: Page, versions: KnownVersions): Finding[] {
  return sinceVersions(page)
    .filter(
      (v) =>
        !versions.released.includes(v) &&
        !(parseVersion(v) && compareVersionsDesc(v, versions.current) < 0),
    )
    .map((v) => ({
      file: page.file,
      level: 'error',
      message: `\`since\` version "${v}" is neither released nor later than ${versions.current}.`,
    }));
}

/** Lint one page. `knownExamples` is the set of existing example ids. */
export function lintPage(page: Page, knownExamples: ReadonlySet<string>): Finding[] {
  const findings: Finding[] = [];
  const add = (level: Finding['level'], message: string): void => {
    findings.push({ file: page.file, level, message });
  };
  const fm = page.frontmatter;
  const status = fm['status'];
  const isTemplate = path.basename(page.file).startsWith('_');

  if (!fm['title']) add('error', 'frontmatter is missing `title`.');
  if (!status || !STATUSES.has(status)) {
    add('error', 'frontmatter `status` must be `stub`, `draft` or `complete`.');
  }
  if (status === 'stub' && !/^M\d+$/.test(fm['milestone'] ?? '')) {
    add('error', 'stub pages need `milestone: M<n>` (the milestone in which content lands).');
  }

  if (fm['reviewed'] !== undefined) {
    const day = reviewedDate(fm['reviewed']);
    // A day of slack: the date is the writer's, the clock is UTC.
    if (!day || Date.parse(day) > Date.now() + 86_400_000)
      add('error', '`reviewed` must be the past day (YYYY-MM-DD) the facts were last checked.');
  }

  const ids = [...new Set(exampleIds(page.body))];
  for (const id of ids) {
    if (isInternalExample(id)) {
      add(
        'error',
        `<Example id="${id}">: internal example embedded in a public page; embed a public example.`,
      );
    } else if (!knownExamples.has(id)) {
      add('error', `<Example id="${id}"> does not exist in examples/.`);
    }
  }

  if (!isChartPage(page.file) && !(isTemplate && page.file.startsWith('charts/'))) {
    return findings;
  }

  if (!fm['chart']) add('error', 'chart pages need `chart: <trace type>` in frontmatter.');
  // Structural rules are errors for complete pages and for the template itself (so the template
  // and this linter can't drift apart); drafts only get warnings.
  const level: Finding['level'] = status === 'complete' || isTemplate ? 'error' : 'warning';

  const found = sections(page.body);
  const titles = found.map(([t]) => t);
  const required = CHART_SECTIONS.filter((s) => !OPTIONAL_SECTIONS.has(s));
  const missing = required.filter((s) => !titles.includes(s));
  if (missing.length > 0) add(level, `missing sections: ${missing.join(', ')}.`);
  const order = titles.filter((t) => (CHART_SECTIONS as readonly string[]).includes(t));
  const expected = CHART_SECTIONS.filter((s) => order.includes(s));
  if (order.join('|') !== expected.join('|')) {
    add(level, `sections are out of order; expected: ${expected.join(' → ')}.`);
  }
  const unknown = titles.filter((t) => !(CHART_SECTIONS as readonly string[]).includes(t));
  if (unknown.length > 0) {
    add('warning', `extra H2 sections (use H3 inside a template section): ${unknown.join(', ')}.`);
  }

  if (isTemplate) return findings;
  if (/<ChartOverview\b/.test(page.body)) {
    const liveCount = [...page.body.matchAll(/<Example\b/g)].length;
    if (liveCount !== 1) add(level, `compact guides need one live Example; found ${liveCount}.`);
    if (!/<ChartVariations\b/.test(page.body))
      add(level, 'compact guides need a ChartVariations grid.');
  }

  if (ids.length < MIN_EXAMPLES) {
    add(level, `has ${ids.length} complete examples; chart pages need at least ${MIN_EXAMPLES}.`);
  }
  const variations = found.find(([t]) => t === 'Variations')?.[1] ?? '';
  const variationCount = [...new Set(exampleIds(variations))].length;
  const requiredVariations = fm['launch-featured'] === 'true' ? 5 : MIN_VARIATIONS;
  if (variationCount < requiredVariations) {
    add(
      level,
      `"Variations" has ${variationCount} examples; it needs at least ${requiredVariations}.`,
    );
  }
  const refSection = found.find(([t]) => t === 'Attribute reference')?.[1] ?? '';
  if (fm['chart'] && !refSection.includes(`/reference/${fm['chart']}`)) {
    add(level, `"Attribute reference" must link to /reference/${fm['chart']}.`);
  }
  return findings;
}

async function listFiles(root: string, rel = ''): Promise<string[]> {
  const out: string[] = [];
  for (const e of await readdir(path.join(root, rel), { withFileTypes: true })) {
    const child = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) {
      if (SKIP_DIRS.has(e.name) || e.name.startsWith('.')) continue;
      if (SKIP_PATHS.some((p) => `${child}/`.startsWith(p))) continue;
      out.push(...(await listFiles(root, child)));
    } else {
      out.push(child);
    }
  }
  return out.sort();
}

/** Example ids with the rules of `examples/index.ts`. */
async function knownExampleIds(dir: string): Promise<Set<string>> {
  const files = await listFiles(dir);
  return new Set(
    files
      .filter(
        (f) =>
          f.endsWith('.ts') && !f.endsWith('.d.ts') && !f.startsWith('_lib/') && f !== 'index.ts',
      )
      .map((f) => f.replace(/\.ts$/, '')),
  );
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { root: { type: 'string' }, strict: { type: 'boolean', default: false } },
  });
  const root = values.root ? path.resolve(values.root) : DOCS_ROOT;
  const known = await knownExampleIds(EXAMPLES_DIR);
  const files = (await listFiles(root)).filter((f) => f.endsWith('.md') && !NOTES.includes(f));

  const findings: Finding[] = lintNavigationStubs(root, nav, buildSidebar(root));
  const versions = readVersions();
  const counts: Record<string, number> = {};
  let chartPages = 0;
  for (const file of files) {
    const page = parsePage(file, await readFile(path.join(root, file), 'utf8'));
    const status = page.frontmatter['status'] ?? 'unknown';
    counts[status] = (counts[status] ?? 0) + 1;
    if (isChartPage(file)) chartPages++;
    findings.push(...lintPage(page, known), ...lintSince(page, versions));
  }

  if (!values.root) {
    for (const pin of await stalePins()) {
      findings.push({
        file: pin.file,
        level: 'error',
        message:
          `line ${pin.line} pins ${pin.found}, but release-state.ts has ${pin.expected}; run ` +
          '`pnpm --filter @mk7s/holochart-docs gen:release`.',
      });
    }
  }

  const strict = values.strict === true;
  for (const f of findings) {
    const level = strict ? 'error' : f.level;
    console.log(`${level === 'error' ? 'error' : 'warn '}  ${f.file}: ${f.message}`);
  }
  const errors = findings.filter((f) => strict || f.level === 'error').length;
  const summary = Object.entries(counts)
    .map(([s, n]) => `${n} ${s}`)
    .join(', ');
  console.log(
    `\n${files.length} pages (${summary}); ${chartPages} chart pages; ` +
      `${errors} errors, ${findings.length - errors} warnings.`,
  );
  if (errors > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
