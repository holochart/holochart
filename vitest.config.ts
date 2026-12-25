import { existsSync, readdirSync } from 'node:fs';
import { defineConfig } from 'vitest/config';
import { scriptAssetBasePlugin } from './scripts/build/script-asset-base.ts';
import { isTextEngineError } from './tests/setup/troika-errors.ts';

const NINETY = { lines: 90, functions: 90, branches: 90, statements: 90 };
const TRACE_CALC = { lines: 85, functions: 85, branches: 85, statements: 85 };

// Keep the existing floors and round the new ones below the lower Node 22 / Node 26 measurement.
// Browser-only paths also have Playwright coverage. Locales ship data and have no callable paths.
const packageFloors = {
  components: { lines: 81, functions: 80, branches: 70, statements: 78 },
  core: NINETY,
  export: { lines: 61, functions: 63, branches: 48, statements: 60 },
  express: { lines: 97, functions: 98, branches: 89, statements: 95 },
  holochart: { lines: 37, functions: 33, branches: 24, statements: 35 },
  locales: { lines: 95, statements: 95 },
  mcp: { lines: 69, functions: 75, branches: 47, statements: 65 },
  render: NINETY,
  runtime: NINETY,
  themes: { lines: 97, functions: 98, branches: 84, statements: 96 },
  'traces-3d': { lines: 72, functions: 69, branches: 62, statements: 71 },
  'traces-basic': { lines: 90, functions: 89, branches: 81, statements: 88 },
  'traces-finance': { lines: 92, functions: 93, branches: 76, statements: 90 },
  'traces-geo': { lines: 94, functions: 92, branches: 86, statements: 93 },
  'traces-graph': { lines: 93, functions: 91, branches: 86, statements: 92 },
  'traces-hier': { lines: 88, functions: 83, branches: 73, statements: 86 },
  'traces-map': { lines: 16, functions: 11, branches: 14, statements: 15 },
  'traces-sci': { lines: 66, functions: 72, branches: 58, statements: 64 },
  'traces-stats': { lines: 90, functions: 88, branches: 78, statements: 88 },
};

const packageRoot = new URL('./packages/', import.meta.url);
const sourcePackages = readdirSync(packageRoot).filter(
  (name) =>
    existsSync(new URL(`${name}/package.json`, packageRoot)) &&
    existsSync(new URL(`${name}/src/`, packageRoot)),
);
const missingFloors = sourcePackages.filter((name) => !Object.hasOwn(packageFloors, name));
if (missingFloors.length)
  throw new Error(`Missing unit coverage floors for packages: ${missingFloors.join(', ')}`);

/** Every `packages/traces-*`, so a new trace package gets the calc threshold without an edit here. */
const tracePackages = sourcePackages.filter((name) => name.startsWith('traces-'));

export default defineConfig({
  // The classic script's loaders import a module that only its build makes.
  plugins: [scriptAssetBasePlugin()],
  resolve: {
    // Resolve workspace packages to their TypeScript sources (see package.json "source" export condition).
    conditions: ['source'],
  },
  // Tests run in Vite's SSR environment, which has its own resolve conditions; without these,
  // workspace packages resolve to their (possibly stale or missing) dist builds.
  ssr: {
    resolve: {
      conditions: ['source'],
      externalConditions: ['source'],
    },
  },
  test: {
    include: [
      'packages/*/src/**/*.test.ts',
      'packages/*/test/**/*.test.ts',
      'tools/*/src/**/*.test.ts',
      // Repo tooling: lint rules, visual-diff helpers (Playwright specs are *.spec.ts, not run here).
      'tests/**/*.test.ts',
    ],
    environment: 'node',
    // Keep transformed modules across test processes. CI restores this same directory.
    fsModuleCache: true,
    fsModuleCachePath: 'node_modules/.vitest-cache',
    // fast-check seeding (plan E20.1): FC_SEED / FC_PATH, seeds and replay commands on failure.
    // Known-flaky tests (tests/known-flaky.ts) get retries and a note when they still fail.
    setupFiles: [
      'tests/property/setup.ts',
      'tests/setup/jsdom-canvas.ts',
      'tests/flaky/vitest-setup.ts',
    ],
    // The schema property suites take ~0.2–1 s each alone, but a full parallel run on a busy
    // machine stretched them past Vitest's 5 s default (timeouts, not property failures; the
    // setup file prints their seeds). Hangs are still caught.
    testTimeout: 30_000,
    // troika fails inside its own chains where it cannot typeset (Node, jsdom): see the helper.
    onUnhandledError: (error) => (isTextEngineError(error) ? false : undefined),
    coverage: {
      provider: 'v8',
      include: ['packages/*/src/**/*.ts'],
      exclude: [
        '**/*.test.ts',
        '**/index.ts',
        '**/*.glsl.ts',
        '**/*.d.ts',
        '**/__fixtures__/**',
        '**/__testing__/**',
      ],
      reporter: ['text', 'html', 'lcov', 'json-summary'],
      reportsDirectory: 'coverage',
      // Plan E20.1 targets, backlog S2.7. Each glob is checked on its own, over all its files.
      thresholds: {
        ...Object.fromEntries(
          Object.entries(packageFloors).map(([name, floors]) => [
            `packages/${name}/src/**/*.ts`,
            floors,
          ]),
        ),
        // The chart pipeline is checked module by module after V2-B1's extraction: a well-tested
        // calc or layout stage must not hide gaps in promise settling or mount cleanup.
        'packages/runtime/src/chart.ts': NINETY,
        'packages/runtime/src/worker/**/*.ts': { ...NINETY, perFile: true },
        'packages/runtime/src/pipeline/**/*.ts': { ...NINETY, perFile: true },
        'packages/runtime/src/contracts/**/*.ts': { ...NINETY, perFile: true },
        'packages/runtime/src/fx/interaction.ts': NINETY,
        'packages/runtime/src/fx/interactions/**/*.ts': { ...NINETY, perFile: true },
        'packages/runtime/src/fx/keyboard*.ts': { ...NINETY, perFile: true },
        'packages/runtime/src/anim/animation.ts': NINETY,
        // Trace calc modules (`calc.ts`, `calc-*.ts`), per trace package.
        ...Object.fromEntries(
          tracePackages.map((name) => [`packages/${name}/src/**/calc*.ts`, TRACE_CALC]),
        ),
      },
    },
  },
});
