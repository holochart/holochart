// Node ESM consumer of the installed tarballs (no DOM, no bundler): every package imports, the
// full bundle has its key exports, its `geo` and `graph` entries add the geo and graph packages
// (`decisiontree` the decision tree, `distributions` ridgeline, horizon and beeswarm),
// and the renderer-free figure pipeline runs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import * as hc from '@mk7s/holochart';

const pkg = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8'));

// Every installed @mk7s package imports on its own and exports something.
for (const name of Object.keys(pkg.dependencies).filter((n) => n.startsWith('@mk7s/'))) {
  const mod = await import(name);
  assert.ok(Object.keys(mod).length > 0, `${name} has no exports`);
}

const element = await import('@mk7s/holochart/element');
assert.equal(typeof element.defineHoloChart, 'function');
element.defineHoloChart(); // Calling it while rendering in Node is a no-op.
const { linkCharts } = await import('@mk7s/holochart/link');
linkCharts([])();
const { createDashboard } = await import('@mk7s/holochart/dashboard');
assert.equal(typeof createDashboard, 'function');
assert.ok(
  readFileSync(new URL(import.meta.resolve('@mk7s/holochart/holochart-element.iife.min.js')))
    .length,
);

// The installed CLI can inspect figures without launching Chromium.
const exporter = await import('@mk7s/holochart-export');
assert.equal(typeof exporter.render, 'function');
assert.equal(typeof exporter.createRenderer, 'function');
const exporterManifest = import.meta.resolve('@mk7s/holochart-export/package.json');
const { bin } = JSON.parse(readFileSync(new URL(exporterManifest), 'utf8'));
const cli = fileURLToPath(new URL(bin.holochart, exporterManifest));
// Playwright and the runner can set competing color flags, which adds a Node warning to stderr.
const cliEnv = { ...process.env };
delete cliEnv.NO_COLOR;
delete cliEnv.FORCE_COLOR;
const validation = spawnSync(process.execPath, [cli, 'validate', '-'], {
  input: '{"data":[{"type":"scatter","y":[1,2]}]}',
  encoding: 'utf8',
  env: cliEnv,
});
assert.equal(validation.status, 0, validation.stderr);
assert.equal(validation.stdout, '', 'human diagnostics do not contaminate stdout');
assert.equal(validation.stderr, 'Figure is valid.\n');
const schema = spawnSync(process.execPath, [cli, 'schema'], {
  encoding: 'utf8',
  maxBuffer: 8 * 1024 * 1024,
  env: cliEnv,
});
assert.equal(schema.status, 0, schema.stderr);
assert.ok(JSON.parse(schema.stdout).traces.scatter.attributes.x);

// Key exports of the full bundle.
for (const name of [
  'createChart',
  'newPlot',
  'react',
  'relayout',
  'restyle',
  'purge',
  'register',
  'supplyDefaults',
  'validate',
  'createRegistry',
  'toImage',
]) {
  assert.equal(typeof hc[name], 'function', `@mk7s/holochart: ${name}`);
}
assert.equal(typeof hc.express?.scatter, 'function', 'express.scatter');
assert.equal(typeof hc.themes, 'object', 'themes');
assert.ok(Array.isArray(hc.traces3d) && hc.traces3d.length > 0, 'traces3d');
assert.ok(Array.isArray(hc.builtins) && hc.builtins.length > 0, 'builtins');

// The full bundle registered the built-ins into the shared registry, 2D and 3D.
const listing = hc.registry.list();
const traces = listing.traces.map((t) => t.type);
for (const type of ['scatter', 'bar', 'heatmap', 'candlestick', 'sunburst', 'scatter3d']) {
  assert.ok(traces.includes(type), `registered trace ${type}`);
}

// Maps are not in the full bundle (ADR-026): its `geo` entry registers the geo package into the
// same registry, and re-exports it.
assert.ok(!traces.includes('scattergeo'), 'the full bundle alone registers no scattergeo');
const geo = await import('@mk7s/holochart/geo');
const geoPackage = await import('@mk7s/holochart-traces-geo');
assert.equal(geo.tracesGeo, geoPackage.tracesGeo, '@mk7s/holochart/geo re-exports the package');
assert.ok(hc.registry.getTrace('scattergeo'), '@mk7s/holochart/geo registers scattergeo');

// Nor are network graphs (ADR-029): the `graph` entry does the same for the graph package.
assert.ok(!traces.includes('graph'), 'the full bundle alone registers no graph');
const graph = await import('@mk7s/holochart/graph');
const graphPackage = await import('@mk7s/holochart-traces-graph');
assert.equal(
  graph.tracesGraph,
  graphPackage.tracesGraph,
  '@mk7s/holochart/graph re-exports the package',
);
assert.equal(
  hc.registry.getTrace('graph'),
  graphPackage.graph,
  '@mk7s/holochart/graph registers graph',
);

// Decision trees (ADR-030) have an entry of their own, which `graph` does not register.
assert.ok(!hc.registry.getTrace('decisiontree'), 'the graph entry registers no decisiontree');
const decisiontree = await import('@mk7s/holochart/decisiontree');
assert.equal(
  decisiontree.decisiontree,
  graphPackage.decisiontree,
  '@mk7s/holochart/decisiontree re-exports the module',
);
assert.equal(
  hc.registry.getTrace('decisiontree'),
  graphPackage.decisiontree,
  '@mk7s/holochart/decisiontree registers decisiontree',
);

// The distribution traces (backlog V3-C2) are opt-in too.
assert.ok(!hc.registry.getTrace('ridgeline'), 'the full bundle registers no ridgeline');
const statsPackage = await import('@mk7s/holochart-traces-stats');
const distributions = await import('@mk7s/holochart/distributions');
assert.equal(
  distributions.tracesDistributions,
  statsPackage.tracesDistributions,
  '@mk7s/holochart/distributions re-exports the list',
);
for (const type of ['ridgeline', 'horizon', 'beeswarm']) {
  assert.equal(
    hc.registry.getTrace(type),
    statsPackage[type],
    `@mk7s/holochart/distributions registers ${type}`,
  );
}

// The figure pipeline (core, on the registry's core part) runs in Node.
const core = hc.registry.core;
const figure = {
  data: [{ type: 'scatter', x: [1, 2, 3], y: [2, 1, 3] }],
  layout: { width: 320, height: 200, title: { text: 'Node' } },
};
assert.deepEqual(hc.validate(figure.data, figure.layout, core), []);
const { fullData, fullLayout } = hc.supplyDefaults(figure, core);
assert.equal(fullData[0].type, 'scatter');
assert.equal(fullLayout.width, 320);

console.log(`node-esm: ok (${traces.length} trace types registered)`);
