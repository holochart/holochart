/**
 * Fill the published versions into the pages that name them (KEEP-3). The versions live in
 * `.vitepress/release-state.ts`; after a release, change them there and run `gen:release`.
 *
 *   node scripts/gen-versions.ts             # rewrite the pins that differ
 *   node scripts/gen-versions.ts --check     # fail on them instead (`lint:pages` does the same)
 *   node scripts/gen-versions.ts --registry  # fail when npm has a newer version than release-state
 *
 * A pin is an exact version in an install command or a CDN URL (`@mk7s/holochart-core@1.2.3`,
 * `three@0.1.2`), in the render container's image name, in a share payload
 * (`"holochart": "1.2.3"`), in the agent plugin's manifest, or in the phrase "`1.2.3` is on npm".
 * Versions in other text, such as a measurement, are left alone. To keep a pin,
 * put `<!-- keep-version -->` in the same paragraph.
 */
import { readdirSync } from 'node:fs';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { publishedVersion, releaseState, threeInstallTarget } from '../.vitepress/release-state.ts';
import { compareVersionsDesc } from '../.vitepress/versions.ts';

const REPO_ROOT = fileURLToPath(new URL('../../..', import.meta.url));
/** Files outside the docs' pages that tell readers which version to install. */
const OTHER_FILES = [
  'README.md',
  'ARCHITECTURE.md',
  'CONTRIBUTING.md',
  'apps/docs/public/quickstarts/html.html',
  'plugins/holochart/.claude-plugin/plugin.json',
];
/** Directories of `apps/docs` without pages, or with generated ones. */
const SKIP =
  /(^|\/)node_modules\/|^\.vitepress\/[^/]+\/|^(public|scripts|migrations)\/|^reference\/(api|attributes)\//;

/** The Markdown files of the docs, relative to the repository. */
function docsPages(): string[] {
  return readdirSync(path.join(REPO_ROOT, 'apps/docs'), { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.md') && !SKIP.test(file))
    .map((file) => `apps/docs/${file}`)
    .sort();
}

export interface PinnedVersions {
  holochart: string;
  three: string;
}

const EXACT = String.raw`\d+\.\d+\.\d+(?:-[0-9A-Za-z]+(?:\.[0-9A-Za-z]+)*)?`;
const PINS: readonly { pattern: RegExp; version: keyof PinnedVersions }[] = [
  {
    pattern: new RegExp(`(?<=@mk7s/holochart(?:-[a-z0-9-]+)?@)${EXACT}`, 'g'),
    version: 'holochart',
  },
  {
    pattern: new RegExp(`(?<=ghcr\\.io/holochart/holochart-render:)${EXACT}`, 'g'),
    version: 'holochart',
  },
  { pattern: new RegExp(`(?<="holochart": ")${EXACT}(?=")`, 'g'), version: 'holochart' },
  // The agent plugin's manifest: a new version is how installed copies learn about an update.
  {
    pattern: new RegExp(`(?<="name": "holochart",[^}]*"version": ")${EXACT}`, 'g'),
    version: 'holochart',
  },
  { pattern: new RegExp(`(?<=\`)${EXACT}(?=\`\\s+is\\s+on\\s+npm)`, 'g'), version: 'holochart' },
  { pattern: new RegExp(`(?<=[\\s'"\`/]three@)${EXACT}`, 'g'), version: 'three' },
];

export interface StalePin {
  line: number;
  found: string;
  expected: string;
}

/** `text` with every pin set to the published versions, and the pins that differed. */
export function pinVersions(
  text: string,
  versions: PinnedVersions,
): { text: string; stale: StalePin[] } {
  const stale: StalePin[] = [];
  let line = 1;
  // Split into paragraphs, keeping the blank lines between them.
  const out = text.split(/(\n[ \t]*\n)/).map((block) => {
    const start = line;
    line += block.split('\n').length - 1;
    if (block.includes('<!-- keep-version -->')) return block;
    let pinned = block;
    for (const { pattern, version } of PINS) {
      const expected = versions[version];
      pinned = pinned.replace(pattern, (found: string, offset: number, source: string) => {
        if (found !== expected) {
          const before = source.slice(0, offset).split('\n').length - 1;
          stale.push({ line: start + before, found, expected });
        }
        return expected;
      });
    }
    return pinned;
  });
  return { text: out.join(''), stale };
}

/** The versions readers install, or `undefined` before the first release. */
export function currentVersions(): PinnedVersions | undefined {
  const holochart = publishedVersion();
  return holochart ? { holochart, three: threeInstallTarget.replace(/^three@/, '') } : undefined;
}

/** Every pin in the repository that differs from `release-state.ts`; `write` corrects the files. */
export async function stalePins(write = false): Promise<(StalePin & { file: string })[]> {
  const versions = currentVersions();
  if (!versions) return [];
  const all: (StalePin & { file: string })[] = [];
  for (const file of [...OTHER_FILES, ...docsPages()]) {
    const absolute = path.join(REPO_ROOT, file);
    const source = await readFile(absolute, 'utf8');
    const { text, stale } = pinVersions(source, versions);
    all.push(...stale.map((pin) => ({ file, ...pin })));
    if (write && text !== source) await writeFile(absolute, text);
  }
  return all;
}

/** The newest version on npm, when it is newer than the one the docs install. */
export function newerRelease(onNpm: readonly string[], published: string): string | undefined {
  const newest = [...onNpm].sort(compareVersionsDesc)[0];
  return newest && compareVersionsDesc(newest, published) < 0 ? newest : undefined;
}

async function checkRegistry(): Promise<void> {
  const { packageName } = releaseState.npm;
  const response = await fetch(`https://registry.npmjs.org/${packageName}`);
  if (!response.ok) throw new Error(`npm answered ${response.status} for ${packageName}.`);
  const { versions } = (await response.json()) as { versions: Record<string, unknown> };
  const published = publishedVersion() ?? '0.0.0';
  const newest = newerRelease(Object.keys(versions), published);
  if (newest) {
    console.error(
      `npm has ${packageName}@${newest}, but the docs install ${published}. Update ` +
        'apps/docs/.vitepress/release-state.ts (docs/release/releasing.md, "Update the docs").',
    );
    process.exitCode = 1;
  } else {
    console.log(`The docs install ${published}, the newest version on npm.`);
  }
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { check: { type: 'boolean' }, registry: { type: 'boolean' } },
  });
  if (values.registry) return checkRegistry();
  const stale = await stalePins(!values.check);
  for (const pin of stale) {
    console.log(
      `${pin.file}:${pin.line}: ${pin.found} ${values.check ? 'should be' : '→'} ${pin.expected}`,
    );
  }
  console.log(`${stale.length} version pins ${values.check ? 'out of date' : 'updated'}.`);
  if (values.check && stale.length > 0) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}
