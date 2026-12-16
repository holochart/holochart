import path from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  buildLlms,
  convertBody,
  findLeftovers,
  FULL_PRIORITY,
  FULL_TOKEN_BUDGET,
  markdownUrl,
  routeOf,
  type ConvertContext,
  type ExampleInfo,
} from '../../apps/docs/.vitepress/llms.ts';

const docsRoot = path.resolve('apps/docs');
const options = {
  docsRoot,
  repoRoot: path.resolve('.'),
  base: '/holochart/',
  origin: 'https://mk7s.dev',
};
const examples = new Map<string, ExampleInfo>([
  [
    'line/basic',
    {
      id: 'line/basic',
      title: 'Line: basic time series',
      description: 'A year of daily values.',
      docs: ['/charts/basic/line'],
    },
  ],
]);
const ctx = (mode: ConvertContext['mode'] = 'page'): ConvertContext => ({
  options,
  page: { route: '/fundamentals/traces', source: 'fundamentals/traces.md' },
  examples,
  mode,
});

describe('V3-AG1 page conversion', () => {
  it('maps sources to routes and .md URLs', () => {
    expect(routeOf('index.md')).toBe('/');
    expect(routeOf('charts/index.md')).toBe('/charts/');
    expect(routeOf('reference/attributes/scatter.md')).toBe('/reference/scatter');
    expect(markdownUrl(options, '/charts/')).toBe('https://mk7s.dev/holochart/charts/index.md');
    expect(markdownUrl(options, '/fundamentals/traces#types')).toBe(
      'https://mk7s.dev/holochart/fundamentals/traces.md#types',
    );
    expect(markdownUrl(options, '/plot-schema.json')).toBe(
      'https://mk7s.dev/holochart/plot-schema.json',
    );
  });

  it('turns components, containers and links into Markdown, and leaves code alone', () => {
    const body = [
      '<script setup>',
      "import X from './x.vue';",
      '</script>',
      '',
      'See [scatter](/charts/basic/scatter) and [the next page](./data-formats#arrays).',
      '',
      '<Example id="line/basic" :height="400" />',
      '',
      '<ExampleLink id="line/basic" />',
      '',
      '::: tip Pin the version',
      'APIs change between 0.x releases.',
      ':::',
      '',
      '<div class="hc-card">',
      '<ChartOverview />',
      '</div>',
      '',
      '```ts [main.ts]',
      '<Example id="not/converted" />',
      '```',
    ].join('\n');
    const out = convertBody(body, ctx('full'));
    expect(out).not.toContain('<script');
    expect(out).toContain('[scatter](https://mk7s.dev/holochart/charts/basic/scatter.md)');
    expect(out).toContain(
      '[the next page](https://mk7s.dev/holochart/fundamentals/data-formats.md#arrays)',
    );
    expect(out).toContain(
      '**Example: Line: basic time series.** A year of daily values. Live example: https://mk7s.dev/holochart/gallery/example/line/basic',
    );
    expect(out).toContain(
      '[Line: basic time series](https://mk7s.dev/holochart/gallery/example/line/basic)',
    );
    expect(out).toContain('> **Pin the version**\n>\n> APIs change between 0.x releases.');
    expect(out).toContain('```ts\n<Example id="not/converted" />\n```');
    expect(findLeftovers(out)).toEqual([]);
  });

  it('inlines an example’s source on its page', () => {
    const out = convertBody('<Example id="line/basic" />', ctx('page'));
    expect(out).toContain('```ts\nimport { createChart }');
    expect(out).toContain('examples/_lib');
  });
});

describe('V3-AG1 generated files from the real docs', () => {
  const result = buildLlms(options);

  it('converts every page with no component left over', () => {
    expect(result.pages.length).toBeGreaterThan(100);
    expect(Object.fromEntries(result.leftovers)).toEqual({});
    for (const page of result.pages) {
      expect(result.files.get(page.output), page.output).toMatch(/^# .+\n/);
    }
  });

  it('keeps llms-full.txt within its budget with the core pages in it', () => {
    expect(result.fullTokens).toBeLessThanOrEqual(FULL_TOKEN_BUDGET);
    const core = FULL_PRIORITY.slice(0, 12).map((r) => `/holochart${r}`);
    expect(result.fullRoutes).toEqual(expect.arrayContaining(core));
  });

  it('starts llms.txt with the curated index and links pages as Markdown', () => {
    const index = result.files.get('llms.txt')!;
    expect(index.startsWith('# Holochart\n\n> ')).toBe(true);
    expect(index).toContain('## Fundamentals');
    expect(index).toContain('(https://mk7s.dev/holochart/fundamentals/traces.md)');
    expect(index).not.toContain('{{site}}');
  });
});

describe('heading anchors', () => {
  it('drops VitePress {#id} anchors from headings', () => {
    const page = { route: 'x', source: 'x.md', title: 'X', description: '' };
    const ctx = { options, page, examples: new Map() } as unknown as ConvertContext;
    expect(convertBody('### `deprecated` {#deprecated}\n\ntext', ctx)).toBe(
      '### `deprecated`\n\ntext',
    );
  });
});
