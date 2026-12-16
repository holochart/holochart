/**
 * Shared between the Node side of the comparison benchmark (`cli.ts`, `report.ts`) and the
 * in-page harness (`page.ts`): plain types only, no DOM or Node code.
 */

/** A charting library, or one way of using it, measured by the comparison. */
export type LibraryId = 'holochart' | 'plotly' | 'plotly-gl' | 'd3-svg' | 'd3-canvas';

/** The chart built for a scenario. Every library builds the same chart from the same data. */
export type ChartSpec =
  | {
      kind: 'scatter';
      points: number;
      /** Holochart only: `marker.aggregate: 'auto'`. */ aggregate?: boolean;
      /** X-sorted columns to exercise visible-range paging. */ paged?: boolean;
    }
  | { kind: 'line'; points: number }
  | { kind: 'heatmap'; columns: number; rows: number }
  | { kind: 'candlestick'; bars: number }
  | { kind: 'scatter3d'; points: number }
  | { kind: 'surface'; size: number }
  | { kind: 'dashboard'; charts: number; points: number }
  | ({ kind: 'stream'; window: number } & ({ perFrame: number } | { perSecond: number }));

/** What the page harness is asked to mount. */
export interface MountRequest {
  library: LibraryId;
  chart: ChartSpec;
  /** Chart size in CSS pixels (each chart's size for a dashboard). */
  width: number;
  height: number;
}

export interface MountResult {
  /** Data generation, before the clock for the first draw starts. Not part of any comparison. */
  generateMs: number;
  /**
   * From the library call to the second animation frame after its promise resolved, plus a
   * `gl.finish()` on every WebGL canvas: the time until the chart is on screen.
   */
  firstDrawMs: number;
  /** JS heap growth from before the data was generated to after the first draw, after GC. */
  heapMB: number | null;
  /** `webglcontextlost` events seen on the page (charts that went blank). */
  contextsLost: number;
  /** WebGL canvases in the page after the first draw. */
  webglCanvases: number;
}

export interface Stats {
  mean: number;
  p50: number;
  p95: number;
  max: number;
}

/** Animation frames recorded while the input (a drag or wheel) ran. */
export interface FrameStats {
  frames: number;
  durationMs: number;
  fps: number;
  frameMs: Stats;
  /** Frames longer than 50 ms: visible stalls. */
  longFrames: number;
}

/** A stream: samples offered to the library in animation-frame batches. */
export interface StreamResult {
  frames: FrameStats;
  /** Main-thread time inside the library's append call, per frame. */
  appendMs: Stats;
  /** Number of samples delivered during the run. Absent in older reports. */
  samples?: number;
}

/** One measured run of one library on one scenario. */
export interface RunResult {
  mount: MountResult;
  drag: FrameStats | null;
  /** From the last drag input until the chart stops working (500 ms of short frames). */
  dragSettleMs: number | null;
  wheel: FrameStats | null;
  wheelSettleMs: number | null;
  stream: StreamResult | null;
  /** Dispatch-to-hover-event timings after warmup. First response includes any startup retries. */
  hover?: { samplesMs: number[]; attempts: number; firstResponseMs?: number | null };
  /** Resident buffer bytes in the benchmark browser's GPU process, by Linux DRM memory region. */
  gpuMemory?: Record<string, { beforeBytes: number; firstDrawBytes: number }>;
  /** Scrolling the page from top to bottom (dashboards). Absent in results saved before it. */
  scroll?: FrameStats | null;
  /** Bytes of every file the page fetched for the library (scripts, fonts, workers). */
  fetched: { path: string; bytes: number }[];
}

/** A run that did not finish, and why. */
export interface RunFailure {
  error: string;
}
