/**
 * Checks a deployed copy of the site (backlog-docs.md KEEP-1):
 * `pnpm --filter @mk7s/holochart-docs check:live`.
 *
 * It reads the commit the build recorded in `version.json` and one page or file of each kind that
 * other things depend on: the home page and its script, a chart page, `llms.txt`, a figure schema,
 * the example index, a gallery thumbnail, the shared-chart viewer and a missing page. It uses no
 * dependencies, so the workflows run it without installing the workspace.
 *
 * Options:
 *   --base <url>      site to check (default https://mk7s.dev/holochart/)
 *   --commit <sha>    fail unless the site was built from this commit
 *   --behind <hours>  with --commit: accept an older build while the first commit it lacks is
 *                     younger than this (a deploy may be running). Needs the git history.
 *   --wait <seconds>  retry until everything passes, for up to this long (default 0)
 *
 * Exits with 1 when a check fails.
 */
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import {
  VERSIONED_VIEWER_ASSETS,
  VIEWER_ASSET_VERSION,
  VIEWER_ASSETS,
} from '../../../scripts/viewer-asset-path.ts';

const LIVE_SITE = 'https://mk7s.dev/holochart/';
const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));

export interface LiveOptions {
  /** Site root, with the trailing slash. */
  base: string;
  /** Says what is wrong with the commit the site was built from, or `undefined` when it is fine. */
  commitProblem?: (live: string) => string | undefined;
  fetch?: typeof fetch;
}

export interface CheckResult {
  name: string;
  /** What is wrong; absent when the check passed. */
  problem?: string;
}

/** Throws with the reason a check fails. */
function expect(ok: boolean, problem: string): asserts ok {
  if (!ok) throw new Error(problem);
}

/** Run every check, whatever the others find. */
export async function checkLive(options: LiveOptions): Promise<CheckResult[]> {
  const request = options.fetch ?? fetch;
  const get = async (route: string, type?: string, status = 200): Promise<Response> => {
    const url = new URL(route, options.base);
    const response = await request(url, { signal: AbortSignal.timeout(20_000) }).catch(
      (error: unknown) => {
        const { message, cause } = error as Error;
        const reason = cause instanceof Error ? cause.message || cause.name : message;
        throw new Error(`${url.href} did not answer (${reason})`);
      },
    );
    expect(response.status === status, `${url.href} answered ${response.status}, not ${status}`);
    if (type === undefined) return response;
    const actual = response.headers.get('content-type') ?? 'no content type';
    expect(actual.includes(type), `${url.href} is ${actual}, not ${type}`);
    return response;
  };
  const page = async (route: string, heading: string): Promise<string> => {
    const response = await get(route, 'text/html');
    // The pages.dev mirror and previews are kept out of search engines; the site must not be.
    const robots = response.headers.get('x-robots-tag') ?? '';
    expect(!robots.includes('noindex'), `${route || 'the home page'} is marked noindex`);
    const html = await response.text();
    expect(html.includes(heading), `${route || 'the home page'} does not contain "${heading}"`);
    return html;
  };

  const checks: Record<string, () => Promise<void>> = {
    'built commit': async () => {
      const { commit } = (await (await get('version.json', 'json')).json()) as { commit?: unknown };
      expect(typeof commit === 'string', 'version.json names no commit');
      const problem = options.commitProblem?.(commit);
      expect(problem === undefined, problem ?? '');
    },
    'home page': async () => {
      const html = await page('', '<title>Holochart');
      const script = /<script type="module"[^>]*\ssrc="([^"]+)"/.exec(html)?.[1];
      expect(script !== undefined, 'the home page loads no script');
      await get(script, 'javascript');
    },
    'chart page': async () => void (await page('charts/basic/scatter', '<h1')),
    'llms.txt': async () => {
      const text = await (await get('llms.txt', 'text/')).text();
      expect(text.startsWith('# Holochart'), 'llms.txt does not start with "# Holochart"');
    },
    'figure schema': async () => {
      const schema = (await (await get('schema/v1/figure.schema.json', 'json')).json()) as object;
      expect('$schema' in schema, 'schema/v1/figure.schema.json is not a JSON Schema');
    },
    'example index': async () => {
      const examples = (await (await get('examples.json', 'json')).json()) as {
        figure?: unknown;
      }[];
      expect(
        Array.isArray(examples) && examples.some((example) => example.figure),
        'examples.json lists no example with a figure',
      );
    },
    'gallery thumbnail': async () => {
      const manifest = (await (await get('gallery/manifest.json', 'json')).json()) as {
        examples?: { thumbnail?: string }[];
      };
      const thumbnail = manifest.examples?.find((example) => example.thumbnail)?.thumbnail;
      expect(thumbnail !== undefined, 'the gallery manifest lists no thumbnail');
      await get(thumbnail, 'image/');
    },
    'shared viewer': async () => {
      await get('v/', 'text/html');
      const { version } = (await (await get(`${VIEWER_ASSETS}/version.json`, 'json')).json()) as {
        version?: unknown;
      };
      expect(
        typeof version === 'string' && VIEWER_ASSET_VERSION.test(version),
        'viewer-assets/version.json names no version',
      );
      await get(`${VERSIONED_VIEWER_ASSETS}/${version as string}/frame.js`, 'javascript');
    },
    'missing page': async () => {
      // By its text: VitePress's preview server sends its 404 page without a content type.
      const html = await (await get('no-such-page', undefined, 404)).text();
      expect(html.includes('<title>404'), 'a missing page does not show the 404 page of the site');
    },
  };
  return Promise.all(
    Object.entries(checks).map(async ([name, check]) => {
      try {
        await check();
        return { name };
      } catch (error) {
        return { name, problem: error instanceof Error ? error.message : String(error) };
      }
    }),
  );
}

export interface History {
  /** Commit times (ms) of what `expected` has and `live` lacks, or `undefined` if `live` is unknown. */
  missing(live: string, expected: string): number[] | undefined;
  now: number;
}

/** Why a site built from `live` is out of date when `expected` should be up. */
export function commitProblem(
  live: string,
  expected: string,
  behindHours = 0,
  history?: History,
): string | undefined {
  if (live === expected) return undefined;
  const state = `the site was built from ${live.slice(0, 8)}, not ${expected.slice(0, 8)}`;
  if (!history || behindHours <= 0) return state;
  const missing = history.missing(live, expected);
  if (!missing) return `${state}, and that commit is not in the history`;
  if (missing.length === 0) return undefined; // Already on something newer.
  const hours = (history.now - Math.min(...missing)) / 3_600_000;
  if (hours <= behindHours) return undefined;
  return `${state}: it lacks ${missing.length} commit(s), the oldest from ${Math.floor(hours)} h ago`;
}

function gitHistory(): History {
  return {
    now: Date.now(),
    missing(live, expected) {
      if (!/^[0-9a-f]{40}$/.test(live)) return undefined;
      try {
        // First parents: when each change reached the branch, not when its author wrote it.
        const log = execFileSync(
          'git',
          ['log', '--first-parent', '--format=%ct', `${live}..${expected}`],
          { cwd: REPO_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] },
        );
        return log.split('\n').flatMap((line) => (line ? [Number(line) * 1000] : []));
      } catch {
        return undefined;
      }
    },
  };
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      base: { type: 'string', default: LIVE_SITE },
      commit: { type: 'string' },
      behind: { type: 'string', default: '0' },
      wait: { type: 'string', default: '0' },
    },
  });
  const { commit } = values;
  const behind = Number(values.behind);
  const wait = Number(values.wait);
  if (!(behind >= 0) || !(wait >= 0)) throw new Error('--behind and --wait take a number.');
  const base = values.base.replace(/\/*$/, '/');
  const deadline = Date.now() + wait * 1000;
  let results: CheckResult[];
  for (;;) {
    results = await checkLive({
      base,
      ...(commit
        ? { commitProblem: (live) => commitProblem(live, commit, behind, gitHistory()) }
        : {}),
    });
    if (results.every((result) => !result.problem) || Date.now() >= deadline) break;
    await sleep(Math.min(10_000, Math.max(0, deadline - Date.now())));
  }
  console.log(`Checked ${base}`);
  for (const { name, problem } of results) {
    console.log(problem ? `✗ ${name}: ${problem}` : `✓ ${name}`);
  }
  if (results.some((result) => result.problem)) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === import.meta.filename) await main();
