/**
 * Types of `window.Holochart`, the global of the script-tag build (`dist/holochart.iife.min.js`,
 * ADR-015), for code that uses Holochart from a `<script>` tag instead of `import`. Add them with
 *
 * ```ts
 * /// <reference types="@mk7s/holochart/global" />
 * ```
 *
 * or `"types": ["@mk7s/holochart/global"]` in `tsconfig.json` / `jsconfig.json`.
 *
 * The core initially exposes the basic charts. Family exports become available after their
 * companion loads; the all-in-one script provides them immediately. Type-only exports
 * (`Figure`, …) are imported from `@mk7s/holochart` as usual.
 *
 * The script sets a few more properties for the add-on: `__iife` and the `@internal` exports of the
 * packages the 3D code imports. They are not typed here and are not API.
 */
import type * as Bundle from './dist/index.js';
import type * as Traces3D from '@mk7s/holochart-traces-3d';
import type * as TracesStats from '@mk7s/holochart-traces-stats';
import type * as TracesSci from '@mk7s/holochart-traces-sci';
import type * as TracesHier from '@mk7s/holochart-traces-hier';
import type * as TracesFinance from '@mk7s/holochart-traces-finance';
import type * as TracesGraph from '@mk7s/holochart-traces-graph';
import type * as TracesMap from '@mk7s/holochart-traces-map';

/** The public names installed by the companion scripts. */
type AddOnName = (
  | keyof typeof Traces3D
  | keyof typeof TracesStats
  | keyof typeof TracesSci
  | keyof typeof TracesHier
  | keyof typeof TracesFinance
  | 'extrudedIcicle'
  | 'extrudedTreemap'
  | 'express'
) &
  keyof typeof Bundle;

/** `window.Holochart`: the core and the exports of installed companions. */
export type HolochartGlobal = Omit<typeof Bundle, AddOnName> &
  Partial<Pick<typeof Bundle, AddOnName>> &
  Partial<Omit<typeof TracesGraph & typeof TracesMap, keyof typeof Bundle>> & {
    /** Fetch companions for known trace types or family names without drawing a chart. */
    preload(types: readonly string[]): Promise<void>;
  };

declare global {
  /** The script-tag build's global (`holochart.iife.min.js`). */
  var Holochart: HolochartGlobal;
  interface Window {
    /** The script-tag build's global (`holochart.iife.min.js`). */
    Holochart: HolochartGlobal;
  }
}
