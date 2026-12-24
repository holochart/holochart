/**
 * PL-M1 (`docs/legacy/backlog-performance.md`): how long a page takes from navigation to a drawn chart, for
 * the script-tag build and an ESM app built with Vite. Measures the built packages, so run
 * `pnpm build:packages` first.
 *
 *   pnpm bench:load [--base-root <checkout> | --baseline base/page-load.json]
 *                   [--profiles desktop,fast-4g,slow-4g]
 *                   [--deliveries script,esm] [--figures line,bar] [--visits first,repeat]
 *                   [--samples 5] [--max-samples 15]
 *                   [--cpu-profile script.line.desktop.first | none]
 *                   [--gpu] [--out page-load-results] [--root <checkout>] [--commit <sha>]
 *                   [--print-requests]
 *
 * Writes `page-load.json` and `page-load.md` to `--out`. With `--base-root`, another checkout with
 * its packages built, both are loaded in turns, and desktop cases are checked against the budget
 * in `load/policy.ts`; a case over it is loaded again, up to `--max-samples` times a side, before
 * it counts (`load/rounds.ts`). `--baseline` compares with a recorded report from the same machine
 * and browser instead, without turns or repeats. Every run checks the first visit's start-up
 * requests against the ledger in `load/policy.ts`. The throttled profiles are reported, not gated.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium, type Browser } from '@playwright/test';
import { measure, profileCase, webglRenderer } from './load/measure.ts';
import {
  checkRequests,
  compareTimings,
  failed,
  markdown,
  parseCaseId,
  requestsOf,
  validateReport,
  type LoadCase,
  type LoadReport,
} from './load/report.ts';
import {
  DELIVERIES,
  FIGURES,
  PROFILES,
  VISITS,
  cases,
  pick,
  type CaseId,
} from './load/scenarios.ts';
import { measureInTurns, type Side } from './load/rounds.ts';
import { buildEsmApp, removeBuild, serve } from './load/serve.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: path.resolve(import.meta.dirname, '../../..') },
    out: { type: 'string', default: 'page-load-results' },
    baseline: { type: 'string' },
    'base-root': { type: 'string' },
    'base-commit': { type: 'string', default: 'base' },
    'base-out': { type: 'string', default: 'page-load-base' },
    commit: { type: 'string', default: 'working-tree' },
    samples: { type: 'string', default: '5' },
    'max-samples': { type: 'string', default: '15' },
    deliveries: { type: 'string' },
    figures: { type: 'string' },
    profiles: { type: 'string' },
    visits: { type: 'string' },
    'cpu-profile': { type: 'string', default: 'script.line.desktop.first' },
    gpu: { type: 'boolean', default: false },
    'print-requests': { type: 'boolean', default: false },
  },
});

const samples = Number(values.samples);
if (!Number.isSafeInteger(samples) || samples < 3) throw new Error('Use at least 3 samples');
const maxSamples = Math.max(samples, Number(values['max-samples']));
if (!Number.isSafeInteger(maxSamples)) throw new Error('--max-samples must be a whole number');
if (values.baseline && values['base-root'])
  throw new Error('Use either --baseline or --base-root, not both');

const deliveries = pick(values.deliveries, DELIVERIES, 'delivery');
const specs = cases(
  deliveries,
  pick(values.figures, FIGURES, 'figure'),
  pick(values.profiles, PROFILES, 'profile'),
  pick(values.visits, VISITS, 'visit'),
);
const profileId = values['cpu-profile'] === 'none' ? undefined : (values['cpu-profile'] as CaseId);
if (profileId) parseCaseId(profileId);

/** A checkout's built packages, served. */
async function serveCheckout(checkout: string, needsEsm: boolean) {
  const root = realpathSync(path.resolve(checkout));
  const distDir = path.join(root, 'packages/holochart/dist');
  if (!existsSync(path.join(distDir, 'holochart.iife.min.js')))
    throw new Error(`${distDir} has no script build: run \`pnpm build:packages\` first.`);
  const esm = needsEsm ? await buildEsmApp(root) : undefined;
  const server = await serve(distDir, esm);
  return {
    server,
    async close() {
      await server.close();
      if (esm) removeBuild(esm.dir);
    },
  };
}
type Checkout = Awaited<ReturnType<typeof serveCheckout>>;

function write(directory: string, name: string, content: string): void {
  const out = path.resolve(directory);
  mkdirSync(out, { recursive: true });
  writeFileSync(path.join(out, name), content);
}

async function main(): Promise<void> {
  const needsEsm = specs.some((s) => s.delivery === 'esm') || !!profileId?.startsWith('esm.');
  console.log(needsEsm ? 'Building the ESM app with Vite…' : 'Script tag only.');
  const checkouts: Partial<Record<Side, Checkout>> = {};
  const args = [
    ...(values.gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ];
  let browser: Browser | undefined;
  try {
    const { server } = (checkouts.head = await serveCheckout(values.root, needsEsm));
    if (values['base-root']) checkouts.base = await serveCheckout(values['base-root'], needsEsm);
    browser = await chromium.launch({ args });
    const launch = { browser, args };
    const renderer = await webglRenderer(browser);
    if (!values.gpu && !/swiftshader/i.test(renderer))
      throw new Error(`Expected SwiftShader, got ${renderer}`);
    let recorded: LoadReport | undefined;
    if (values.baseline) {
      const file: unknown = JSON.parse(readFileSync(values.baseline, 'utf8'));
      validateReport(file);
      recorded = file;
    }
    // One unrecorded load of every page warms the OS file cache and the servers' compressed bodies:
    // pages differ in the files they fetch.
    const pages = new Map(specs.map((s) => [`${s.delivery}.${s.figure}`, s]));
    for (const page of pages.values())
      for (const { server } of Object.values(checkouts))
        await measure(launch, server, { ...page, visit: 'first', profile: 'desktop' });
    const machine = {
      cpu: os.cpus()[0]?.model ?? 'unknown',
      os: `${os.platform()} ${os.release()}`,
      arch: os.arch(),
      browser: `chromium ${browser.version()}`,
      renderer,
    };
    const results = (): Map<CaseId, LoadCase> =>
      new Map(specs.map((s) => [s.id, { id: s.id, samples: [] }]));
    const taken: Record<Side, Map<CaseId, LoadCase>> = { base: results(), head: results() };
    const reportOf = (side: Side, commit: string): LoadReport => ({
      version: 1,
      kind: 'page-load',
      date: new Date().toISOString(),
      commit,
      machine,
      cases: [...taken[side].values()],
    });
    const baseOf = () => (checkouts.base ? reportOf('base', values['base-commit']) : recorded);
    const timingsNow = () => compareTimings(reportOf('head', values.commit), baseOf());
    const rounds = await measureInTurns({
      specs,
      withBase: checkouts.base !== undefined,
      samples,
      maxSamples,
      take: async (side, spec) => {
        const sample = await measure(launch, checkouts[side]!.server, spec);
        taken[side].get(spec.id)!.samples.push(sample);
      },
      overBudget: () =>
        timingsNow()
          .filter((t) => t.status === 'fail')
          .map((t) => t.id),
      onRound: (round, measured) =>
        console.log(
          round <= samples
            ? `Round ${round}/${samples} done`
            : `Round ${round}/${maxSamples}, again: ${measured.map((s) => s.id).join(', ')}`,
        ),
    });
    const report = reportOf('head', values.commit);
    if (profileId) {
      const [delivery, figure, profile, visit] = profileId.split('.') as [
        never,
        never,
        never,
        never,
      ];
      report.profile = await profileCase(browser, server, {
        id: profileId,
        delivery,
        figure,
        profile,
        visit,
      });
    }
    const baseline = baseOf();
    const timings = compareTimings(report, baseline);
    const requests = checkRequests(report);
    if (checkouts.base)
      write(values['base-out'], 'page-load.json', `${JSON.stringify(baseline, null, 2)}\n`);
    write(values.out, 'page-load.json', `${JSON.stringify(report, null, 2)}\n`);
    write(values.out, 'page-load.md', markdown(report, timings, requests));
    for (const t of timings)
      console.log(
        `${t.id}: ${Math.round(t.phases.total)} ms (${t.status}${t.deltaMs === null ? '' : `, ${t.deltaMs >= 0 ? '+' : ''}${Math.round(t.deltaMs)} ms`})`,
      );
    for (const r of requests)
      console.log(`${r.key}: ${r.request} ×${r.observed} (ledger ×${r.expected}): ${r.status}`);
    if (values['print-requests'])
      for (const c of report.cases)
        if (parseCaseId(c.id).visit === 'first')
          console.log(`${c.id}:\n${[...requestsOf(c)].map(([k, n]) => `  ${k} ×${n}`).join('\n')}`);
    console.log(`Measured ${rounds} rounds`);
    console.log(`Wrote ${path.join(values.out, 'page-load.md')}`);
    if (failed(timings, requests, baseline !== undefined)) process.exitCode = 1;
  } finally {
    await browser?.close();
    for (const checkout of Object.values(checkouts)) await checkout.close();
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
