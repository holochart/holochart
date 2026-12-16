import path from 'node:path';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
const root = path.resolve(import.meta.dirname, '../..');
const file = (p: string) => `/@fs/${root}/${p}`;
async function blank(page: Page, csp?: string) {
  await page.route('**/3d-worker-test.html', (route) =>
    route.fulfill({
      contentType: 'text/html',
      body: '<!doctype html><html><body></body></html>',
      ...(csp ? { headers: { 'content-security-policy': csp } } : {}),
    }),
  );
  await page.goto('/3d-worker-test.html');
}

for (const type of ['isosurface', 'streamtube'] as const) {
  test(`packaged 3D worker runs ${type} under strict CSP with private buffers and matching bytes`, async ({
    page,
  }) => {
    await blank(
      page,
      "default-src 'self'; script-src 'self'; worker-src 'self'; connect-src 'self' ws:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'none'",
    );
    const report = await page.evaluate(
      async ({ coreUrl, runtimeUrl, traceUrl, workerUrl, type }) => {
        const core = (await import(
          /* @vite-ignore */ coreUrl
        )) as typeof import('../../packages/core/src/index.ts');
        const rt = (await import(
          /* @vite-ignore */ runtimeUrl
        )) as typeof import('../../packages/runtime/src/index.ts');
        const traces = (await import(
          /* @vite-ignore */ traceUrl
        )) as typeof import('../../packages/traces-3d/src/index.ts');
        core.registerBuiltinColors();
        traces.set3DWorkerUrl(workerUrl);
        const warnings: string[] = [];
        console.warn = (...values: unknown[]) => {
          warnings.push(values.join(' '));
        };
        const n = 14,
          len = n ** 3,
          x = new Float32Array(len),
          y = new Float32Array(len),
          z = new Float32Array(len),
          value = new Float32Array(len);
        for (let q = 0; q < len; q++) {
          x[q] = q % n;
          y[q] = Math.floor(q / n) % n;
          z[q] = Math.floor(q / n / n);
          value[q] = x[q]! + y[q]! + z[q]!;
        }
        const u = Float32Array.from(x, (n) => 0.1 * n),
          v = Float32Array.from(y, (n) => 1 + 0.2 * n),
          w = Float32Array.from(z, (n) => 0.05 * n);
        const reg = rt.createChartRegistry().register(...traces.traces3d);
        const full = core.supplyDefaults(
          {
            data: [
              {
                type,
                x,
                y,
                z,
                ...(type === 'streamtube'
                  ? { u, v, w, maxdisplayed: 32 }
                  : {
                      value,
                      isomin: 8,
                      isomax: 23,
                      surface: { count: 2, fill: 0.5 },
                    }),
              },
            ],
          },
          reg.core,
        );
        const ctx = { fullLayout: full.fullLayout, index: 0, xaxis: undefined, yaxis: undefined };
        const module = type === 'streamtube' ? traces.streamtube : traces.isosurface;
        const expected = await module.calc!(full.fullData[0]!, { ...ctx, worker: false });
        const actual = await module.calc!(full.fullData[0]!, { ...ctx, worker: true });
        const same = (a: ArrayBufferLike, b: ArrayBufferLike) => {
          const av = new Uint8Array(a),
            bv = new Uint8Array(b);
          return av.length === bv.length && av.every((v, i) => v === bv[i]);
        };
        const positions = (calc: typeof actual) =>
          'streams' in calc ? calc.streams.position : calc.mesh!.x;
        const indices = (calc: typeof actual) =>
          'streams' in calc ? calc.streams.offsets : calc.mesh!.triangles;
        return {
          matches:
            same(positions(actual).buffer, positions(expected).buffer) &&
            same(indices(actual).buffer, indices(expected).buffer),
          sourceBytes: (type === 'streamtube' ? u : value).byteLength,
          count: 'streams' in actual ? actual.count : actual.mesh!.count,
          warnings,
        };
      },
      {
        type,
        coreUrl: file('packages/core/src/index.ts'),
        runtimeUrl: file('packages/runtime/src/index.ts'),
        traceUrl: file('packages/traces-3d/src/index.ts'),
        workerUrl: file('packages/traces-3d/dist/calc-worker.js'),
      },
    );
    expect(report.matches).toBe(true);
    expect(report.count).toBeGreaterThan(0);
    expect(report.sourceBytes).toBe(14 ** 3 * 4);
    expect(report.warnings).toEqual([]);
    expect(page.workers().map((worker) => worker.url())).toEqual([
      expect.stringContaining('traces-3d/dist/calc-worker.js'),
    ]);
  });
}

for (const type of [
  'isosurface',
  'isosurface-smooth',
  'volume-isosurfaces',
  'volume-smooth',
  'volume-raymarch',
  'streamtube',
]) {
  test(`Vite worker first draw and export match synchronous ${type} pixels`, async ({ page }) => {
    await blank(page);
    const report = await page.evaluate(
      async ({ url, type }) => {
        const hc = (await import(
          /* @vite-ignore */ url
        )) as typeof import('../../packages/holochart/src/index.ts');
        const warnings: string[] = [];
        console.warn = (...values: unknown[]) => {
          warnings.push(values.join(' '));
        };
        const n = 8,
          len = n ** 3,
          x = new Float32Array(len),
          y = new Float32Array(len),
          z = new Float32Array(len),
          value = new Float32Array(len);
        for (let q = 0; q < len; q++) {
          x[q] = q % n;
          y[q] = Math.floor(q / n) % n;
          z[q] = Math.floor(q / n / n);
          value[q] = x[q]! + y[q]! + z[q]!;
        }
        const image = async (worker: boolean) => {
          const div = document.createElement('div');
          document.body.append(div);
          const fields = {
            x,
            y,
            z,
            coloraxis: 'coloraxis' as const,
          };
          const scalar = {
            value,
            isomin: 4,
            isomax: 16,
            surface: { count: 2 },
            flatshading: !type.endsWith('-smooth'),
          };
          const trace =
            type === 'streamtube'
              ? {
                  ...fields,
                  type: 'streamtube' as const,
                  u: Float32Array.from(x, (n) => 0.1 * n),
                  v: Float32Array.from(y, (n) => 1 + 0.2 * n),
                  w: Float32Array.from(z, (n) => 0.05 * n),
                  maxdisplayed: 32,
                }
              : type.startsWith('isosurface')
                ? { ...fields, ...scalar, type: 'isosurface' as const }
                : {
                    ...fields,
                    ...scalar,
                    type: 'volume' as const,
                    render:
                      type === 'volume-raymarch' ? ('raymarch' as const) : ('isosurfaces' as const),
                  };
          const chart = hc.createChart(div, {
            data: [trace],
            layout: { width: 420, height: 300 },
            config: { worker, staticPlot: true },
          });
          try {
            await chart.ready;
            const frames = [await chart.toImage({ width: 420, height: 300, format: 'png' })];
            if (type === 'isosurface') {
              for (const opacity of [0.5, 1]) {
                await chart.restyle({ opacity }, [0]);
                chart.three.root.renderNow();
                frames.push(chart.three.root.canvas.toDataURL());
              }
            }
            return frames;
          } finally {
            chart.destroy();
            div.remove();
          }
        };
        return { expected: await image(false), actual: await image(true), warnings };
      },
      { url: file('packages/holochart/src/index.ts'), type },
    );
    expect(report.actual).toEqual(report.expected);
    expect(report.warnings.filter((w) => /3D calc.*worker|worker.*fallback/i.test(w))).toEqual([]);
    expect(
      page.workers().some((worker) => worker.url().includes('traces-3d/src/worker/calc-worker.ts')),
    ).toBe(true);
  });
}

for (const type of ['isosurface', 'streamtube'] as const) {
  test(`the 3D IIFE add-on loads ${type} calc and worker only on request`, async ({ page }) => {
    await blank(page);
    for (const name of [
      'holochart.iife.min.js',
      'holochart-3d.iife.min.js',
      'holochart-3d-calc.js',
      'holochart-3d-worker.js',
    ]) {
      await page.route(`**/packages/holochart/dist/${name}`, (route) =>
        route.fulfill({
          contentType: 'application/javascript',
          body: readFileSync(path.join(root, 'packages/holochart/dist', name), 'utf8'),
        }),
      );
    }
    await page.addScriptTag({ url: file('packages/holochart/dist/holochart.iife.min.js') });
    await page.addScriptTag({ url: file('packages/holochart/dist/holochart-3d.iife.min.js') });
    const report = await page.evaluate(async (type) => {
      const hc = (
        window as unknown as { Holochart: typeof import('../../packages/holochart/src/index.ts') }
      ).Holochart;
      const warnings: string[] = [];
      console.warn = (...values: unknown[]) => {
        warnings.push(values.join(' '));
      };
      const image = async (worker: boolean) => {
        const div = document.createElement('div');
        document.body.append(div);
        const x = [0, 1, 0, 1, 0, 1, 0, 1],
          y = [0, 0, 1, 1, 0, 0, 1, 1],
          z = [0, 0, 0, 0, 1, 1, 1, 1],
          value = [0, 1, 2, 3, 4, 5, 6, 7];
        const chart = hc.createChart(div, {
          data: [
            {
              type,
              x,
              y,
              z,
              ...(type === 'streamtube'
                ? {
                    u: x.map((n) => 0.1 * n),
                    v: y.map((n) => 1 + 0.2 * n),
                    w: z.map((n) => 0.05 * n),
                    maxdisplayed: 32,
                  }
                : { value, isomin: 1, isomax: 5 }),
            },
          ],
          layout: { width: 420, height: 300 },
          config: { worker, staticPlot: true },
        });
        try {
          await chart.ready;
          return await chart.toImage({ width: 420, height: 300, format: 'png' });
        } finally {
          chart.destroy();
          div.remove();
        }
      };
      const expected = await image(false),
        loadedBefore = performance
          .getEntriesByType('resource')
          .some((entry) => entry.name.includes('holochart-3d-calc.js'));
      return { expected, actual: await image(true), loadedBefore, warnings };
    }, type);
    expect(report.actual).toBe(report.expected);
    expect(report.loadedBefore).toBe(false);
    expect(report.warnings.filter((w) => /3D calc.*worker|worker.*fallback/i.test(w))).toEqual([]);
    expect(page.workers().some((worker) => worker.url().includes('holochart-3d-worker.js'))).toBe(
      true,
    );
  });
}

test('profiles input delay during a representative 256³ isosurface first draw', async ({
  page,
}, info) => {
  test.skip(
    process.env.HOLOCHART_WORKER_LATENCY_PROBE !== '1',
    'Manual large-field acceptance probe; keep its result separate from pixel fixtures.',
  );
  test.setTimeout(240_000);
  await blank(page);
  const profiler = await page.context().newCDPSession(page);
  await profiler.send('Profiler.enable');
  await profiler.send('Profiler.start');
  const report = await page.evaluate(
    async ({ url, textEngineUrl, cpuSdf }) => {
      const hc = (await import(
        /* @vite-ignore */ url
      )) as typeof import('../../packages/holochart/src/index.ts');
      if (cpuSdf) {
        const engine = (await import(
          /* @vite-ignore */ textEngineUrl
        )) as typeof import('../../packages/render/src/primitives/text-engine.ts');
        const troika = await engine.loadTextEngine();
        Object.defineProperty(troika.Text.prototype, 'gpuAccelerateSDF', {
          get: () => false,
          set: () => undefined,
          configurable: true,
        });
      }

      const n = 256,
        len = n ** 3,
        x = new Float32Array(len),
        y = new Float32Array(len),
        z = new Float32Array(len),
        value = new Float32Array(len);
      for (let q = 0; q < len; q++) {
        x[q] = ((q % n) * 2) / (n - 1) - 1;
        y[q] = ((Math.floor(q / n) % n) * 2) / (n - 1) - 1;
        z[q] = (Math.floor(q / n / n) * 2) / (n - 1) - 1;
        value[q] = x[q]! ** 2 + y[q]! ** 2 + z[q]! ** 2;
      }
      const div = document.createElement('div');
      document.body.append(div);
      const delays: number[] = [];
      let last = performance.now();
      const timer = setInterval(() => {
        const now = performance.now();
        delays.push(Math.max(0, now - last - 4));
        last = now;
      }, 4);
      const started = performance.now();
      const chart = hc.createChart(div, {
        data: [
          {
            type: 'isosurface',
            x,
            y,
            z,
            value,
            isomin: 0.3,
            isomax: 1.2,
            surface: { count: 2 },
            lighting: { facenormalsepsilon: 0 },
          },
        ],
        layout: { width: 420, height: 300 },
        config: { worker: true, staticPlot: true },
      });
      try {
        await chart.ready;
        await new Promise((resolve) => setTimeout(resolve, 12));
        const elapsed = performance.now() - started;
        const calc = chart.getCalcdata(
          0,
        ) as import('../../packages/traces-3d/src/isosurface/calc.ts').IsoCalc;
        const gl = chart.three.renderer.getContext(),
          ext = gl.getExtension('WEBGL_debug_renderer_info');
        const sorted = [...delays].sort((a, b) => a - b);
        return {
          date: new Date().toISOString(),
          kind: '256³ isosurface first-draw event-loop delay',
          sdf: cpuSdf ? 'troika-cpu-worker-override' : 'production-cpu-atlas',
          browser: navigator.userAgent,
          renderer: ext
            ? String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
            : String(gl.getParameter(gl.RENDERER)),
          samples: len,
          vertices: calc.mesh?.count ?? 0,
          triangles: (calc.mesh?.triangles.length ?? 0) / 3,
          sourceBytes: value.byteLength,
          elapsed,
          maxDelay: Math.max(...delays),
          p95Delay: sorted[Math.floor(sorted.length * 0.95)],
          delaySamples: delays,
          scope:
            'Source Vite build, SwiftShader. Input generation precedes measurement; createChart, input copying, worker calc, GPU preparation and the settled first draw are included. Timer delay is a proxy for main-thread input blocking, not an OS pointer measurement.',
        };
      } finally {
        clearInterval(timer);
        chart.destroy();
        div.remove();
      }
    },
    {
      url: file('packages/holochart/src/index.ts'),
      textEngineUrl: file('packages/render/src/primitives/text-engine.ts'),
      cpuSdf: process.env.HOLOCHART_CPU_SDF_PROBE === '1',
    },
  );
  const { profile } = await profiler.send('Profiler.stop');
  const profilePath = info.outputPath('256-cubed-main-thread.cpuprofile');
  mkdirSync(path.dirname(profilePath), { recursive: true });
  writeFileSync(profilePath, JSON.stringify(profile));
  await info.attach('256-cubed-main-thread.cpuprofile', {
    body: JSON.stringify(profile),
    contentType: 'application/json',
  });
  await info.attach('256-cubed-first-draw.json', {
    body: JSON.stringify(report, null, 2),
    contentType: 'application/json',
  });
  writeFileSync(info.outputPath('256-cubed-first-draw.json'), JSON.stringify(report, null, 2));
  console.log(`[3d-worker-latency] ${JSON.stringify(report)}`);
  expect(report.vertices).toBeGreaterThan(100_000);
  expect(report.sourceBytes).toBe(256 ** 3 * 4);
  expect(report.maxDelay).toBeLessThan(50);
});
