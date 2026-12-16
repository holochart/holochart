import { readFile } from 'node:fs/promises';
import { basename, dirname } from 'node:path';
import { build } from 'esbuild';
import { packedHolochartModule, rewriteWorkerUrls } from './worker-urls.js';

const workers = {};

const workerUrls = {
  name: 'holochart-workers',
  setup(build) {
    build.onLoad({ filter: packedHolochartModule }, async ({ path }) => {
      if (!path.endsWith('.js')) return;
      const code = await readFile(path, 'utf8');
      const contents = rewriteWorkerUrls(code, path, (worker) => {
        // Several trace packages ship a file named calc-worker.js.
        const pkg = basename(dirname(dirname(worker)));
        const name = `${pkg}-${basename(worker, '.js')}`;
        workers[name] = worker;
        return `new URL('./${name}.js', import.meta.url)`;
      });
      return { contents, loader: 'js' };
    });
  },
};

const options = {
  platform: 'browser',
  target: 'es2022',
  bundle: true,
  splitting: true,
  format: 'esm',
  minify: true,
  conditions: ['production'],
  outdir: 'dist',
};

await build({ ...options, entryPoints: ['worker-probe.js'], plugins: [workerUrls] });
await build({ ...options, entryPoints: workers });
