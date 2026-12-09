import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  attribute,
  decodeMappings,
  decodeSourceMappings,
  packageOf,
  shortSource,
  sourceAt,
} from './attribution.ts';
import { checkLedger, LOAD_BUDGET, STARTUP_REQUESTS, type RequestEntry } from './policy.ts';
import {
  checkRequests,
  compareTimings,
  failed,
  markdown,
  median,
  normalizeRequest,
  parseCaseId,
  requestsOf,
  validateReport,
  type LoadReport,
  type LoadSample,
} from './report.ts';
import { cases, FIGURES, pick, PROFILES } from './scenarios.ts';
import { esmPage, scriptPage, serve } from './serve.ts';

const MACHINE = {
  cpu: 'same',
  os: 'linux',
  arch: 'x64',
  browser: 'chromium 1',
  renderer: 'SwiftShader',
};

function sample(total: number, requests: Record<string, number> = {}): LoadSample {
  return {
    phases: { html: 0, download: 1, parseRun: 2, create: 3, ready: total - 10, frame: 4, total },
    transferBytes: 1000,
    longTasks: { count: 1, totalMs: 60, maxMs: 60 },
    cls: 0,
    requests,
  };
}

function report(total: number, ids = ['script.line.desktop.first'], requests = {}): LoadReport {
  return {
    version: 1,
    kind: 'page-load',
    commit: 'test',
    date: '2026-12-08',
    machine: { ...MACHINE },
    cases: ids.map((id) => ({
      id: id as never,
      samples: [sample(total, requests), sample(total + 2, requests), sample(total - 2, requests)],
    })),
  };
}

describe('page-load scenarios', () => {
  it('names every case by delivery, figure, profile and visit', () => {
    const all = cases();
    expect(all).toHaveLength(2 * Object.keys(FIGURES).length * 2);
    expect(all.every((c) => c.profile === 'desktop')).toBe(true);
    expect(parseCaseId('esm.heatmap.slow-4g.repeat')).toEqual({
      delivery: 'esm',
      figure: 'heatmap',
      profile: 'slow-4g',
      visit: 'repeat',
    });
    expect(() => parseCaseId('script.line.desktop')).toThrow();
    expect(() => parseCaseId('script.nope.desktop.first')).toThrow();
    expect(pick('desktop,fast-4g', PROFILES, 'profile')).toEqual(['desktop', 'fast-4g']);
    expect(() => pick('3g', PROFILES, 'profile')).toThrow(/Unknown profile "3g"/);
  });

  it('builds pages whose figure JSON cannot end the script block', () => {
    const page = scriptPage('line');
    expect(page).toContain('src="/dist/holochart.iife.min.js"');
    expect(page.indexOf('__pageLoad =')).toBeLessThan(page.indexOf('holochart.iife.min.js'));
    const html = '<script type="application/json" id="figure"><!--holochart-figure--></script>';
    expect(esmPage(html, 'bar')).toContain('"type":"bar"');
    expect(JSON.stringify(FIGURES.scatter.figure.data[0]!.x).length).toBeGreaterThan(10_000);
  });

  it('adds an early poster hint, defers classic startup, and leaves no-poster pages alone', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'holochart-load-fixture-'));
    const poster = '<svg xmlns="http://www.w3.org/2000/svg"/>';
    const fragment =
      '<div class="holochart-poster-host"><img data-holochart-poster src="./line.svg" alt="Line"></div>';
    const esm = {
      dir,
      html: '<title>Bench</title><script type="module"></script><div id="chart" style="width:640px;height:400px"></div><!--holochart-figure-->',
    };
    const server = await serve(dir, esm, 0, {
      dir,
      figures: { line: { html: fragment, href: '/posters/line.svg' } },
    });
    try {
      await writeFile(join(dir, 'line.svg'), poster);
      const get = (path: string) => fetch(server.origin + path);
      const [classic, esmPage, unchanged, svg] = await Promise.all([
        get('/page/script/line').then((res) => res.text()),
        get('/page/esm/line').then((res) => res.text()),
        get('/page/script/bar').then((res) => res.text()),
        get('/posters/line.svg'),
      ]);
      expect(classic).toContain('<script defer src="/dist/holochart.iife.min.js">');
      for (const html of [classic, esmPage]) {
        const hint =
          '<link rel="preload" as="image" fetchpriority="high" href="/posters/line.svg">';
        expect(html).toContain(hint);
        expect(html.indexOf(hint)).toBeLessThan(html.indexOf('<script'));
        expect(html).toContain('elementtiming="initial-poster"');
        expect(html).toContain('src="/posters/line.svg"');
      }
      expect(unchanged).toBe(scriptPage('bar'));
      expect(svg.headers.get('content-type')).toBe('image/svg+xml');
      expect(await svg.text()).toBe(poster);
    } finally {
      await server.close();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('page-load requests', () => {
  const origin = 'http://127.0.0.1:4000';
  it('normalizes hashes, blobs and other origins', () => {
    expect(normalizeRequest(`${origin}/esm/assets/index-Bx3_k9aZ.js?v=1`, 'script', origin)).toBe(
      'esm/assets/*.js',
    );
    expect(normalizeRequest(`${origin}/dist/view3d-PW1gAFI3.js`, 'script', origin)).toBe(
      'dist/view3d-[hash].js',
    );
    expect(
      normalizeRequest(`${origin}/esm/assets/regular-C4zhrGOD-B4yO57-w.woff2`, 'font', origin),
    ).toBe('esm/assets/regular-[hash].woff2');
    expect(normalizeRequest(`${origin}/dist/holochart.iife.min.js`, 'script', origin)).toBe(
      'dist/holochart.iife.min.js',
    );
    expect(normalizeRequest(`${origin}/dist/fonts/texgyreheros-regular.otf`, 'font', origin)).toBe(
      'dist/fonts/texgyreheros-regular.otf',
    );
    expect(normalizeRequest(`${origin}/esm/assets/a-12345678.js.map`, 'other', origin)).toBe(
      'esm/assets/a-[hash].js.map',
    );
    expect(normalizeRequest('blob:http://127.0.0.1:4000/5f75d17d', 'script', origin)).toBe(
      'blob:script',
    );
    expect(normalizeRequest('https://cdn.example/x.js', 'script', origin)).toBe(
      'external:cdn.example',
    );
  });

  it('takes the most times a request was made in any sample', () => {
    const r = report(100);
    r.cases[0]!.samples = [sample(1, { a: 1, b: 2 }), sample(1, { a: 2 }), sample(1, { c: 1 })];
    expect([...requestsOf(r.cases[0]!)]).toEqual([
      ['a', 2],
      ['b', 2],
      ['c', 1],
    ]);
  });

  it('fails a new or more frequent request and flags one that is gone', () => {
    const entry = (request: string, count: number): RequestEntry => ({
      request,
      count,
      date: '2026-12-08',
      cause: 'A test entry with a long enough cause.',
    });
    const ledger = { 'script.line': [entry('a.js', 1), entry('font.otf', 2), entry('gone.js', 1)] };
    const head = report(100, ['script.line.desktop.first', 'script.line.desktop.repeat'], {
      'a.js': 2,
      'font.otf': 1,
      'new.js': 1,
    });
    const findings = checkRequests(head, ledger);
    expect(findings.map((f) => [f.request, f.status])).toEqual([
      ['a.js', 'fail'],
      ['new.js', 'fail'],
      ['font.otf', 'warn'],
      ['gone.js', 'warn'],
    ]);
    expect(
      checkRequests(
        report(100, ['script.line.desktop.first'], { 'a.js': 1, 'font.otf': 2, 'gone.js': 1 }),
        ledger,
      ),
    ).toEqual([]);
  });

  it('does not miss a start-up request exclusive to a throttled first visit', () => {
    const head = report(100, [
      'script.line.desktop.first',
      'script.line.fast-4g.first',
      'script.line.slow-4g.repeat',
    ]);
    head.cases[1]!.samples[0]!.requests = { 'extra.js': 1 };
    head.cases[2]!.samples[0]!.requests = { 'repeat.js': 1 };
    expect(checkRequests(head, { 'script.line': [] })).toEqual([
      expect.objectContaining({ request: 'extra.js', status: 'fail' }),
    ]);
  });

  it('requires a dated, named cause and one entry per request', () => {
    expect(checkLedger()).toEqual([]);
    for (const entries of Object.values(STARTUP_REQUESTS))
      expect(entries.length).toBeGreaterThan(0);
    const bad = {
      'script.line': [
        { request: 'x', count: 0, date: 'today', cause: 'short' },
        { request: 'x', count: 1, date: '2026-12-08', cause: 'x'.repeat(30) },
      ],
    };
    expect(checkLedger(bad)).toEqual([
      'script.line: x needs a positive count',
      'script.line: x needs a date',
      'script.line: x needs a named cause',
      'script.line: x is listed twice',
    ]);
  });
});

describe('page-load timing comparison', () => {
  it('records without a baseline and refuses a verdict across machines', () => {
    expect(compareTimings(report(300))[0]).toMatchObject({ status: 'unmeasured', baseTotal: null });
    const other = report(300);
    other.machine.cpu = 'other';
    expect(compareTimings(report(400), other)[0]!.reason).toMatch(/Different machine/);
  });

  it('fails only when both the milliseconds and the ratio are over', () => {
    const base = report(300);
    const cmp = (total: number) => compareTimings(report(total), base)[0]!.status;
    expect(cmp(305)).toBe('pass');
    expect(cmp(250)).toBe('pass');
    expect(cmp(330)).toBe('warn'); // 10%, but only 30 ms
    expect(cmp(300 + LOAD_BUDGET.ms)).toBe('fail'); // 50 ms and 16.7%
    const slow = report(1000);
    expect(compareTimings(report(1060), slow)[0]!.status).toBe('warn'); // 60 ms, but only 6%
    expect(compareTimings(report(1100), slow)[0]!.status).toBe('fail');
  });

  it('reports throttled profiles without gating them', () => {
    const ids = ['script.line.slow-4g.first'];
    const c = compareTimings(report(5000, ids), report(3000, ids))[0]!;
    expect(c.status).toBe('report');
    expect(failed([c], [], true)).toBe(false);
  });

  it('fails when a gated case has no baseline to compare with', () => {
    const head = report(300, ['script.line.desktop.first', 'esm.line.desktop.first']);
    const timings = compareTimings(head, report(300));
    expect(timings.map((t) => t.status)).toEqual(['pass', 'unmeasured']);
    expect(failed(timings, [], true)).toBe(true);
    expect(failed(compareTimings(head), [], false)).toBe(false);
  });

  it('validates reports and writes the comment', () => {
    expect(() => validateReport({ version: 1 })).toThrow();
    const bad = report(300);
    bad.cases[0]!.samples[0]!.phases.total = Number.NaN;
    expect(() => validateReport(bad)).toThrow(/Invalid page-load sample/);
    expect(median([3, 1, 2])).toBe(2);
    expect(median([4, 1, 2, 3])).toBe(2.5);
    const head = report(400);
    head.profile = {
      case: 'script.line.desktop.first',
      totalMs: 100,
      packages: [['three', 40]],
      files: [['three/build/three.module.js', 40]],
    };
    const md = markdown(head, compareTimings(head, report(300)), []);
    expect(md).toContain('<!-- holochart-page-load-report -->');
    expect(md).toContain('| script.line.desktop.first |');
    expect(md).toContain('+100 (33.3%)');
    expect(md).toContain('| three | 40.0% |');
  });
});

describe('page-load attribution', () => {
  // Two sources; line 0 maps column 0 → a.ts, column 10 → b.ts; line 1 is unmapped.
  const map = {
    sources: [
      '../../render/src/a.ts',
      '../node_modules/.pnpm/three@1/node_modules/three/build/three.module.js',
    ],
    mappings: 'AAAA,UCAA;',
  };

  it('decodes mappings and finds the source at a column', () => {
    const lines = decodeMappings(map.mappings);
    expect(lines[0]).toEqual([
      [0, 0],
      [10, 1],
    ]);
    expect(sourceAt(map, lines, 0, 5)).toBe('../../render/src/a.ts');
    expect(sourceAt(map, lines, 0, 99)).toBe(map.sources[1]);
    expect(sourceAt(map, lines, 1, 0)).toBeUndefined();
    expect(() => decodeMappings('A!')).toThrow();
  });

  it('tracks original lines across generated lines and leaves unmapped source indexes empty', () => {
    expect([...decodeSourceMappings('AACE,EACA;A;AADA')]).toEqual([
      [
        [0, 0, 1],
        [2, 0, 2],
      ],
      [[0, -1, 2]],
      [[0, 0, 1]],
    ]);
  });

  it('names packages and short paths', () => {
    expect(packageOf('../../render/src/a.ts')).toBe('render');
    expect(packageOf(map.sources[1]!)).toBe('three');
    expect(packageOf('../../../node_modules/.pnpm/@scope+x@1/node_modules/@scope/x/a.js')).toBe(
      '@scope/x',
    );
    expect(packageOf('/home/u/holochart/packages/core/dist/index.js')).toBe('core');
    expect(packageOf('../src/iife.ts')).toBe('holochart');
    expect(shortSource(map.sources[1]!)).toBe('three/build/three.module.js');
    expect(shortSource('../../render/src/a.ts')).toBe('render/src/a.ts');
  });

  it('attributes self time through the map, by package and by file', () => {
    const url = 'http://x/dist/app.js';
    const frame = (functionName: string, u: string, columnNumber: number) => ({
      functionName,
      url: u,
      lineNumber: 0,
      columnNumber,
    });
    const profile = {
      nodes: [
        { id: 1, callFrame: frame('(program)', '', 0) },
        { id: 2, callFrame: frame('f', url, 2) },
        { id: 3, callFrame: frame('g', url, 12) },
        { id: 4, callFrame: frame('h', 'http://x/other.js', 0) },
      ],
      samples: [2, 3, 3, 1, 4],
      timeDeltas: [0, 1000, 2000, 3000, 4000, 5000],
    };
    const result = attribute(profile, new Map([[url, map]]));
    // Each sample lasts until the next one: 1, 2, 3, 4 and 5 ms.
    expect(result.totalMs).toBe(15);
    expect(Object.fromEntries(result.packages)).toEqual({
      render: 1,
      three: 5,
      '(program)': 4,
      'other.js': 5,
    });
    expect(result.files.get('render/src/a.ts')).toBe(1);
  });
});
