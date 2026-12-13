/**
 * PL-M1 page-load policy: the regression budget and the ledger of start-up requests.
 *
 * Timing: on the desktop profile, head and base run on the same machine in one job. A case fails
 * when its median total grows by at least `LOAD_BUDGET.ms` and `LOAD_BUDGET.ratio` together, and
 * is flagged when it crosses only one (small charts are fast, so 10% alone is noise; slow ones are
 * noisy, so 50 ms alone is too).
 *
 * Requests: every request a first visit makes before the chart is drawn is named here, per
 * delivery and figure, with how many times it is made. A new request, or a request made more
 * often, fails until an entry names its cause. Append-only in spirit: change a count or add a
 * request with a dated, measured cause; delete entries when a request is gone.
 */
import type { Delivery, FigureId } from './scenarios.ts';

export const LOAD_BUDGET = { ms: 50, ratio: 0.1 } as const;

export type RequestKey = `${Delivery}.${FigureId}`;

export interface RequestEntry {
  /** As `normalizeRequest` gives it: a path with `[hash]`, or `blob:<type>`. */
  request: string;
  count: number;
  /** When it was added or last changed. */
  date: string;
  /** Why the page makes it: at least 30 characters. */
  cause: string;
}

const ADOPTED = '2026-12-08';
const entry = (request: string, count: number, cause: string, date = ADOPTED): RequestEntry => ({
  request,
  count,
  date,
  cause,
});

// Both deliveries: the text engine (troika-three-text) at its first label.
const TEXT_WORKER: readonly RequestEntry[] = [
  entry(
    'blob:script',
    2,
    'troika-worker-utils: an empty worker that tests worker support, then the text worker. PL-C5.',
  ),
  entry(
    'blob:other',
    12,
    'troika-worker-utils loads eleven initializers for the font parser, font resolver, typesetter and their dependencies, plus one buffer-transfer function, with importScripts on a blob: URL. PL-C5.',
    '2026-12-13',
  ),
];

const SCRIPT: readonly RequestEntry[] = [
  entry(
    'dist/holochart.iife.min.js',
    1,
    'The script-tag build itself (ADR-015), loaded by the page.',
  ),
  // PL-C3 (2026-12-08): no a11y companion request before ready on any of the five charts.
  entry(
    'dist/fonts/texgyreheros-regular.otf',
    2,
    'The default font face: once as a CSS FontFace for text metrics, once by the text worker. PL-B2 makes it one fetch.',
  ),
  ...TEXT_WORKER,
];

const ESM: readonly RequestEntry[] = [
  entry(
    'esm/assets/*.js',
    57,
    'Vite 8.3 builds of the adoption commit and integration branch measured 48 → 57. Source maps attribute the net nine to four render precision, types and text chunks, one runtime chunk, three net Basic trace chunks for text, spatial and streaming helpers, and one Hierarchy calc chunk. Brotli script bodies for the line fixture grew from 631,547 to 635,355 bytes.',
    '2026-12-13',
  ),
  entry(
    'blob:font',
    1,
    'The default font, inlined as a data: URL module in the ESM build, registered as a CSS FontFace from a blob: URL (text-fonts.ts drawableURL).',
  ),
  entry(
    'blob:xhr',
    1,
    'The text worker reads the same blob: URL of the default font to typeset labels.',
  ),
  ...TEXT_WORKER,
];

const withChunks = (entries: readonly RequestEntry[], chunks: number, cause: string) =>
  entries.map((e) => (e.request === 'esm/assets/*.js' ? { ...e, count: chunks, cause } : e));

/** Start-up requests per `<delivery>.<figure>`, measured when PL-M1 was adopted. */
export const STARTUP_REQUESTS: Readonly<Record<RequestKey, readonly RequestEntry[]>> = {
  'script.line': SCRIPT,
  'script.bar': SCRIPT,
  'script.pie': SCRIPT,
  'script.heatmap': SCRIPT,
  'script.scatter': SCRIPT,
  'esm.line': ESM,
  'esm.bar': ESM,
  'esm.pie': withChunks(
    ESM,
    59,
    "The same shared chunk splits raised pie from 50 to 59 in the Vite 8.3 comparison. Pie also loads its own view and the legend's per-slice keys. Brotli script bodies grew from 634,436 to 638,268 bytes.",
  ),
  'esm.heatmap': ESM,
  'esm.scatter': ESM,
};

/** Ledger entries that are malformed or unexplained. */
export function checkLedger(
  ledger: Readonly<Partial<Record<RequestKey, readonly RequestEntry[]>>> = STARTUP_REQUESTS,
): string[] {
  const errors: string[] = [];
  for (const [key, entries] of Object.entries(ledger)) {
    const seen = new Set<string>();
    for (const e of entries ?? []) {
      if (seen.has(e.request)) errors.push(`${key}: ${e.request} is listed twice`);
      seen.add(e.request);
      if (!Number.isSafeInteger(e.count) || e.count < 1)
        errors.push(`${key}: ${e.request} needs a positive count`);
      if (!/^\d{4}-\d{2}-\d{2}$/.test(e.date)) errors.push(`${key}: ${e.request} needs a date`);
      if (e.cause.trim().length < 30) errors.push(`${key}: ${e.request} needs a named cause`);
    }
  }
  return errors;
}
