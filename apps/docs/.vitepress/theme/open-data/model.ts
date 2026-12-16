import { finiteNumber } from './aggregate.ts';

export type Cell = string | number | boolean | null;
export type Kind = 'numeric' | 'date' | 'categorical';
export type SourceFormat = 'csv' | 'tsv' | 'json' | 'parquet' | 'arrow';

export interface Column {
  id: string;
  label: string;
  kind: Kind;
  missing: number;
  distinct: number;
  distinctCapped: boolean;
  min?: number | string;
  max?: number | string;
}

export interface OpenTable {
  columns: Column[];
  rows: Cell[][];
  rowCount: number;
  statistics: 'full' | 'sample';
  /** Time spent reading and profiling, before any chart is created. */
  readMs: number;
}

export function fileFormat(name: string): SourceFormat {
  const ext = name.split('.').at(-1)?.toLowerCase();
  if (ext === 'csv' || ext === 'tsv' || ext === 'json' || ext === 'parquet' || ext === 'arrow')
    return ext;
  if (ext === 'ipc' || ext === 'feather') return 'arrow';
  if (ext === 'xlsx' || ext === 'xls' || ext === 'numbers') {
    throw new Error(
      'Copy the cells from your spreadsheet and paste them here, or export them as CSV.',
    );
  }
  throw new Error('Choose a CSV, TSV, JSON, Arrow or Parquet file.');
}

const MAX_COLUMNS = 128;
const MAX_DISTINCT = 512;
const DATE = /^\d{4}-\d{2}-\d{2}(?:[T ].*)?$/;
const MAX_TEXT = 256;

export function scalar(value: unknown): Cell {
  if (typeof value === 'string') return value.trim() === '' ? null : value.slice(0, MAX_TEXT);
  if (typeof value === 'bigint') return Number(value);
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'boolean') return value;
  if (value instanceof Date && Number.isFinite(value.getTime())) return value.toISOString();
  return null;
}

function number(value: Cell): number | undefined {
  const n = finiteNumber(value);
  return Number.isFinite(n) ? n : undefined;
}

function date(value: Cell): number | undefined {
  if (typeof value !== 'string' || !DATE.test(value)) return undefined;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : undefined;
}

export function cast(value: Cell, kind: Kind): Cell {
  if (value === null) return null;
  if (kind === 'categorical') return String(value);
  if (kind === 'numeric') return number(value) ?? null;
  const ms = date(value);
  return ms === undefined ? null : new Date(ms).toISOString();
}

export function sampleLimit(width: number): number {
  return Math.max(1, Math.min(12_000, Math.floor(120_000 / Math.max(1, width))));
}

export function checkWidth(width: number): void {
  if (!width) throw new Error('The source does not contain a table with column names.');
  if (width > MAX_COLUMNS)
    throw new Error(`Use at most ${MAX_COLUMNS} columns, or export a subset first.`);
}

/** Scan every row with bounded memory. Only a deterministic reservoir travels to the UI. */
export class Profile {
  readonly #names: string[];
  readonly #stats;
  readonly #samples: { index: number; row: Cell[] }[] = [];
  readonly #limit: number;
  #state = 91;
  #count = 0;

  constructor(names: readonly string[], limit = sampleLimit(names.length)) {
    checkWidth(names.length);
    this.#names = names.map(
      (name, i) =>
        name
          .split('')
          .filter((char) => char.charCodeAt(0) >= 32 && char.charCodeAt(0) !== 127)
          .join('')
          .trim()
          .slice(0, 120) || `Column ${i + 1}`,
    );
    this.#limit = limit;
    this.#stats = this.#names.map(() => ({
      values: new Set<Cell>(),
      missing: 0,
      capped: false,
      numeric: true,
      dates: true,
      numberMin: Infinity,
      numberMax: -Infinity,
      dateMin: Infinity,
      dateMax: -Infinity,
    }));
  }

  add(read: (column: number) => unknown): void {
    const index = this.#count++;
    this.#state = (Math.imul(this.#state, 1664525) + 1013904223) >>> 0;
    const slot = index < this.#limit ? index : Math.floor((this.#state / 2 ** 32) * this.#count);
    const sample = slot < this.#limit ? new Array<Cell>(this.#names.length) : undefined;
    for (let i = 0; i < this.#names.length; i++) {
      const raw = read(i);
      const value = scalar(raw);
      if (sample) sample[i] = value;
      const s = this.#stats[i]!;
      if (value === null) {
        s.missing++;
        continue;
      }
      if (!s.capped) {
        s.values.add(value);
        s.capped = s.values.size > MAX_DISTINCT;
      }
      if (s.numeric) {
        const n = finiteNumber(raw);
        if (!Number.isFinite(n)) s.numeric = false;
        else {
          s.numberMin = Math.min(s.numberMin, n);
          s.numberMax = Math.max(s.numberMax, n);
        }
      }
      if (s.dates) {
        const n = date(value);
        if (n === undefined) s.dates = false;
        else {
          s.dateMin = Math.min(s.dateMin, n);
          s.dateMax = Math.max(s.dateMax, n);
        }
      }
    }
    if (sample) this.#samples[slot] = { index, row: sample };
  }

  finish(readMs: number, total = this.#count): OpenTable {
    if (!this.#count) throw new Error('There are no data rows to chart.');
    const columns = this.#stats.map((s, i): Column => {
      const kind =
        s.missing === this.#count
          ? 'categorical'
          : s.numeric
            ? 'numeric'
            : s.dates
              ? 'date'
              : 'categorical';
      return {
        id: `c${i}`,
        label: this.#names[i]!,
        kind,
        missing: s.missing,
        distinct: s.values.size,
        distinctCapped: s.capped,
        ...(kind === 'numeric' ? { min: s.numberMin, max: s.numberMax } : {}),
        ...(kind === 'date'
          ? { min: new Date(s.dateMin).toISOString(), max: new Date(s.dateMax).toISOString() }
          : {}),
      };
    });
    return {
      columns,
      rows: this.#samples.sort((a, b) => a.index - b.index).map(({ row }) => row),
      rowCount: total,
      readMs,
      statistics: total === this.#count ? 'full' : 'sample',
    };
  }
}
