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
//
// Deploying needs `npx wrangler login` once per machine (see the mk7s README).
import { spawnSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { parseArgs } from 'node:util';

const { values: args } = parseArgs({
  options: {
    'skip-build': { type: 'boolean', default: false },
    branch: { type: 'string' },
  },
});

const ROOT = path.resolve(import.meta.dirname, '..');
const DOCS_DIST = path.join(ROOT, 'apps/docs/.vitepress/dist');
const PROJECT = 'holochart-docs';
const BASE = 'holochart';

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
// A build made outside this script (--skip-build) could still link the local dev servers.
const localLinks = readdirSync(DOCS_DIST, { recursive: true, encoding: 'utf8' }).filter(
  (file) =>
    /\.(?:html|js)$/.test(file) &&
    /\/\/(?:localhost|127\.0\.0\.1):\d/.test(readFileSync(path.join(DOCS_DIST, file), 'utf8')),
);
if (localLinks.length > 0) {
  fail(`the docs build links a local server (${localLinks.slice(0, 3).join(', ')}); rebuild it`);
}

// 2. Stage the upload: the build under holochart/, its _headers at the root, and redirects for the
//    bare paths. Staged outside both repos: Wrangler bundles a functions/ folder from its working
//    directory, and this project has none.
const stage = mkdtempSync(path.join(os.tmpdir(), 'holochart-docs-'));
try {
  cpSync(DOCS_DIST, path.join(stage, BASE), {
    recursive: true,
    filter: (src) => path.relative(DOCS_DIST, src) !== '_headers',
  });
  if (existsSync(path.join(DOCS_DIST, '_headers'))) {
    cpSync(path.join(DOCS_DIST, '_headers'), path.join(stage, '_headers'));
  }
  writeFileSync(path.join(stage, '_redirects'), `/ /${BASE}/ 302\n/${BASE} /${BASE}/ 308\n`);
  const files = readdirSync(stage, { recursive: true, withFileTypes: true }).filter((e) =>
    e.isFile(),
  );
  console.log(`\nStaged ${files.length} files for ${PROJECT}`);

  // 3. Deploy to the docs' own Pages project (production unless --branch says otherwise).
  const deployArgs = ['--yes', 'wrangler', 'pages', 'deploy', stage, '--project-name', PROJECT];
  deployArgs.push('--branch', args.branch ?? 'main', '--commit-dirty=true');
  run('npx', deployArgs, stage);
} finally {
  rmSync(stage, { recursive: true, force: true });
}
