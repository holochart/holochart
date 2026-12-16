/**
 * PL-M1 (`docs/legacy/backlog-performance.md`): how long a page takes from navigation to a drawn chart, for
 * the script-tag build and an ESM app built with Vite. Measures the built packages, so run
 * `pnpm build:packages` first.
 *
 *   pnpm bench:load [--baseline base/page-load.json] [--profiles desktop,fast-4g,slow-4g]
 *                   [--deliveries script,esm] [--figures line,bar] [--visits first,repeat]
 *                   [--samples 5] [--cpu-profile script.line.desktop.first | none]
 *                   [--gpu] [--out page-load-results] [--root <checkout>] [--commit <sha>]
 *                   [--print-requests] [--record-only]
 *
 * Writes `page-load.json` and `page-load.md` to `--out`. With a baseline from the same machine
 * and browser, desktop cases are checked against the budget in `load/policy.ts`; every run checks
 * the first visit's start-up requests against the ledger there. The throttled profiles are
 * reported, not gated.
 */
import { existsSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { chromium } from '@playwright/test';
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
  type Delivery,
} from './load/scenarios.ts';
import { buildEsmApp, removeBuild, serve } from './load/serve.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: path.resolve(import.meta.dirname, '../../..') },
    out: { type: 'string', default: 'page-load-results' },
    baseline: { type: 'string' },
    commit: { type: 'string', default: 'working-tree' },
    samples: { type: 'string', default: '5' },
    deliveries: { type: 'string' },
    figures: { type: 'string' },
    profiles: { type: 'string' },
    visits: { type: 'string' },
    'cpu-profile': { type: 'string', default: 'script.line.desktop.first' },
    gpu: { type: 'boolean', default: false },
    'print-requests': { type: 'boolean', default: false },
    /** Never fail: for CI's baseline run, measured with the head's harness and ledger. */
    'record-only': { type: 'boolean', default: false },
  },
});

const samples = Number(values.samples);
if (!Number.isSafeInteger(samples) || samples < 3) throw new Error('Use at least 3 samples');
const root = realpathSync(path.resolve(values.root));
const distDir = path.join(root, 'packages/holochart/dist');
if (!existsSync(path.join(distDir, 'holochart.iife.min.js')))
  throw new Error(`${distDir} has no script build: run \`pnpm build:packages\` first.`);

const deliveries = pick(values.deliveries, DELIVERIES, 'delivery');
const specs = cases(
  deliveries,
  pick(values.figures, FIGURES, 'figure'),
  pick(values.profiles, PROFILES, 'profile'),
  pick(values.visits, VISITS, 'visit'),
);
const profileId = values['cpu-profile'] === 'none' ? undefined : (values['cpu-profile'] as CaseId);
if (profileId) parseCaseId(profileId);

async function main(): Promise<void> {
  const needsEsm = specs.some((s) => s.delivery === 'esm') || profileId?.startsWith('esm.');
  console.log(needsEsm ? 'Building the ESM app with Vite…' : 'Script tag only.');
  const esm = needsEsm ? await buildEsmApp(root) : undefined;
  const server = await serve(distDir, esm);
  const args = [
    ...(values.gpu
      ? ['--enable-gpu', '--ignore-gpu-blocklist']
      : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
    '--disable-renderer-backgrounding',
    '--disable-background-timer-throttling',
    '--disable-backgrounding-occluded-windows',
  ];
  const browser = await chromium.launch({ args });
  const launch = { browser, args };
  try {
    const renderer = await webglRenderer(browser);
    if (!values.gpu && !/swiftshader/i.test(renderer))
      throw new Error(`Expected SwiftShader, got ${renderer}`);
    // One unrecorded load per delivery warms the OS file cache and the server's compressed bodies.
    for (const delivery of new Set(specs.map((s) => s.delivery)) as Set<Delivery>) {
      const warm = specs.find((s) => s.delivery === delivery)!;
      await measure(launch, server, { ...warm, visit: 'first', profile: 'desktop' });
    }
    const results = new Map<CaseId, LoadCase>(specs.map((s) => [s.id, { id: s.id, samples: [] }]));
    // Rounds over every case, so slow drift in the machine spreads across cases evenly.
    for (let round = 0; round < samples; round++) {
      for (const spec of specs)
        results.get(spec.id)!.samples.push(await measure(launch, server, spec));
      console.log(`Round ${round + 1}/${samples} done`);
    }
    const report: LoadReport = {
      version: 1,
      kind: 'page-load',
      date: new Date().toISOString(),
      commit: values.commit,
      machine: {
        cpu: os.cpus()[0]?.model ?? 'unknown',
        os: `${os.platform()} ${os.release()}`,
        arch: os.arch(),
        browser: `chromium ${browser.version()}`,
        renderer,
      },
      cases: [...results.values()],
    };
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
    const baseline: unknown = values.baseline
      ? JSON.parse(readFileSync(values.baseline, 'utf8'))
      : undefined;
    if (baseline !== undefined) validateReport(baseline);
    const timings = compareTimings(report, baseline);
    const requests = checkRequests(report);
    const out = path.resolve(values.out);
    mkdirSync(out, { recursive: true });
    writeFileSync(path.join(out, 'page-load.json'), `${JSON.stringify(report, null, 2)}\n`);
    writeFileSync(path.join(out, 'page-load.md'), markdown(report, timings, requests));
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
    console.log(`Wrote ${path.join(out, 'page-load.md')}`);
    if (!values['record-only'] && failed(timings, requests, baseline !== undefined))
      process.exitCode = 1;
  } finally {
    await browser.close();
    await server.close();
    if (esm) removeBuild(esm.dir);
  }
}

main().catch((error: unknown) => {
  console.error(error);
  process.exitCode = 1;
});
