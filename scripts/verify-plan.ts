/**
 * What `pnpm verify` runs and prints for a set of changed files (backlog V3-AR3). Pure: the
 * script (`scripts/verify.ts`) reads git and the workspace, this decides. Tested in
 * `tests/tools/verify-plan.test.ts`.
 */

/** A workspace package, as `pnpm-workspace.yaml` finds it. */
export interface Workspace {
  /** `name` in its package.json. */
  readonly name: string;
  /** Directory relative to the repository root, without a trailing slash. */
  readonly dir: string;
  /** Published to npm (not `private`). */
  readonly published: boolean;
}

/** A check the script does not run, printed with its command. */
export interface Suggestion {
  readonly command: string;
  readonly why: string;
}

export interface VerifyPlan {
  /** Workspace packages with a changed file. */
  readonly touched: readonly Workspace[];
  /** Packages to type-check together with their dependents, or every package. */
  readonly typecheck: 'all' | readonly string[];
  /** Also `pnpm typecheck:tooling` (root configs, tests/, tools without a package script). */
  readonly tooling: boolean;
  /** Files for ESLint, or the whole repository when the lint config changed. */
  readonly lint: 'all' | readonly string[];
  /** Files for `prettier --check`. */
  readonly format: readonly string[];
  /** Run the unit tests related to the change (`vitest run --changed <base>`). */
  readonly unit: boolean;
  /** Browser suites and other slow checks the change also needs. */
  readonly suggestions: readonly Suggestion[];
  /** Reminders: changesets, generated files. */
  readonly notes: readonly string[];
}

const LINTED = /\.(?:[cm]?[jt]s|tsx)$/;
const TEST = /\.(?:test|spec|test-d)\.ts$|\/__testing__\/|\/__fixtures__\/|\/__snapshots__\//;
/** Root files that every package compiles or installs with. */
const ROOT_WIDE = new Set([
  'package.json',
  'pnpm-lock.yaml',
  'pnpm-workspace.yaml',
  'tsconfig.base.json',
]);
/** Packages whose changes can move any example's pixels. */
const DRAWS_EVERYTHING = new Set(['render', 'runtime', 'components', 'themes']);
const GENERATED = [
  /^packages\/[^/]+\/src\/generated\//,
  /^packages\/render\/src\/fonts\/generated\//,
  /^packages\/traces-geo\/src\/basemap\/generated\//,
  /^api-reports\//,
  /^docs\/perf\//,
  /^apps\/docs\/public\/gallery\//,
];

/** Whether a file is written by a generator (AGENTS.md, "Files you must not edit by hand"). */
export function isGenerated(file: string): boolean {
  return GENERATED.some((pattern) => pattern.test(file));
}

/** The workspace a path belongs to (the longest matching directory). */
export function workspaceOf(file: string, workspaces: readonly Workspace[]): Workspace | undefined {
  let best: Workspace | undefined;
  for (const ws of workspaces) {
    if (file.startsWith(`${ws.dir}/`) && (!best || ws.dir.length > best.dir.length)) best = ws;
  }
  return best;
}

/** `packages/traces-stats/src/histogram/calc.ts` → `histogram`. */
function familyOf(file: string): string | undefined {
  const match = /^packages\/traces-[^/]+\/src\/([^/.]+)\//.exec(file);
  const family = match?.[1];
  return family && !['shared', 'generated', 'worker', '__testing__'].includes(family)
    ? family
    : undefined;
}

/** `examples/scatter/basic.ts` → `scatter/basic`; helpers and data are not examples. */
function exampleIdOf(file: string): string | undefined {
  const match = /^examples\/(.+)\.ts$/.exec(file);
  const id = match?.[1];
  if (!id || id.startsWith('_lib/') || id === 'index' || /(?:^|\/)_[^/]*$/.test(id))
    return undefined;
  return id;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * @param changed Paths relative to the repository root (deleted files included).
 * @param exists Whether a changed path still exists (deleted files are not linted or formatted).
 */
export function planVerify(
  changed: readonly string[],
  workspaces: readonly Workspace[],
  exists: (file: string) => boolean,
): VerifyPlan {
  const files = [...new Set(changed)].sort();
  const present = files.filter(exists);
  const touched = new Map<string, Workspace>();
  // A package's notes (README, AGENTS.md, CHANGELOG) don't need its code checked.
  const code = files.filter((file) => !file.endsWith('.md'));
  for (const file of code) {
    const ws = workspaceOf(file, workspaces);
    if (ws) touched.set(ws.name, ws);
  }

  const rootWide = files.some((file) => ROOT_WIDE.has(file));
  const typecheck = rootWide ? 'all' : [...touched.keys()].sort();
  const tooling = files.some(
    (file) =>
      file.startsWith('tests/') ||
      file.startsWith('scripts/') ||
      file.startsWith('tools/gallery-gen/') ||
      file.startsWith('tools/bench/') ||
      (!file.includes('/') && /\.(?:[cm]?[jt]s)$/.test(file)) ||
      file === 'tsconfig.json',
  );
  const lintConfigChanged = files.some(
    (file) => file === 'eslint.config.js' || file.startsWith('tools/eslint'),
  );
  const lint = lintConfigChanged ? 'all' : present.filter((file) => LINTED.test(file));

  // Source of a published package, tests aside.
  const shipped = files.filter((file) => {
    const ws = workspaceOf(file, workspaces);
    return ws?.published === true && file.startsWith(`${ws.dir}/src/`) && !TEST.test(file);
  });
  const shippedPackages = new Set(
    shipped.map((file) => workspaceOf(file, workspaces)?.dir.replace(/^packages\//, '') ?? ''),
  );

  const suggestions: Suggestion[] = [];
  const suggest = (command: string, why: string): void => {
    if (!suggestions.some((s) => s.command === command)) suggestions.push({ command, why });
  };

  // Visual: every example when shared drawing code changed, else the families and examples touched.
  const drawsEverything =
    [...shippedPackages].some((name) => DRAWS_EVERYTHING.has(name)) ||
    files.some((file) => file.startsWith('examples/_lib/') || file.startsWith('tests/visual/'));
  const patterns = new Set<string>();
  for (const file of shipped) {
    const family = familyOf(file);
    if (family) patterns.add(family);
  }
  for (const file of files) {
    const id = exampleIdOf(file);
    // Playwright matches `-g` against the project, file and test title joined by spaces.
    if (id) patterns.add(` ${escapeRegExp(id)}$`);
  }
  if (drawsEverything) {
    suggest('pnpm test:visual', 'shared rendering, layout or example code changed');
  } else if (patterns.size > 0) {
    suggest(
      `pnpm test:visual -g '${[...patterns].sort().join('|')}'`,
      'examples, or the trace families they draw, changed',
    );
  }

  const interactive = files.some(
    (file) =>
      file.startsWith('tests/interaction/') ||
      ((/^packages\/runtime\/src\/(?:fx|a11y|anim)\//.test(file) ||
        file.startsWith('packages/components/src/') ||
        /^packages\/render\/src\/picking/.test(file) ||
        /^packages\/traces-[^/]+\/src\/.*(?:hover|select|drag|interact)[^/]*\.ts$/.test(file)) &&
        !TEST.test(file)),
  );
  if (interactive) suggest('pnpm test:interaction', 'hover, selection, interaction or a11y code');

  if (
    files.some(
      (file) =>
        file.startsWith('tests/maps/') ||
        (/^packages\/traces-map\/(?:src|test)\//.test(file) && !TEST.test(file)),
    )
  ) {
    suggest('pnpm test:maps', 'the tile-map package or its browser suite changed');
  }

  const packageJsons = files.filter((file) => {
    const ws = workspaceOf(file, workspaces);
    return ws?.published === true && file === `${ws.dir}/package.json`;
  });
  if (shipped.length > 0 || packageJsons.length > 0) {
    suggest('pnpm api:check', 'published source changed: did an export or its type change?');
    suggest('pnpm size', 'published source changed: bundle budgets');
  }
  if (
    files.some((file) => file.startsWith('packages/holochart/') || file.startsWith('tests/bundle/'))
  ) {
    suggest('pnpm test:bundle', '@mk7s/holochart entries or the IIFE build');
  }
  if (packageJsons.length > 0 || files.some((file) => file.startsWith('tests/package/'))) {
    suggest('pnpm lint:package && pnpm test:package', 'package.json of a published package');
  }
  if (
    files.some(
      (file) =>
        /^packages\/[^/]+\/src\/(?:.*\/)?attributes\.ts$/.test(file) ||
        file.startsWith('packages/core/src/schema/') ||
        file.startsWith('tools/schema-gen/'),
    )
  ) {
    suggest(
      'pnpm --filter @mk7s/holochart-schema-gen gen && pnpm lint:config',
      'the attribute schema changed: regenerate src/generated/ and check config usage',
    );
  }
  if (files.some((file) => file.startsWith('apps/docs/') && file.endsWith('.md'))) {
    suggest('pnpm --filter @mk7s/holochart-docs lint:pages', 'docs pages changed');
  }
  if (code.some((file) => file.startsWith('packages/holochart-py/'))) {
    suggest(
      'cd packages/holochart-py && pip install -e ".[dev]" && pytest',
      'the Python package changed (use a virtual environment)',
    );
  }

  const notes: string[] = [];
  if (shipped.length > 0 && !files.some((file) => /^\.changeset\/.+\.md$/.test(file))) {
    notes.push(
      'Published source changed and there is no changeset: if users notice the change, run ' +
        '`pnpm changeset` (CONTRIBUTING.md, "Changesets").',
    );
  }
  const generated = files.filter(isGenerated);
  if (generated.length > 0) {
    notes.push(
      `Generated files changed (${generated.length}, e.g. ${generated[0]}): they must come from ` +
        'their generator, not a hand edit (AGENTS.md, "Files you must not edit by hand").',
    );
  }
  if (files.some((file) => file.startsWith('tests/visual/__baselines__/'))) {
    notes.push(
      'Visual baselines changed: they must be rendered on Linux, in CI or its container ' +
        '(CONTRIBUTING.md, "Visual regression tests").',
    );
  }

  return {
    touched: [...touched.values()].sort((a, b) => a.dir.localeCompare(b.dir)),
    typecheck,
    tooling,
    lint,
    format: present,
    unit: files.length > 0,
    suggestions,
    notes,
  };
}
