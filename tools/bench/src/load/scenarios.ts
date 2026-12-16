/**
 * PL-M1: what the page-load benchmark loads. A case is one delivery (how the page gets
 * Holochart), one figure, one network profile and one visit kind; its id is
 * `<delivery>.<figure>.<profile>.<visit>`.
 */

/** How the page gets Holochart. */
export const DELIVERIES = {
  /** `holochart.iife.min.js` with a classic `<script>` tag, as the docs' CDN snippet does. */
  script: 'Script tag (holochart.iife.min.js)',
  /** An app built with Vite that imports `createChart` from `@mk7s/holochart`. */
  esm: 'ESM app built with Vite (import from @mk7s/holochart)',
} as const;
export type Delivery = keyof typeof DELIVERIES;

/** Network and CPU conditions, Lighthouse-like. Throughput in bytes per second. */
export interface NetworkProfile {
  label: string;
  /** Round-trip latency added to every request, ms. */
  latencyMs: number;
  downloadBps: number;
  uploadBps: number;
  /** CPU slowdown factor (1: none). */
  cpu: number;
}

const MBIT = (1024 * 1024) / 8;

export const PROFILES = {
  desktop: { label: 'Desktop, no throttling', latencyMs: 0, downloadBps: 0, uploadBps: 0, cpu: 1 },
  'fast-4g': {
    label: 'Fast 4G (9 Mbit/s, 40 ms), 4× CPU',
    latencyMs: 40,
    downloadBps: 9 * MBIT,
    uploadBps: 1.5 * MBIT,
    cpu: 4,
  },
  'slow-4g': {
    label: 'Slow 4G (1.6 Mbit/s, 150 ms), 4× CPU',
    latencyMs: 150,
    downloadBps: 1.6 * MBIT,
    uploadBps: 0.75 * MBIT,
    cpu: 4,
  },
} as const satisfies Record<string, NetworkProfile>;
export type ProfileId = keyof typeof PROFILES;

/** Budgets apply to this profile; the throttled ones are reported, not gated (noisy, slow). */
export const GATED_PROFILE: ProfileId = 'desktop';

export const VISITS = {
  /** A new browser context: empty HTTP cache and code cache. */
  first: 'First visit (empty caches)',
  /** The third load in one context: the script in the HTTP cache and V8's code cache. */
  repeat: 'Repeat visit (warm caches)',
} as const;
export type Visit = keyof typeof VISITS;

const N = (n: number) => Array.from({ length: n }, (_, i) => i);
/** Deterministic noise in [-1, 1], so every run draws the same data. */
const wave = (i: number) => Math.sin(i * 12.9898) * 0.5 + Math.sin(i * 0.37) * 0.5;

export interface Figure {
  label: string;
  figure: { data: Record<string, unknown>[]; layout: Record<string, unknown> };
}

const SIZE = { width: 640, height: 400 };

export const FIGURES = {
  line: {
    label: 'Line, 50 points, with a title',
    figure: {
      data: [
        {
          type: 'scatter',
          mode: 'lines',
          x: N(50),
          y: N(50).map((i) => Math.round((Math.sin(i / 5) * 10 + i) * 100) / 100),
        },
      ],
      layout: { title: { text: 'Revenue' }, ...SIZE },
    },
  },
  bar: {
    label: 'Bar, 4 categories',
    figure: {
      data: [{ type: 'bar', x: ['North', 'South', 'East', 'West'], y: [3, 5, 2, 6] }],
      layout: SIZE,
    },
  },
  pie: {
    label: 'Pie, 5 slices',
    figure: {
      data: [{ type: 'pie', labels: ['A', 'B', 'C', 'D', 'E'], values: [30, 25, 20, 15, 10] }],
      layout: SIZE,
    },
  },
  heatmap: {
    label: 'Heatmap, 100 × 100',
    figure: {
      data: [
        {
          type: 'heatmap',
          z: N(100).map((r) =>
            N(100).map((c) => Math.round(Math.sin(r / 9) * Math.cos(c / 7) * 1000) / 1000),
          ),
        },
      ],
      layout: SIZE,
    },
  },
  scatter: {
    label: 'Scatter, 10,000 markers',
    figure: {
      data: [
        {
          type: 'scatter',
          mode: 'markers',
          x: N(10_000).map((i) => Math.round(wave(i) * 1000) / 1000),
          y: N(10_000).map((i) => Math.round(wave(i + 7919) * 1000) / 1000),
        },
      ],
      layout: SIZE,
    },
  },
} as const satisfies Record<string, Figure>;
export type FigureId = keyof typeof FIGURES;

export type CaseId = `${Delivery}.${FigureId}.${ProfileId}.${Visit}`;

export interface CaseSpec {
  id: CaseId;
  delivery: Delivery;
  figure: FigureId;
  profile: ProfileId;
  visit: Visit;
}

export function caseId(spec: Omit<CaseSpec, 'id'>): CaseId {
  return `${spec.delivery}.${spec.figure}.${spec.profile}.${spec.visit}`;
}

/** Every combination of the given deliveries, figures, profiles and visits. */
export function cases(
  deliveries: readonly Delivery[] = Object.keys(DELIVERIES) as Delivery[],
  figures: readonly FigureId[] = Object.keys(FIGURES) as FigureId[],
  profiles: readonly ProfileId[] = [GATED_PROFILE],
  visits: readonly Visit[] = Object.keys(VISITS) as Visit[],
): CaseSpec[] {
  return deliveries.flatMap((delivery) =>
    figures.flatMap((figure) =>
      profiles.flatMap((profile) =>
        visits.map((visit) => ({
          id: caseId({ delivery, figure, profile, visit }),
          delivery,
          figure,
          profile,
          visit,
        })),
      ),
    ),
  );
}

/** Parses `a,b` against a set of known ids. */
export function pick<T extends string>(
  value: string | undefined,
  known: Record<T, unknown>,
  what: string,
): T[] | undefined {
  if (value === undefined) return undefined;
  const ids = value.split(',').filter(Boolean);
  for (const id of ids)
    if (!Object.hasOwn(known, id))
      throw new Error(`Unknown ${what} "${id}"; use ${Object.keys(known).join(', ')}`);
  return ids as T[];
}
