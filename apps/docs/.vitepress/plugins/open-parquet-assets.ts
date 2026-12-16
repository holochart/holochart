import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { promisify } from 'node:util';
import { gzip } from 'node:zlib';
import { PARQUET_ENGINE, PARQUET_WORKER } from '../parquet-paths.ts';

// Matches the engine and MVP bundle in the docs app's pinned @duckdb/duckdb-wasm.
const PREFIX = 'open-data-assets/';
const EXTENSION = 'v1.4.3/wasm_mvp/parquet.duckdb_extension.wasm';
const SHA256 = '0785c6c95d003eff4faa7b3b4b660f02c9c92f6d68d135ddf330d42e3a650600';
const URL = `https://extensions.duckdb.org/${EXTENSION}`;
const require = createRequire(import.meta.url);
const wasmSource = require.resolve('@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm');
const workerSource = require.resolve('@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js');
const compress = promisify(gzip);

function verified(data: Uint8Array): boolean {
  return createHash('sha256').update(data).digest('hex') === SHA256;
}

/** Ship the official signed extension as a site asset, not a third-party browser request. */
export function openParquetAssets(base: string, cacheDir: string) {
  let load: Promise<Buffer> | undefined;
  let engine: Promise<Buffer> | undefined;
  function getEngine(): Promise<Buffer> {
    return (engine ??= readFile(wasmSource)
      .then((wasm) => compress(wasm, { level: 9 }))
      .catch((error: unknown) => {
        engine = undefined;
        throw error;
      }));
  }
  function get(): Promise<Buffer> {
    return (load ??= (async () => {
      const file = join(cacheDir, EXTENSION);
      const cached = await readFile(file).catch(() => undefined);
      if (cached && verified(cached)) return cached;
      const response = await fetch(URL, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok)
        throw new Error(`Parquet extension download failed (HTTP ${response.status}).`);
      const data = Buffer.from(await response.arrayBuffer());
      if (!verified(data))
        throw new Error('The signed Parquet extension did not match its pinned digest.');
      await mkdir(dirname(file), { recursive: true });
      await writeFile(file, data);
      return data;
    })().catch((error: unknown) => {
      load = undefined;
      throw error;
    }));
  }
  return {
    plugin: {
      name: 'holochart-open-parquet-extension',
      config: () => ({
        define: { __HOLOCHART_DOCS_PARQUET_ENGINE__: JSON.stringify(`${base}${PARQUET_ENGINE}`) },
      }),
      configureServer(server: {
        middlewares: {
          use(handler: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void;
        };
      }) {
        server.middlewares.use((req, res, next) => {
          const path = req.url?.split('?')[0];
          const isEngine = path === `${base}${PARQUET_ENGINE}`;
          const isWorker = path === `${base}${PARQUET_WORKER}`;
          if (!isEngine && !isWorker && path !== `${base}${PREFIX}${EXTENSION}`) return next();
          if (req.method !== 'GET' && req.method !== 'HEAD') {
            res.statusCode = 405;
            res.end();
            return;
          }
          const data = isEngine ? getEngine() : isWorker ? readFile(workerSource) : get();
          const type = isEngine
            ? 'application/gzip'
            : isWorker
              ? 'text/javascript'
              : 'application/wasm';
          void data.then(
            (data) => {
              res.setHeader('Content-Type', type);
              res.end(req.method === 'HEAD' ? undefined : data);
            },
            () => {
              res.statusCode = 502;
              res.end('Could not stage the Parquet assets.');
            },
          );
        });
      },
    },
    async stage(outDir: string) {
      const file = join(outDir, PREFIX, EXTENSION);
      const worker = join(outDir, PARQUET_WORKER);
      const [data, compressed, script] = await Promise.all([
        get(),
        getEngine(),
        readFile(workerSource),
      ]);
      await Promise.all([
        mkdir(dirname(file), { recursive: true }),
        mkdir(dirname(worker), { recursive: true }),
      ]);
      await Promise.all([
        writeFile(file, data),
        writeFile(join(outDir, PARQUET_ENGINE), compressed),
        writeFile(worker, script),
      ]);
    },
  };
}
