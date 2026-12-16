/**
 * A browser-only prototype for operator-approved live share datasets. Nothing calls it from a
 * public share yet. Keep the URL separate from the immutable stored figure and never pass it to the
 * opaque renderer. The caller can supply the approved origin and replace a named inline dataset.
 */
import { fromCSV, parseCSVRecords } from '@mk7s/holochart-express';

type Cell = string | number | boolean | null;
export type LiveColumns = Record<string, readonly Cell[]>;
export type LiveFormat = 'csv' | 'json';
const MAX_BYTES = 512 * 1024;
const MAX_COLUMNS = 64;
const MAX_ROWS = 20_000;
const MIN_INTERVAL = 30_000;
const validName = (name: string) =>
  name.length > 0 &&
  name.length <= 128 &&
  !['__proto__', 'prototype', 'constructor'].includes(name);

function sourceUrl(input: string, origins: readonly string[]) {
  const url = new URL(input);
  if (
    url.protocol !== 'https:' ||
    url.username ||
    url.password ||
    url.hash ||
    !origins.includes(url.origin)
  )
    throw new Error('The live data source is not on an approved HTTPS origin.');
  return url;
}

async function boundedText(response: Response): Promise<string> {
  if (!response.ok || !response.body) throw new Error('The live data source was unavailable.');
  if (Number(response.headers.get('content-length')) > MAX_BYTES)
    throw new Error('Live data exceeded its byte budget.');
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let total = 0;
  let text = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return text + decoder.decode();
      total += value.byteLength;
      if (total > MAX_BYTES) throw new Error('Live data exceeded its byte budget.');
      text += decoder.decode(value, { stream: true });
    }
  } finally {
    void reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}

function parse(text: string, format: LiveFormat): LiveColumns {
  if (format === 'csv') {
    const records = parseCSVRecords(text);
    if (records.length > MAX_ROWS + 1 || records.some((row) => row.length > MAX_COLUMNS))
      throw new Error('Live CSV exceeded its row or column budget.');
    const table = fromCSV(text);
    if (
      table.length > MAX_ROWS ||
      table.names.length > MAX_COLUMNS ||
      !table.names.every(validName)
    )
      throw new Error('Live CSV exceeded its row or column budget.');
    return Object.fromEntries(
      table.names.map((name) => [name, Array.from(table.column(name) as ArrayLike<Cell>)]),
    );
  }
  const value: unknown = JSON.parse(text);
  if (!Array.isArray(value) || value.length > MAX_ROWS)
    throw new Error('Live JSON must be a bounded array of records.');
  const columns = new Map<string, Cell[]>();
  for (const [i, row] of value.entries()) {
    if (!row || typeof row !== 'object' || Array.isArray(row))
      throw new Error('Live JSON must contain record objects.');
    for (const column of columns.values()) column.push(null);
    for (const [name, cell] of Object.entries(row)) {
      if (
        !validName(name) ||
        (cell !== null &&
          typeof cell !== 'string' &&
          typeof cell !== 'boolean' &&
          !(typeof cell === 'number' && Number.isFinite(cell)))
      )
        throw new Error('Invalid live JSON column or cell.');
      if (!columns.has(name)) {
        if (columns.size >= MAX_COLUMNS) throw new Error('Live JSON exceeded its column budget.');
        columns.set(name, Array<Cell>(i + 1).fill(null));
      }
      columns.get(name)![i] = cell;
    }
  }
  return Object.fromEntries(columns);
}

export interface LiveDatasetOptions {
  url: string;
  format: LiveFormat;
  allowedOrigins: readonly string[];
  intervalMs?: number;
  onUpdate(columns: LiveColumns): void | Promise<void>;
  onError?(error: unknown): void;
  /** Explicit browser transport, so importing this module cannot start server-side requests. */
  fetch: typeof globalThis.fetch;
}

/** Poll only one request at a time, keep the last good snapshot, and notify only on change. */
export function startLiveDataset(options: LiveDatasetOptions): () => void {
  const url = sourceUrl(options.url, options.allowedOrigins);
  if (options.intervalMs !== undefined && !Number.isFinite(options.intervalMs))
    throw new Error('The live data interval must be finite.');
  const interval = Math.max(MIN_INTERVAL, Math.min(3_600_000, options.intervalMs ?? 60_000));
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let controller: AbortController | undefined;
  let previous: string | undefined;
  async function tick() {
    const request = (controller = new AbortController());
    const deadline = setTimeout(() => request.abort(), 10_000);
    try {
      const response = await options.fetch(url, {
        mode: 'cors',
        cache: 'no-store',
        credentials: 'omit',
        redirect: 'error',
        referrerPolicy: 'no-referrer',
        signal: request.signal,
      });
      const text = await boundedText(response);
      if (stopped || text === previous) return;
      const columns = parse(text, options.format);
      await options.onUpdate(columns);
      previous = text;
    } catch (error) {
      if (!stopped) options.onError?.(error);
    } finally {
      clearTimeout(deadline);
      if (!stopped) timer = setTimeout(() => void tick(), interval);
    }
  }
  void tick();
  return () => {
    stopped = true;
    controller?.abort();
    clearTimeout(timer);
  };
}
