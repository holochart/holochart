/** PL-M2: package the same benchmark pages for a browser the runner does not control. */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { FIGURES, type FigureId } from './scenarios.ts';
import { buildEsmApp, esmPage, removeBuild, scriptPage } from './serve.ts';

const { values } = parseArgs({
  options: {
    root: { type: 'string', default: path.resolve(import.meta.dirname, '../../../..') },
    out: { type: 'string', default: 'page-load-device-pages' },
  },
});
const root = path.resolve(values.root);
const out = path.resolve(values.out);
const dist = path.join(root, 'packages/holochart/dist');
if (!existsSync(path.join(dist, 'holochart.iife.min.js')))
  throw new Error('Build the published packages before exporting measurement pages.');
if (existsSync(out)) throw new Error('Use a new output directory for this release.');

const capture = `
<p><button type="button" id="sample" hidden>Show measurement</button></p>
<pre id="measurement"></pre>
<script>
const capture = document.querySelector('#sample');
const result = document.querySelector('#measurement');
const showCapture = () => {
  if (__pageLoad.error) result.textContent = __pageLoad.error;
  else if (__pageLoad.done) capture.hidden = false;
  else setTimeout(showCapture, 250);
};
showCapture();
capture.onclick = () => {
  const frame = performance.getEntriesByName('frame', 'mark')[0].startTime;
  result.textContent = JSON.stringify({
    date: new Date().toISOString(),
    path: location.pathname,
    browser: navigator.userAgent,
    viewport: { width: innerWidth, height: innerHeight, pixelRatio: devicePixelRatio },
    ...__pageLoad.metrics(),
    resources: performance.getEntriesByType('resource')
      .filter((entry) => entry.startTime < frame)
      .map(({ name, initiatorType, transferSize, encodedBodySize }) =>
        ({ path: new URL(name).pathname, initiatorType, transferSize, encodedBodySize })),
  }, null, 2);
};
</script>`;

const esm = await buildEsmApp(root);
try {
  mkdirSync(path.dirname(out), { recursive: true });
  mkdirSync(out);
  // Publish only runtime assets. Build metadata and sourcemaps are not needed on the device.
  cpSync(dist, path.join(out, 'dist'), {
    recursive: true,
    filter: (source) => !source.endsWith('.map'),
  });
  cpSync(esm.dir, path.join(out, 'esm'), {
    recursive: true,
    filter: (source) => !source.endsWith('.map'),
  });
  const links: string[] = [];
  for (const figure of Object.keys(FIGURES) as FigureId[]) {
    for (const delivery of ['script', 'esm'] as const) {
      const file = `/page/${delivery}/${figure}.html`;
      const html = delivery === 'script' ? scriptPage(figure) : esmPage(esm.html, figure);
      const target = path.join(out, file);
      mkdirSync(path.dirname(target), { recursive: true });
      writeFileSync(
        target,
        html.replace('</body>', () => capture + '</body>'),
      );
      links.push(`<li><a href="${file}">${delivery}: ${FIGURES[figure].label}</a></li>`);
    }
  }
  const manifest = JSON.parse(
    readFileSync(path.join(root, 'packages/holochart/package.json'), 'utf8'),
  ) as { version: string };
  writeFileSync(
    path.join(out, 'index.html'),
    `<!doctype html><html lang="en"><meta charset="utf-8"><title>Holochart device measurements</title><h1>Holochart device measurements</h1><ul>${links.join('')}</ul></html>\n`,
  );
  writeFileSync(
    path.join(out, 'release.json'),
    JSON.stringify({ version: manifest.version, generated: new Date().toISOString() }, null, 2) +
      '\n',
  );
  console.log(`Device pages ready in ${out}. Serve the directory at a versioned origin root.`);
} finally {
  removeBuild(esm.dir);
}
