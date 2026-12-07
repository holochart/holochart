#!/usr/bin/env node
/**
 * create-holochart-trace (V3-C3): scaffold a Holochart trace package — schema, calc, a GPU view,
 * hover and selection, an accessible description, unit tests and a gallery example — from the
 * lollipop template in `template/`.
 *
 *   pnpm create @mk7s/holochart-trace lollipop          (once published)
 *   pnpm create:trace lollipop                          (in the Holochart repository)
 *
 * Options:
 *   --dir <path>      where to write the package (default: ./holochart-trace-<type>)
 *   --package <name>  npm name (default: holochart-trace-<type>)
 *   --title <text>    human name in docs and descriptions (default: from the type)
 *   --force           write into a directory that is not empty
 *
 * Plain JavaScript with no dependencies, so `pnpm create` runs it without a build.
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEMPLATE = path.join(HERE, 'template');

/**
 * Trace types a plugin must not take: Holochart's own (registering one again replaces the
 * built-in) and plotly.js's (Holochart may implement them, and Plotly figures use them).
 */
export const BUILT_IN = new Set(
  (
    'bar bar3d barpolar box candlestick carpet chord choropleth choroplethmap cone contour ' +
    'contourcarpet decisiontree densitymap funnel funnelarea graph graph3d heatmap histogram ' +
    'histogram2d histogram2dcontour icicle image indicator isosurface mesh3d ohlc parcats ' +
    'parcoords pie quiver sankey scatter scatter3d scattercarpet scattergeo scattergl ' +
    'scattermap scatterpolar scatterpolargl scattersmith scatterternary splom streamtube ' +
    'sunburst surface table treemap violin volume waterfall'
  ).split(' '),
);

/** Dependency ranges for the generated package: this repository's own, else these. */
const RANGES = {
  HOLOCHART_RANGE: '^0.1.0-alpha.0',
  THREE_RANGE: '^0.186.0',
  TSDOWN_RANGE: '~0.23.0',
  TYPESCRIPT_RANGE: '~6.0.3',
  VITE_RANGE: '^8.3.0',
  VITEST_RANGE: '^5.0.1',
};

class ScaffoldError extends Error {}

function fail(message) {
  throw new ScaffoldError(`create-holochart-trace: ${message}`);
}

export function parseArgs(argv) {
  const out = { force: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const value = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) fail(`${arg} needs a value`);
      return v;
    };
    if (arg === '--dir') out.dir = value();
    else if (arg === '--package') out.package = value();
    else if (arg === '--title') out.title = value();
    else if (arg === '--force') out.force = true;
    else if (arg === '--help' || arg === '-h') out.help = true;
    else if (arg.startsWith('--')) fail(`unknown option ${arg}`);
    else if (out.type === undefined) out.type = arg;
    else fail(`unexpected argument ${arg}`);
  }
  return out;
}

/** Every token the templates use, from the trace type. */
export function tokens({ type, title, package: pkg }) {
  if (!/^[a-z][a-z0-9]*$/.test(type))
    fail(`"${type}" is not a trace type: use lowercase letters and digits, starting with a letter`);
  if (BUILT_IN.has(type))
    fail(`"${type}" is a Holochart or plotly.js trace type: pick another name`);
  const pascal = type[0].toUpperCase() + type.slice(1);
  return {
    TYPE: type,
    PASCAL: pascal,
    TITLE: title ?? pascal,
    KIND: (title ?? type).toLowerCase(),
    PACKAGE: pkg ?? `holochart-trace-${type}`,
    ...repositoryRanges(),
  };
}

/** In the Holochart repository, pin the generated package to the versions the repository uses. */
function repositoryRanges() {
  const ranges = { ...RANGES };
  try {
    const root = path.resolve(HERE, '../..');
    const holochart = JSON.parse(
      readFileSync(path.join(root, 'packages/holochart/package.json'), 'utf8'),
    );
    ranges.HOLOCHART_RANGE = `^${holochart.version}`;
  } catch {
    // Published: the defaults above.
  }
  return ranges;
}

function fill(text, values) {
  return text.replace(/__([A-Z_]+?)__/g, (match, key) => (key in values ? values[key] : match));
}

function* files(dir, rel = '') {
  for (const name of readdirSync(dir).sort()) {
    const full = path.join(dir, name);
    if (statSync(full).isDirectory()) yield* files(full, path.join(rel, name));
    else yield path.join(rel, name);
  }
}

/** Write the package; returns the files written, relative to `dir`. */
export function scaffold(options) {
  const values = tokens(options);
  const dir = path.resolve(options.dir ?? values.PACKAGE);
  if (existsSync(dir) && readdirSync(dir).length > 0 && !options.force)
    fail(`${dir} is not empty (use --force to write into it anyway)`);
  const written = [];
  for (const rel of files(TEMPLATE)) {
    const target = fill(rel.replace(/\.tmpl$/, ''), values).replace(/^gitignore$/, '.gitignore');
    const out = path.join(dir, target);
    mkdirSync(path.dirname(out), { recursive: true });
    writeFileSync(out, fill(readFileSync(path.join(TEMPLATE, rel), 'utf8'), values));
    written.push(target);
  }
  return { dir, written, values };
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  if (options.help || !options.type) {
    console.log(
      'Usage: create-holochart-trace <type> [--dir <path>] [--package <name>] [--title <text>] [--force]',
    );
    process.exit(options.help ? 0 : 1);
  }
  const { dir, written, values } = scaffold(options);
  const rel = path.relative(process.cwd(), dir) || '.';
  console.log(`Created ${values.PACKAGE} in ${rel}:`);
  for (const file of written) console.log(`  ${file}`);
  console.log(
    `\nNext:\n  cd ${rel}\n  pnpm install\n  pnpm dev     # the example page\n  pnpm test`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    if (!(error instanceof ScaffoldError)) throw error;
    console.error(error.message);
    process.exit(1);
  }
}
