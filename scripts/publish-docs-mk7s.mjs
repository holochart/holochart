#!/usr/bin/env node
// Build the Holochart docs and deploy them for https://mk7s.dev/holochart/.
//
// The docs are their own Cloudflare Pages project, `holochart-docs`: at 15–18k files they would take
// most of the `mk7s` project's 20,000-file deployment limit. VitePress builds with
// `base: '/holochart/'`, so the build is uploaded under a `holochart/` folder, and mk7s's Pages
// Function (`<mk7s>/functions/holochart/[[path]].js`) forwards mk7s.dev/holochart/* to it with the
// path unchanged. Pages only reads `_headers` at the root of the upload, so the docs' header rules
// (already prefixed with the base) go there.
//
// Usage (from the holochart repo root):
//   node scripts/publish-docs-mk7s.mjs                    # build docs + deploy to production
//   node scripts/publish-docs-mk7s.mjs --branch preview   # deploy a preview instead
//   node scripts/publish-docs-mk7s.mjs --skip-build       # reuse the last docs build
//   node scripts/publish-docs-mk7s.mjs --stage-only path  # stage in a new folder without deploying
//
// Deploying needs `npx wrangler login` once per machine (see the mk7s README).
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';
import { JSDOM } from 'jsdom';
import {
  LEAN_PAGE_REWRITE,
  PAGES_ASSET_BYTE_LIMIT,
  PAGES_FREE_FILE_LIMIT,
  leanPagesToOmit,
  missingSharingAssets,
} from './docs-pages-assets.mjs';

const { values: args } = parseArgs({
  options: {
    'skip-build': { type: 'boolean', default: false },
    'stage-only': { type: 'string' },
    branch: { type: 'string' },
  },
});

const ROOT = path.resolve(import.meta.dirname, '..');
const DOCS_DIST = path.join(ROOT, 'apps/docs/.vitepress/dist');
const PROJECT = 'holochart-docs';
const BASE = 'holochart';
const branch = args.branch ?? 'main';
const relativeAsset = (file) => path.relative(DOCS_DIST, file).split(path.sep).join('/');
// The captures feed the schema generator and its tests, not the published gallery.
const publicAsset = (file) => file !== '_headers' && !/^gallery\/figures(?:\/|$)/.test(file);

function fail(message) {
  console.error(`publish-docs-mk7s: ${message}`);
  process.exit(1);
}

function run(command, commandArgs, cwd, env = process.env) {
  console.log(`\n$ ${command} ${commandArgs.join(' ')}   (in ${cwd})`);
  const result = spawnSync(command, commandArgs, { cwd, stdio: 'inherit', env });
  if (result.status !== 0) fail(`${command} ${commandArgs.join(' ')} failed`);
}

// 1. Build the docs (regenerates the schema reference and API pages first). The dev sandbox is not
//    deployed, so "Open in sandbox" links stay hidden unless HOLOCHART_SANDBOX_URL names a public
//    one (builds already default to hidden; this keeps a stray local value out of production).
if (!args['skip-build']) {
  run('pnpm', ['--filter', '@mk7s/holochart-docs', 'build'], ROOT, {
    ...process.env,
    HOLOCHART_SANDBOX_URL: /^https:\/\//.test(process.env.HOLOCHART_SANDBOX_URL ?? '')
      ? process.env.HOLOCHART_SANDBOX_URL
      : '',
  });
}
if (!existsSync(path.join(DOCS_DIST, 'index.html'))) fail(`no docs build at ${DOCS_DIST}`);
// An actual link or resource can point to a developer's machine. Code examples and their JS
// page chunks can legitimately contain the same text. The sandbox's JS URL is checked at build time.
const localReference = /^(?:https?:)?\/\/(?:localhost|127(?:\.\d+){3}|\[::1\])(?=[:/]|$)/i;
const localLinks = readdirSync(DOCS_DIST, { recursive: true, encoding: 'utf8' }).filter((file) => {
  if (!file.endsWith('.html')) return false;
  const html = readFileSync(path.join(DOCS_DIST, file), 'utf8');
  if (!/localhost|127\.|\[::1\]/i.test(html)) return false;
  const attrs = ['href', 'src', 'action', 'formaction'];
  const { window } = new JSDOM(html);
  try {
    return Array.from(
      window.document.querySelectorAll(attrs.map((attr) => `[${attr}]`).join(',')),
    ).some((element) =>
      attrs.some((attr) => localReference.test(element.getAttribute(attr)?.trim() ?? '')),
    );
  } finally {
    window.close();
  }
});
if (localLinks.length > 0) {
  fail(`the docs build links a local server (${localLinks.slice(0, 3).join(', ')}); rebuild it`);
}

// 2. Stage the upload: the build under holochart/, its _headers at the root, and redirects for the
//    bare paths. Staged outside both repos: Wrangler bundles a functions/ folder from its working
//    directory, and this project has none.
const localStage = args['stage-only'] === undefined ? undefined : path.resolve(args['stage-only']);
const assets = new Set(
  readdirSync(DOCS_DIST, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relativeAsset(path.join(entry.parentPath, entry.name)))
    .filter(publicAsset),
);
let viewerVersion;
if (assets.has('viewer-assets/version.json')) {
  try {
    viewerVersion = JSON.parse(
      readFileSync(path.join(DOCS_DIST, 'viewer-assets/version.json'), 'utf8'),
    )?.version;
  } catch {
    fail('the docs build has an invalid viewer-assets/version.json. Rebuild the docs');
  }
}
const missing = missingSharingAssets(assets, viewerVersion);
if (missing.length > 0) fail(`the docs build is missing ${missing.join(', ')}. Rebuild the docs`);
const leanPages = leanPagesToOmit(assets, PAGES_FREE_FILE_LIMIT - 2);
const fileCount = assets.size + 2 - leanPages.size; // root _headers and _redirects
if (fileCount > PAGES_FREE_FILE_LIMIT) {
  fail(`the upload has ${fileCount} files, above the Pages Free limit (${PAGES_FREE_FILE_LIMIT})`);
}
for (const file of assets) {
  if (!leanPages.has(file) && statSync(path.join(DOCS_DIST, file)).size > PAGES_ASSET_BYTE_LIMIT) {
    fail(`the upload asset ${file} exceeds the Pages limit of 25 MiB`);
  }
}
const stage = localStage ?? mkdtempSync(path.join(os.tmpdir(), 'holochart-docs-'));
if (localStage) mkdirSync(localStage); // Refuse to replace an existing directory.
let complete = false;
try {
  cpSync(DOCS_DIST, path.join(stage, BASE), {
    recursive: true,
    filter: (src) => {
      const file = relativeAsset(src);
      return publicAsset(file) && !leanPages.has(file);
    },
  });
  const sourceHeaders = path.join(DOCS_DIST, '_headers');
  const headers = existsSync(sourceHeaders) ? readFileSync(sourceHeaders, 'utf8') : '';
  const previewHeaders = branch === 'main' ? '' : '\n/*\n  X-Robots-Tag: noindex\n';
  if (headers || previewHeaders)
    writeFileSync(path.join(stage, '_headers'), headers + previewHeaders);
  const rewrite = leanPages.size > 0 ? `${LEAN_PAGE_REWRITE}\n` : '';
  writeFileSync(
    path.join(stage, '_redirects'),
    `/ /${BASE}/ 302\n/${BASE} /${BASE}/ 308\n${rewrite}`,
  );
  const files = readdirSync(stage, { recursive: true, withFileTypes: true }).filter((e) =>
    e.isFile(),
  );
  console.log(`\nStaged ${files.length} files for ${PROJECT}`);
  if (leanPages.size > 0) console.log(`Mapped ${leanPages.size} lean page chunks to full chunks.`);

  if (localStage) {
    console.log(`Full docs staged locally at ${stage}. Nothing uploaded.`);
  } else {
    // Deploy to the docs' own Pages project (production unless --branch says otherwise).
    const deployArgs = ['--yes', 'wrangler', 'pages', 'deploy', stage, '--project-name', PROJECT];
    deployArgs.push('--branch', branch, '--commit-dirty=true');
    run('npx', deployArgs, stage);
  }
  complete = true;
} finally {
  if (!localStage || !complete) rmSync(stage, { recursive: true, force: true });
}
