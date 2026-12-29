/**
 * Datasets that name a URL (backlog AGENT-4): `datasets: { sales: { url: '/sales.csv' } }`. The
 * runtime fetches this module the first time a figure has one, and calls {@link loadDatasets}
 * before the defaults read the figure, so everything after it meets ordinary columns. The figure
 * the user gave keeps the URL, which is what `chartToJSON` writes.
 *
 * The Arrow and Parquet readers are chunks of their own.
 */
import type { AnyFigure } from '../defaults/types.ts';
import { isPlainObject } from '../util/objects.ts';
import type { guardUntrusted } from '../untrusted/untrusted.ts';
import { csvColumns } from './csv.ts';
import type { DatasetFormat, DatasetSource } from './source.ts';

type Columns = Readonly<Record<string, unknown>>;

/** The chart a figure belongs to. Its loaded datasets are kept as long as it is. @internal */
export interface DatasetOwner {
  readonly destroyed: boolean;
}

interface Loaded {
  revision: unknown;
  /** Tables by URL and format, so an update that keeps a source does not load it again. */
  readonly tables: Map<string, Columns | Promise<Columns>>;
  /** `datasets` objects read, and the same with their sources loaded: one stays one object. */
  merged: WeakMap<object, NonNullable<AnyFigure['datasets']>>;
}

const loaded = new WeakMap<DatasetOwner, Loaded>();

/** The largest file loaded for a figure with `config.untrusted`, in bytes. */
const MAX_UNTRUSTED_BYTES = 256 * 1024 * 1024;

const EXTENSIONS: Readonly<Record<string, DatasetFormat>> = {
  csv: 'csv',
  tsv: 'tsv',
  json: 'json',
  arrow: 'arrow',
  arrows: 'arrow',
  feather: 'arrow',
  ipc: 'arrow',
  parquet: 'parquet',
};

const TYPES: readonly (readonly [RegExp, DatasetFormat])[] = [
  [/csv/, 'csv'],
  [/tab-separated/, 'tsv'],
  [/json/, 'json'],
  [/arrow/, 'arrow'],
  [/parquet/, 'parquet'],
];

function sourceFormat(source: DatasetSource, response: Response): DatasetFormat {
  const { format, url } = source;
  if (format !== undefined) {
    if (Object.values(EXTENSIONS).includes(format)) return format;
    throw new Error(`unknown format '${String(format)}'`);
  }
  const extension = /\.([a-z]+)(?:[?#]|$)/i.exec(url)?.[1]?.toLowerCase() ?? '';
  if (Object.hasOwn(EXTENSIONS, extension)) return EXTENSIONS[extension]!;
  const type = response.headers.get('content-type') ?? '';
  const found = TYPES.find(([pattern]) => pattern.test(type));
  if (found) return found[1];
  throw new Error("its format is not clear from the URL; set `format`, such as 'csv'");
}

/** The body, no longer than `limit` bytes. */
async function readBody(response: Response, limit: number): Promise<Uint8Array<ArrayBuffer>> {
  if (limit === Infinity || !response.body) return new Uint8Array(await response.arrayBuffer());
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > limit) {
      await reader.cancel();
      throw new Error(`the file is larger than ${limit} bytes (config.untrusted limits)`);
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(size);
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.byteLength;
  }
  return bytes;
}

/** JSON as rows (`[{ month: 'Jan', … }, …]`) or as columns (`{ month: ['Jan', …], … }`). */
function jsonColumns(value: unknown): Columns {
  if (isPlainObject(value) && Object.values(value).every(Array.isArray)) return value;
  if (!Array.isArray(value) || !value.every(isPlainObject)) {
    throw new Error('its JSON must be an array of row objects, or an object of column arrays');
  }
  const columns = new Map<string, unknown[]>();
  value.forEach((row, i) => {
    for (const key of Object.keys(row)) {
      let column = columns.get(key);
      if (!column) columns.set(key, (column = new Array<unknown>(value.length).fill(null)));
      column[i] = row[key];
    }
  });
  return Object.fromEntries(columns);
}

/** Read a table's bytes into columns. @internal */
export async function readTable(
  bytes: Uint8Array<ArrayBuffer>,
  format: DatasetFormat,
): Promise<Columns> {
  if (format === 'arrow') return (await import('./load-arrow.ts')).arrowFile(bytes);
  if (format === 'parquet') return (await import('./load-parquet.ts')).parquetFile(bytes);
  const text = new TextDecoder().decode(bytes);
  if (format === 'json') return jsonColumns(JSON.parse(text) as unknown);
  return Object.fromEntries(csvColumns(text, format === 'tsv' ? { delimiter: '\t' } : {}));
}

async function loadSource(
  name: string,
  source: DatasetSource,
  untrusted: boolean,
  init: RequestInit,
): Promise<Columns> {
  try {
    const response = await fetch(source.url, {
      ...init,
      // The origin was checked before the request; a redirect could leave it.
      ...(untrusted ? { redirect: 'error' as const } : {}),
    });
    if (!response.ok) throw new Error(`the server answered ${response.status}`);
    const format = sourceFormat(source, response);
    const bytes = await readBody(response, untrusted ? MAX_UNTRUSTED_BYTES : Infinity);
    return await readTable(bytes, format);
  } catch (cause) {
    const why = cause instanceof Error ? cause.message : String(cause);
    throw new Error(`Dataset '${name}' did not load from ${source.url}: ${why}`, { cause });
  }
}

/** An empty URL is one that `guardUntrusted` blocked. */
function isSource(value: unknown): value is DatasetSource {
  return isPlainObject(value) && typeof value['url'] === 'string' && value['url'] !== '';
}

/** The figure with the sources that `owner` has loaded, or as it is. @internal */
export function withLoadedDatasets<F extends AnyFigure>(figure: F, owner: DatasetOwner): F {
  const state = loaded.get(owner);
  const datasets = figure.datasets;
  if (!state || !datasets) return figure;
  let merged = state.merged.get(datasets);
  if (!merged) {
    let out: Record<string, unknown> | undefined;
    for (const [name, source] of Object.entries(datasets)) {
      const table = isSource(source) && state.tables.get(keyOf(source));
      if (table && !(table instanceof Promise)) (out ??= { ...datasets })[name] = table;
    }
    merged = (out as AnyFigure['datasets']) ?? datasets;
    state.merged.set(datasets, merged);
  }
  return merged === datasets ? figure : { ...figure, datasets: merged };
}

const keyOf = ({ url, format }: DatasetSource): string => `${format ?? ''} ${url}`;

/**
 * The figure with every dataset its traces name loaded from its URL. Returns a promise only while
 * something has to be fetched. A changed `layout.datarevision` loads the files again. With `guard`
 * (`config.untrusted`), requests follow no redirect, and it checks what the files hold too.
 *
 * @throws {Error} (rejects) When a file cannot be fetched or read, naming the dataset and the URL.
 * @internal
 */
export function loadDatasets<F extends AnyFigure>(
  figure: F,
  owner: DatasetOwner,
  signal?: AbortSignal,
  guard?: typeof guardUntrusted,
): F | Promise<F> {
  const revision = isPlainObject(figure.layout) ? figure.layout['datarevision'] : undefined;
  let state = loaded.get(owner);
  const reload = state !== undefined && !Object.is(state.revision, revision);
  if (!state || reload)
    loaded.set(owner, (state = { revision, tables: new Map(), merged: new WeakMap() }));
  const { tables } = state;
  const datasets: Readonly<Record<string, unknown>> = figure.datasets ?? {};
  const names = new Set((figure.data ?? []).map((t) => isPlainObject(t) && t['dataset']));
  const pending: Promise<unknown>[] = [];
  for (const name of names) {
    const source =
      typeof name === 'string' && Object.hasOwn(datasets, name) ? datasets[name] : undefined;
    if (!isSource(source)) continue;
    const key = keyOf(source);
    let table = tables.get(key);
    if (!table) {
      const stop = new AbortController();
      // A newer edit ends this pass too, but still wants the file.
      signal?.addEventListener('abort', () => owner.destroyed && stop.abort(), { once: true });
      const init = { signal: stop.signal, ...(reload ? { cache: 'no-cache' as const } : {}) };
      table = loadSource(name as string, source, guard !== undefined, init).then(
        (columns) => {
          tables.set(key, columns);
          state.merged = new WeakMap();
          return columns;
        },
        (error: unknown) => {
          tables.delete(key); // The next update tries again.
          throw error;
        },
      );
      tables.set(key, table);
    }
    if (table instanceof Promise) pending.push(table);
  }
  const finish = (): F => {
    const out = withLoadedDatasets(figure, owner);
    return guard ? guard(out).figure : out;
  };
  return pending.length === 0 ? finish() : Promise.all(pending).then(finish);
}
