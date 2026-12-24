/**
 * Fetches the external links of the hand-written pages and the repository README
 * (backlog-docs.md KEEP-6): `pnpm --filter @mk7s/holochart-docs check:external`.
 *
 * Other people's sites go down for an hour, so one failure proves nothing. The weekly workflow
 * passes the state of its last run, and only a link that has failed since an earlier day fails the
 * run. Without `--previous`, every failing link is only listed.
 *
 * A site that answers 401, 403, 429 or the like refuses robots; it is listed as unchecked, because
 * the page may be fine in a browser. Fragments (`#section`) are not checked.
 *
 * Options:
 *   --previous <file>  state written by an earlier run; a missing file counts as no state
 *   --out <file>       write the state of this run
 *
 * It uses no dependencies, so the workflow runs it without installing the workspace.
 */
import { appendFileSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { extractLinks } from './quality/links.ts';
import { codeBlocks, lineAt } from './quality/markdown.ts';

const REPO_ROOT = fileURLToPath(new URL('../../../', import.meta.url));
const DAY = 24 * 60 * 60 * 1000;
/** Answers that say "not to you" or "not now", not "gone". */
const REFUSED = new Set([401, 402, 403, 405, 406, 429, 451, 999]);
/** Hosts fetched at the same time; the links of one host go one after another. */
const HOSTS_AT_ONCE = 8;

/** URL (without its fragment) → the places that link to it, as `page:line`. */
export type LinkMap = Map<string, string[]>;

export type Outcome = { kind: 'ok' } | { kind: 'refused' | 'failed'; reason: string };

/** A failing link in the state file: why, and the time of the first of its failures in a row. */
export interface Failure {
  reason: string;
  since: string;
}

export type State = Record<string, Failure>;

/** The external links of `pages` (name → Markdown source), Markdown and `href="…"` alike. */
export function externalLinks(pages: ReadonlyMap<string, string>): LinkMap {
  const out: LinkMap = new Map();
  for (const [page, source] of pages) {
    const found = extractLinks(page, source).map(({ target, line }) => ({ target, line }));
    const code = codeBlocks(source).map(({ line, code }) => [line, line + code.split('\n').length]);
    // Blank out inline code, keeping the offsets: `<a href="https://…">` there is an illustration.
    const text = source.replace(/`[^`\n]+`/g, (span) => ' '.repeat(span.length));
    for (const match of text.matchAll(/\shref=(["'])(https?:[^"']+)\1/g)) {
      const line = lineAt(source, match.index + 1);
      if (!code.some(([from = 0, to = 0]) => line >= from && line <= to))
        found.push({ target: match[2] as string, line });
    }
    for (const { target, line } of found) {
      if (!/^https?:/i.test(target)) continue;
      if (!URL.canParse(target)) throw new Error(`${page}:${line}: "${target}" is not a URL.`);
      const url = new URL(target);
      if (url.hostname === 'localhost' || /(^|\.)example(\.(com|org|net))?$/.test(url.hostname))
        continue;
      url.hash = '';
      const places = out.get(url.href) ?? [];
      places.push(`${page}:${line}`);
      out.set(url.href, places);
    }
  }
  return out;
}

export interface FetchOptions {
  fetch?: typeof fetch;
  attempts?: number;
  /** Pause before the second attempt; it doubles each time. */
  pauseMs?: number;
}

/** Fetch one link, again after a pause when it fails. */
export async function checkLink(url: string, options: FetchOptions = {}): Promise<Outcome> {
  const { attempts = 3, pauseMs = 5000 } = options;
  const request = options.fetch ?? fetch;
  let reason = '';
  for (let attempt = 0; attempt < attempts; attempt++) {
    if (attempt > 0) await sleep(pauseMs * 2 ** (attempt - 1));
    try {
      const response = await request(url, {
        headers: { 'user-agent': 'holochart-docs-link-check', accept: 'text/html,*/*' },
        signal: AbortSignal.timeout(20_000),
      });
      await response.body?.cancel();
      if (response.ok) return { kind: 'ok' };
      reason = `answered ${response.status}`;
      if (REFUSED.has(response.status)) return { kind: 'refused', reason };
    } catch (error) {
      const { message, cause } = error as Error;
      const why = cause instanceof Error ? cause.message || cause.name : message;
      reason = `did not answer (${why})`;
    }
  }
  return { kind: 'failed', reason };
}

/** Fetch every link, one at a time per host. */
export async function checkAll(
  urls: Iterable<string>,
  options: FetchOptions = {},
): Promise<Map<string, Outcome>> {
  const hosts = new Map<string, string[]>();
  for (const url of urls) {
    const { host } = new URL(url);
    hosts.set(host, [...(hosts.get(host) ?? []), url]);
  }
  const out = new Map<string, Outcome>();
  const queue = [...hosts.values()];
  const worker = async (): Promise<void> => {
    for (let links = queue.shift(); links; links = queue.shift()) {
      for (const url of links) out.set(url, await checkLink(url, options));
    }
  };
  await Promise.all(Array.from({ length: HOSTS_AT_ONCE }, worker));
  return out;
}

/** The state after this run, and the links that also failed in the last one, at least a day ago. */
export function compare(
  results: ReadonlyMap<string, Outcome>,
  previous: State,
  now: Date,
): { state: State; dead: string[] } {
  const state: State = {};
  const dead: string[] = [];
  for (const [url, outcome] of [...results].sort(([a], [b]) => a.localeCompare(b))) {
    if (outcome.kind !== 'failed') continue;
    const since = previous[url]?.since ?? now.toISOString();
    state[url] = { reason: outcome.reason, since };
    if (now.getTime() - Date.parse(since) >= DAY) dead.push(url);
  }
  return { state, dead };
}

/** The README and the committed pages. Generated reference and changelog pages are left out. */
function readPages(): Map<string, string> {
  const docs = path.join(REPO_ROOT, 'apps/docs');
  const skip = /(^|\/)(node_modules|\.vitepress|public|scripts)\/|^reference\/|^changelog\.md$/;
  const files = readdirSync(docs, { recursive: true, encoding: 'utf8' })
    .map((file) => file.replaceAll('\\', '/'))
    .filter((file) => file.endsWith('.md') && !skip.test(file) && file !== 'README.md')
    .sort();
  return new Map([
    ['README.md', readFileSync(path.join(REPO_ROOT, 'README.md'), 'utf8')],
    ...files.map((f) => [`apps/docs/${f}`, readFileSync(path.join(docs, f), 'utf8')] as const),
  ]);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { previous: { type: 'string' }, out: { type: 'string' } },
  });
  const links = externalLinks(readPages());
  const results = await checkAll(links.keys());
  const previous =
    values.previous && existsSync(values.previous)
      ? (JSON.parse(readFileSync(values.previous, 'utf8')) as State)
      : {};
  const { state, dead } = compare(results, previous, new Date());
  if (values.out) writeFileSync(values.out, `${JSON.stringify(state, null, 2)}\n`);

  const item = (url: string, why: string): string =>
    `- ${url} ${why}: ${(links.get(url) ?? []).map((place) => `\`${place}\``).join(', ')}`;
  const refused = [...results].flatMap(([url, r]) =>
    r.kind === 'refused' ? [item(url, r.reason)] : [],
  );
  const failing = (urls: string[]): string[] =>
    urls.map((url) => item(url, `${state[url]?.reason}, since ${state[url]?.since.slice(0, 10)}`));
  const section = (title: string, items: string[]): string[] =>
    items.length ? [`### ${title}`, '', ...items, ''] : [];
  const deadList = failing(dead);
  const report = [
    `## External links: ${links.size} checked, ${dead.length} dead`,
    '',
    ...section('Dead: failed in this run and an earlier one', deadList),
    ...section(
      'Failed for the first time',
      failing(Object.keys(state).filter((url) => !dead.includes(url))),
    ),
    ...section('Not checked: the site refuses robots', refused),
  ].join('\n');
  console.log(report);
  if (process.env['GITHUB_STEP_SUMMARY'])
    appendFileSync(process.env['GITHUB_STEP_SUMMARY'], `${report}\n`);
  if (process.env['GITHUB_OUTPUT'] && deadList.length)
    appendFileSync(
      process.env['GITHUB_OUTPUT'],
      `dead<<END_OF_LINKS\n${deadList.join('\n')}\nEND_OF_LINKS\n`,
    );
  if (dead.length) process.exitCode = 1;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url))
  await main();
