import { basename } from 'node:path';
import commonjs from '@rollup/plugin-commonjs';
import { nodeResolve } from '@rollup/plugin-node-resolve';
import { packedHolochartModule, rewriteWorkerUrls } from './worker-urls.js';

/** Emit the packed Holochart module workers as entries in the same Rollup build. */
function holochartWorkers() {
  return {
    name: 'holochart-workers',
    transform(code, id) {
      if (!packedHolochartModule.test(id)) return null;
      return rewriteWorkerUrls(code, id, (worker) => {
        const ref = this.emitFile({ type: 'chunk', id: worker, name: basename(worker, '.js') });
        return `import.meta.ROLLUP_FILE_URL_OBJ_${ref}`;
      });
    },
  };
}

export default {
  input: 'worker-probe.js',
  output: {
    dir: 'dist',
    format: 'es',
    entryFileNames: ({ name }) =>
      name === 'worker-probe' ? 'worker-probe.js' : '[name]-[hash].js',
  },
  plugins: [
    nodeResolve({ browser: true, exportConditions: ['production'] }),
    commonjs(),
    holochartWorkers(),
  ],
};
