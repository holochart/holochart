import * as duckdb from '@duckdb/duckdb-wasm';
import workerUrl from '@duckdb/duckdb-wasm/dist/duckdb-browser-mvp.worker.js?url';
import { withBase } from 'vitepress';
import { PARQUET_ENGINE } from '../../parquet-paths.ts';
import { unpackDuckdbEngine } from '../../../../../examples/_lib/duckdb-engine.ts';
import { checkWidth, Profile, sampleLimit, type OpenTable } from './model.ts';
import type { AggregatePlan, AggregateResult } from './aggregate.ts';
import { queryAggregates } from './parquet-aggregate.ts';

const RELATION = "read_parquet('local.parquet')";

async function withParquet<T>(
  file: File,
  signal: AbortSignal,
  extensionRepo: URL | undefined,
  action: (conn: duckdb.AsyncDuckDBConnection) => Promise<T>,
): Promise<T> {
  signal.throwIfAborted();
  const worker = new Worker(workerUrl);
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  let moduleUrl: string | undefined;
  // DuckDB-Wasm's terminate stops the worker but does not settle in-flight RPC promises.
  // Race the operation against abort and worker errors so replacing a file never hangs the UI.
  let stop: (() => void) | undefined;
  let fail: ((event: ErrorEvent) => void) | undefined;
  const interrupted = new Promise<never>((_, reject) => {
    stop = () => reject(signal.reason);
    fail = (event) => reject(new Error(event.message || 'The Parquet worker stopped.'));
    signal.addEventListener('abort', stop, { once: true });
    worker.addEventListener('error', fail, { once: true });
  });
  const read = async () => {
    moduleUrl = await unpackDuckdbEngine(withBase(`/${PARQUET_ENGINE}`), signal);
    await db.instantiate(moduleUrl);
    signal.throwIfAborted();
    // BROWSER_FILEREADER keeps the File in the worker and reads slices on demand.
    await db.registerFileHandle(
      'local.parquet',
      file,
      duckdb.DuckDBDataProtocol.BROWSER_FILEREADER,
      true,
    );
    signal.throwIfAborted();
    const conn = await db.connect();
    if (extensionRepo) {
      const literal = extensionRepo.href.replace(/\/$/, '').replaceAll("'", "''");
      await conn.query(`SET custom_extension_repository = '${literal}'`);
    }
    return action(conn);
  };
  try {
    return await Promise.race([interrupted, read()]);
  } finally {
    if (stop) signal.removeEventListener('abort', stop);
    if (fail) worker.removeEventListener('error', fail);
    try {
      await db.terminate();
    } finally {
      if (moduleUrl) URL.revokeObjectURL(moduleUrl);
    }
  }
}

export async function readParquet(
  file: File,
  signal: AbortSignal,
  extensionRepo?: URL,
): Promise<OpenTable> {
  const start = performance.now();
  return withParquet(file, signal, extensionRepo, async (conn) => {
    const counts = await conn.query(`SELECT count(*) AS total FROM ${RELATION}`);
    const total = Number(counts.getChild('total')?.get(0));
    if (!Number.isSafeInteger(total) || total <= 0)
      throw new Error('The Parquet file has no chartable rows.');
    const schema = await conn.query(`SELECT * FROM ${RELATION} LIMIT 0`);
    const names = schema.schema.fields.map((field) => field.name);
    checkWidth(names.length);
    const limit = sampleLimit(names.length);
    signal.throwIfAborted();
    const result = await conn.query(
      total <= limit
        ? `SELECT * FROM ${RELATION}`
        : `SELECT * FROM ${RELATION} USING SAMPLE reservoir(${limit} ROWS) REPEATABLE (91)`,
    );
    const profile = new Profile(names, limit);
    const vectors = result.schema.fields.map((field, i) => ({
      vector: result.getChildAt(i),
      temporal: field.type.typeId === 8 || field.type.typeId === 10,
    }));
    for (let i = 0; i < result.numRows; i++) {
      profile.add((c) => {
        const { vector, temporal } = vectors[c]!;
        const value: unknown = vector?.get(i);
        return temporal && typeof value === 'number' ? new Date(value) : value;
      });
    }
    return profile.finish(performance.now() - start, total);
  });
}

export async function aggregateParquet(
  file: File,
  plan: AggregatePlan,
  signal: AbortSignal,
  extensionRepo?: URL,
): Promise<AggregateResult> {
  const start = performance.now();
  return withParquet(file, signal, extensionRepo, async (conn) => {
    const out = await queryAggregates(conn, RELATION, plan, signal);
    return { ...out, elapsedMs: performance.now() - start };
  });
}
