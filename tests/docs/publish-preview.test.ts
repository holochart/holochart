import { execFileSync } from 'node:child_process';
import {
  cpSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  truncateSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  PAGES_ASSET_BYTE_LIMIT,
  SHARING_VIEWER_SCRIPTS,
  leanPagesToOmit,
} from '../../scripts/docs-pages-assets.mjs';

let root: string;
let script: string;
let staged: string;
const version = 'a'.repeat(64);
const viewerDirectory = 'viewer-assets/v/' + version;

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'holochart-publish-test-'));
  symlinkSync(
    fileURLToPath(new URL('../../node_modules/', import.meta.url)),
    join(root, 'node_modules'),
    'junction',
  );
  const dist = join(root, 'apps/docs/.vitepress/dist');
  mkdirSync(join(dist, 'v'), { recursive: true });
  mkdirSync(join(dist, 'playground'));
  mkdirSync(join(dist, viewerDirectory), { recursive: true });
  writeFileSync(join(dist, 'viewer-assets/version.json'), JSON.stringify({ version }));
  writeFileSync(join(dist, 'index.html'), '<title>Full docs</title>');
  writeFileSync(join(dist, 'v/index.html'), '<title>Viewer</title>');
  writeFileSync(join(dist, 'playground/index.html'), '<title>Playground</title>');
  for (const file of SHARING_VIEWER_SCRIPTS) writeFileSync(join(dist, viewerDirectory, file), '');
  writeFileSync(join(dist, '_headers'), '/holochart/*\n  X-Content-Type-Options: nosniff\n');
  mkdirSync(join(root, 'scripts'));
  script = join(root, 'scripts/publish-docs-mk7s.mjs');
  cpSync(new URL('../../scripts/publish-docs-mk7s.mjs', import.meta.url), script);
  cpSync(
    new URL('../../scripts/docs-pages-assets.mjs', import.meta.url),
    join(root, 'scripts/docs-pages-assets.mjs'),
  );
  cpSync(
    new URL('../../scripts/viewer-asset-path.mjs', import.meta.url),
    join(root, 'scripts/viewer-asset-path.mjs'),
  );
  staged = join(root, 'stage');
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function stage(...args: string[]) {
  return execFileSync(process.execPath, [script, '--skip-build', '--stage-only', staged, ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  });
}

describe('full docs staging without upload', () => {
  it('keeps lean chunks unless needed, and only omits files with full counterparts', () => {
    const files = new Set([
      'assets/index.md.a.js',
      'assets/index.md.a.lean.js',
      'assets/orphan.md.b.lean.js',
      'assets/chunks/custom.lean.js',
      'v/index.html',
    ]);
    expect(leanPagesToOmit(files, 5)).toEqual(new Set());
    expect(leanPagesToOmit(files, 4)).toEqual(new Set());
    files.delete('assets/orphan.md.b.lean.js');
    expect(leanPagesToOmit(files, 3)).toEqual(new Set(['assets/index.md.a.lean.js']));
  });
  it('stages the full site and puts noindex and path headers at the preview upload root', () => {
    expect(stage('--branch', 'preview')).toContain('Nothing uploaded.');
    expect(readFileSync(join(staged, 'holochart/index.html'), 'utf8')).toContain('Full docs');
    expect(readFileSync(join(staged, 'holochart/v/index.html'), 'utf8')).toContain('Viewer');
    expect(readFileSync(join(staged, '_headers'), 'utf8')).toContain('X-Robots-Tag: noindex');
    expect(readFileSync(join(staged, '_headers'), 'utf8')).toContain('X-Content-Type-Options');
    expect(readFileSync(join(staged, '_redirects'), 'utf8')).toContain(
      '/holochart /holochart/ 308',
    );
  });

  it('omits the preview header for production and does not overwrite an existing stage', () => {
    stage();
    expect(readFileSync(join(staged, '_headers'), 'utf8')).not.toContain('noindex');
    expect(() => stage('--branch', 'preview')).toThrow(/EEXIST/);
    expect(readFileSync(join(staged, '_headers'), 'utf8')).not.toContain('noindex');
  });

  it('refuses to stage a stale viewer without the PowerPoint writer', () => {
    rmSync(join(root, 'apps/docs/.vitepress/dist', viewerDirectory, 'holochart-pptx-export.js'));
    expect(() => stage('--branch', 'preview')).toThrow(
      /missing viewer-assets\/v\/[a-f0-9]{64}\/holochart-pptx-export\.js\. Rebuild the docs/,
    );
    expect(existsSync(staged)).toBe(false);
  });

  it('allows a rendered localhost snippet but refuses real loopback links', () => {
    const page = join(root, 'apps/docs/.vitepress/dist/index.html');
    writeFileSync(page, '<code>curl http://127.0.0.1:3333/mcp</code>');
    expect(stage()).toContain('Nothing uploaded.');
    writeFileSync(page, '<a href="http://127.0.0.1:3333/mcp">Local server</a>');
    expect(() => stage()).toThrow(/the docs build links a local server/);
  });

  it('leaves offline figure captures out but reports an oversized public asset', () => {
    const dist = join(root, 'apps/docs/.vitepress/dist');
    const capture = join(dist, 'gallery/figures');
    mkdirSync(capture, { recursive: true });
    writeFileSync(join(capture, 'large.json'), '');
    truncateSync(join(capture, 'large.json'), PAGES_ASSET_BYTE_LIMIT + 1);
    expect(stage()).toContain('Nothing uploaded.');
    expect(() => readFileSync(join(staged, 'holochart/gallery/figures/large.json'))).toThrow(
      /ENOENT/,
    );
    writeFileSync(join(dist, 'engine.wasm'), '');
    truncateSync(join(dist, 'engine.wasm'), PAGES_ASSET_BYTE_LIMIT + 1);
    expect(() => stage()).toThrow(/engine\.wasm exceeds the Pages limit of 25 MiB/);
  });
});
