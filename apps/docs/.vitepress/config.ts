/**
 * VitePress config for https://mk7s.dev/holochart (plan E19.1).
 *
 * - `base` is `/holochart/` (override with HOLOCHART_DOCS_BASE, e.g. `/holochart/v1/` for a
 *   versioned build or `/` for a PR preview on its own host). Links in Markdown and theme config
 *   are base-relative; never hardcode the base.
 * - Workspace packages resolve to their TypeScript sources through the `source` export condition
 *   (ADR-013), like the sandbox, so live examples need no package build.
 * - Generated sections (attribute reference, API reference) are produced by `pnpm run gen`, which
 *   runs automatically before `dev` and `build`.
 */
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig, type MarkdownOptions } from 'vitepress';
import { cpuSdfPlugin } from '../../../scripts/build/cpu-sdf.ts';
import { navigationStubGate } from '../scripts/lint-pages.ts';
import { holochartCodeTheme } from './code-theme.ts';
import { buildLlms, FULL_TOKEN_BUDGET } from './llms.ts';
import { exampleSourcesPlugin } from './plugins/example-sources.ts';
import { openParquetAssets } from './plugins/open-parquet-assets.ts';
import { optionalGlobeEffect } from './plugins/optional-globe-effect.ts';
import { buildSidebar, nav } from './sidebar.ts';
import { canonicalUrl } from './site-seo.ts';
import { searchAccessibilityPlugin } from './plugins/search-accessibility.ts';
import { sidebarAccessibilityPlugin } from './plugins/sidebar-accessibility.ts';
import { viewerAssets } from './plugins/viewer-assets.ts';
import { NOTES } from './notes.ts';

const DOCS_ROOT = fileURLToPath(new URL('..', import.meta.url));
const REPO_ROOT = path.resolve(DOCS_ROOT, '../..');
const sidebar = buildSidebar(DOCS_ROOT);

function normalizeBase(b: string): string {
  return `/${b.replace(/^\/+|\/+$/g, '')}/`.replace(/^\/\/$/, '/');
}

const base = normalizeBase(process.env['HOLOCHART_DOCS_BASE'] ?? '/holochart/');
const parquet = openParquetAssets(base, path.join(DOCS_ROOT, '.vitepress/cache/open-data'));
const viewer = viewerAssets(
  path.join(REPO_ROOT, 'packages/holochart/dist'),
  path.join(DOCS_ROOT, 'public'),
  base,
);
const SITE_ORIGIN = 'https://mk7s.dev';
/**
 * Target of the "Open in sandbox" links on examples; empty hides them. Without
 * `HOLOCHART_SANDBOX_URL`, `vitepress dev` links the local dev sandbox and builds hide the links:
 * the sandbox is not deployed, so a built site must never point at localhost.
 */
function sandboxUrl(command: 'build' | 'serve'): string {
  const configured = process.env['HOLOCHART_SANDBOX_URL'];
  if (command === 'serve') return configured ?? 'http://localhost:5173/';
  if (!configured) return '';
  const url = new URL(configured);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    /(?:^|\.)localhost\.?$|^127\.|^\[::1\]$/i.test(url.hostname)
  ) {
    throw new Error('HOLOCHART_SANDBOX_URL must be a non-loopback HTTPS URL in a docs build.');
  }
  return url.href;
}
const repoUrl = 'https://github.com/holochart/holochart';

const markdown: MarkdownOptions = {
  // The site is always dark (`appearance: 'force-dark'`); the light theme is never shown.
  theme: { light: 'github-light', dark: holochartCodeTheme },
};

/**
 * Cloudflare Pages `_headers` for the deployed site. The deploy step places the build output under
 * a `holochart/` folder, so this file must be moved to the root of the uploaded directory (see
 * README). Rules are prefixed with `base` so they match the proxied, path-preserving URLs.
 * Hashed assets are immutable; everything else (HTML, plot-schema.json, logo) revalidates.
 */
function cloudflareHeaders(): string {
  return [
    `${base}*`,
    '  Cache-Control: public, max-age=0, must-revalidate',
    '  X-Content-Type-Options: nosniff',
    '  Referrer-Policy: strict-origin-when-cross-origin',
    `${base}assets/*`,
    '  ! Cache-Control',
    '  Cache-Control: public, max-age=31536000, immutable',
    `${base}viewer-assets/*`,
    '  Access-Control-Allow-Origin: *',
    '',
  ].join('\n');
}

/** The commit being built, so the deployed copy can be compared with `main`. */
function sourceCommit(): string | null {
  try {
    return execFileSync('git', ['rev-parse', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim();
  } catch {
    return null; // Built from an archive without git.
  }
}

export default defineConfig({
  lang: 'en-US',
  title: 'Holochart',
  description: 'Declarative, GPU-rendered charts built on three.js.',
  base,
  // Dark only, like the charts (ADR-021): the default `holochart` template draws on `#0a0a0f`, and
  // a light page around dark charts would frame every example in a bright border.
  appearance: 'force-dark',
  cleanUrls: true,
  // Keep the page hash map out of every HTML file (hundreds of generated API pages).
  metaChunk: true,
  // Search indexing and prerendering share this limit. VitePress's default of 64 can exhaust
  // the build heap when the generated API reference and gallery are both present.
  buildConcurrency: 8,
  // Agent worktrees (.claude/worktrees, see AGENTS.md) are whole checkouts, never pages of this site.
  srcExclude: [...NOTES, '**/_*.md', '**/.claude/**'],
  // Generated attribute pages live in reference/attributes/ (gitignored) but are served at
  // /reference/<name>, e.g. /reference/scatter#marker.line.width (plan E19.3).
  rewrites: { 'reference/attributes/:page': 'reference/:page' },
  head: [
    ['link', { rel: 'icon', type: 'image/svg+xml', href: `${base}logo.svg` }],
    ['meta', { name: 'theme-color', content: '#0a0a0f' }],
    ['meta', { name: 'color-scheme', content: 'dark' }],
  ],
  markdown,
  transformHead({ pageData }) {
    if (pageData.isNotFound) return [['meta', { name: 'robots', content: 'noindex' }]];
    return [
      [
        'link',
        {
          rel: 'canonical',
          href: canonicalUrl(pageData.relativePath, base, SITE_ORIGIN),
        },
      ],
    ];
  },
  transformPageData(pageData) {
    const entry = pageData.params?.['entry'] as
      { title?: string; description?: string } | undefined;
    if (!entry) return;
    if (typeof entry.title === 'string') pageData.title = entry.title;
    if (typeof entry.description === 'string') pageData.description = entry.description;
  },
  themeConfig: {
    logo: '/logo.svg',
    nav,
    sidebar,
    outline: { level: [2, 3] },
    search: {
      provider: 'local',
      options: { detailedView: 'auto' },
    },
    socialLinks: [{ icon: 'github', link: repoUrl }],
    editLink: {
      pattern: `${repoUrl}/edit/main/apps/docs/:path`,
      text: 'Edit this page on GitHub',
    },
    footer: {
      message: `Released under the <a href="${repoUrl}/blob/main/LICENSE">MIT License</a>.`,
      copyright: 'Copyright © 2026 Holochart contributors',
    },
  },
  vite: {
    // VitePress's Vite 6 optimizer uses esbuild; leave Troika to the regular plugin pipeline.
    optimizeDeps: {
      // Keep the dev page from reloading on first use of a lazily loaded tool.
      // Production still loads these features on demand.
      include: [
        'apache-arrow',
        '@duckdb/duckdb-wasm',
        'monaco-editor/editor',
        'monaco-editor/features/register.all',
        'monaco-editor/languages/definitions/javascript/register',
        'monaco-editor/languages/features/typescript/register',
        '@mk7s/holochart-runtime > fflate',
        '@mk7s/holochart-core > d3-color',
        '@mk7s/holochart-core > d3-format',
        '@mk7s/holochart-core > d3-time-format',
        'three',
        '@mk7s/holochart-render > flatbush',
        '@mk7s/holochart-render > earcut',
        '@mk7s/holochart > @mk7s/holochart-traces-geo > d3-geo',
        '@mk7s/holochart > @mk7s/holochart-traces-geo > topojson-client',
      ],
      exclude: [
        'troika-three-text',
        'troika-three-utils',
        'troika-worker-utils',
        'webgl-sdf-generator',
      ],
    },
    plugins: [
      cpuSdfPlugin(),
      navigationStubGate(DOCS_ROOT, nav, sidebar),
      optionalGlobeEffect(path.join(REPO_ROOT, 'examples')),
      sidebarAccessibilityPlugin(),
      viewer.plugin,
      parquet.plugin,
      searchAccessibilityPlugin(),
      exampleSourcesPlugin({
        examplesDir: path.join(REPO_ROOT, 'examples'),
        srcDir: DOCS_ROOT,
        markdown,
        base,
      }),
      {
        // A plugin, not a static `define`, to tell `vitepress dev` (serve) from a build.
        name: 'holochart-sandbox-url',
        config: (_config, { command }) => ({
          define: { __HOLOCHART_SANDBOX_URL__: JSON.stringify(sandboxUrl(command)) },
        }),
      },
    ],
    resolve: {
      // VitePress bundles Vite 5, where custom conditions are added to the defaults.
      conditions: ['source'],
    },
    ssr: {
      resolve: { conditions: ['source'], externalConditions: ['source'] },
    },
    worker: {
      rollupOptions: {
        output: {
          // These readers must be inside Open Data's service worker scope to start offline.
          entryFileNames: ({ facadeModuleId }) =>
            /\/open-data\/(?:text|arrow)\.worker\.ts$/.test(facadeModuleId ?? '')
              ? 'open/[name]-[hash].js'
              : 'assets/[name]-[hash].js',
        },
      },
    },
    server: {
      // The sandbox uses 5173. This setting overrides `vitepress dev --port`, so tools that need
      // their own port (the render check) set DOCS_PORT, which must then be free.
      port: Number(process.env['DOCS_PORT'] ?? 5174),
      strictPort: process.env['DOCS_PORT'] !== undefined,
      // Examples live outside the docs app.
      fs: { allow: [REPO_ROOT] },
      // A build writing `.vitepress/dist` while the dev server runs must not reload its pages.
      watch: {
        ignored: [
          '**/.vitepress/dist/**',
          '**/.vitepress/cache/**',
          '**/.vitepress/.temp/**',
          '**/public/gallery/sources/**',
          '**/public/gallery/artifacts/**',
          '**/.vitepress/rollback/**',
          // Regeneration recreates thousands of files; each event otherwise reloads all dynamic routes.
          '**/reference/api/**',
          '**/reference/attributes/**',
          // Agent worktrees: other checkouts of the repository inside this one (AGENTS.md).
          '**/.claude/worktrees/**',
        ],
      },
    },
    build: {
      target: 'es2022',
      // Example chunks carry three.js and the render package.
      chunkSizeWarningLimit: 2048,
    },
  },
  async buildEnd(siteConfig) {
    await viewer.stage(siteConfig.outDir);
    await parquet.stage(siteConfig.outDir);
    await writeFile(path.join(siteConfig.outDir, '_headers'), cloudflareHeaders());
    // Read by `check:live` on the deployed site.
    await writeFile(
      path.join(siteConfig.outDir, 'version.json'),
      `${JSON.stringify({ commit: sourceCommit() })}\n`,
    );
    // V3-AG1: llms.txt, llms-full.txt and every page as Markdown beside its HTML.
    const llms = buildLlms({ docsRoot: DOCS_ROOT, repoRoot: REPO_ROOT, base, origin: SITE_ORIGIN });
    if (llms.fullTokens > FULL_TOKEN_BUDGET)
      throw new Error(
        `llms-full.txt is ~${llms.fullTokens} tokens, over its ${FULL_TOKEN_BUDGET} budget (V3-AG1).`,
      );
    for (const [file, text] of llms.files) {
      const out = path.join(siteConfig.outDir, file);
      await mkdir(path.dirname(out), { recursive: true });
      await writeFile(out, text);
    }
  },
});
