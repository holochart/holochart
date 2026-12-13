/**
 * Scenarios of the comparison benchmark (backlogv3 V3-W1). Each builds the same chart from the
 * same generated data in every listed library, then drives it with real mouse input.
 *
 * Which libraries run where:
 *
 * - `plotly` is plotly.js with the trace type a Plotly user writes first (`scatter`, SVG);
 *   `plotly-gl` is the WebGL variant a Plotly user switches to for size (`scattergl`). Both run
 *   where Plotly has the choice, so neither Plotly result is a straw man.
 * - `d3-svg` is the idiomatic d3 chart: one SVG element per mark, `d3-zoom` on a group.
 *   `d3-canvas` is what a careful d3 user writes for size: d3 scales and zoom, Canvas 2D marks
 *   batched by colour. d3 has no 3D, no candlestick and no dashboard of its own, so it is absent
 *   there rather than given code no d3 user would write.
 * - A library is left out of a size it cannot reasonably reach (SVG with a million nodes); the
 *   report says so instead of counting a timeout as a result.
 */
import type { ChartSpec, LibraryId } from './types.ts';

export interface Scenario {
  id: string;
  title: string;
  chart: ChartSpec;
  libraries: readonly LibraryId[];
  /** Libraries deliberately not run at this size, with the reason shown in the report. */
  skipped?: Partial<Record<LibraryId, string>>;
  /** Drag in the plot (pan in 2D, orbit in 3D), then wheel-zoom. */
  interact: boolean;
  /** A stress case that runs only when named exactly in `--only`. */
  manual?: boolean;
  width?: number;
  height?: number;
  /** Viewport for the page, when larger than the default (dashboards). */
  viewport?: { width: number; height: number };
  /** Scroll the page from top to bottom and record the frames (dashboards). */
  scroll?: boolean;
  /** Default duration of this stream, when longer than the standard five seconds. */
  streamMs?: number;
}

const ALL_2D: readonly LibraryId[] = ['holochart', 'plotly', 'plotly-gl', 'd3-svg', 'd3-canvas'];
const NO_SVG = 'One SVG element per point does not finish at this size.';
const HOLOCHART_ONLY =
  'A Holochart extension (GPU point density); the plain scatter-10m row compares libraries.';

export const SCENARIOS: readonly Scenario[] = [
  {
    id: 'scatter-10k',
    title: 'Scatter, 10,000 points, colour scale',
    chart: { kind: 'scatter', points: 10_000 },
    libraries: ALL_2D,
    interact: true,
  },
  {
    id: 'scatter-100k',
    title: 'Scatter, 100,000 points, colour scale',
    chart: { kind: 'scatter', points: 100_000 },
    libraries: ALL_2D,
    interact: true,
  },
  {
    id: 'scatter-1m',
    title: 'Scatter, 1,000,000 points, colour scale',
    chart: { kind: 'scatter', points: 1_000_000 },
    libraries: ['holochart', 'plotly-gl', 'd3-canvas'],
    skipped: { plotly: NO_SVG, 'd3-svg': NO_SVG },
    interact: true,
  },
  {
    id: 'scatter-10m',
    title: 'Scatter, 10,000,000 points, colour scale',
    chart: { kind: 'scatter', points: 10_000_000 },
    libraries: ['holochart', 'plotly-gl', 'd3-canvas'],
    skipped: { plotly: NO_SVG, 'd3-svg': NO_SVG },
    interact: true,
  },
  {
    id: 'scatter-10m-density',
    title: "Scatter, 10,000,000 points, `marker.aggregate: 'auto'` (Holochart only)",
    chart: { kind: 'scatter', points: 10_000_000, aggregate: true },
    libraries: ['holochart'],
    skipped: {
      plotly: HOLOCHART_ONLY,
      'plotly-gl': HOLOCHART_ONLY,
      'd3-svg': HOLOCHART_ONLY,
      'd3-canvas': HOLOCHART_ONLY,
    },
    interact: true,
  },
  {
    id: 'scatter-100m-density',
    title: 'Scatter, 100,000,000 points in X order (paged GPU density, Holochart only)',
    chart: { kind: 'scatter', points: 100_000_000, aggregate: true, paged: true },
    libraries: ['holochart'],
    interact: true,
    manual: true,
  },
  {
    id: 'line-1m',
    title: 'Line, 1,000,000 samples',
    chart: { kind: 'line', points: 1_000_000 },
    libraries: ALL_2D,
    interact: true,
  },
  {
    id: 'heatmap-1k',
    title: 'Heatmap, 1000 × 1000 cells',
    chart: { kind: 'heatmap', columns: 1000, rows: 1000 },
    libraries: ['holochart', 'plotly', 'd3-canvas'],
    skipped: { 'd3-svg': NO_SVG },
    interact: true,
  },
  {
    id: 'heatmap-4k',
    title: 'Heatmap, 4096 × 4096 cells',
    chart: { kind: 'heatmap', columns: 4096, rows: 4096 },
    libraries: ['holochart', 'plotly', 'd3-canvas'],
    skipped: { 'd3-svg': NO_SVG },
    interact: true,
    manual: true,
  },
  {
    id: 'candlestick-50k',
    title: 'Candlestick, 50,000 bars',
    chart: { kind: 'candlestick', bars: 50_000 },
    libraries: ['holochart', 'plotly'],
    interact: true,
  },
  {
    id: 'scatter3d-100k',
    title: '3D scatter, 100,000 points',
    chart: { kind: 'scatter3d', points: 100_000 },
    libraries: ['holochart', 'plotly'],
    interact: true,
  },
  {
    id: 'scatter3d-1m',
    title: '3D scatter, 1,000,000 points',
    chart: { kind: 'scatter3d', points: 1_000_000 },
    libraries: ['holochart', 'plotly'],
    interact: true,
  },
  {
    id: 'surface-512',
    title: '3D surface, 512 × 512 grid',
    chart: { kind: 'surface', size: 512 },
    libraries: ['holochart', 'plotly'],
    interact: true,
  },
  {
    id: 'dashboard-24',
    title: 'Dashboard, 24 scatter charts of 10,000 points',
    chart: { kind: 'dashboard', charts: 24, points: 10_000 },
    libraries: ['holochart', 'plotly', 'plotly-gl'],
    interact: false,
    width: 300,
    height: 240,
    viewport: { width: 1920, height: 1080 },
  },
  {
    id: 'dashboard-200',
    title: 'Dashboard, 200 scatter charts of 1,000 points, scrolled top to bottom',
    chart: { kind: 'dashboard', charts: 200, points: 1_000 },
    libraries: ['holochart', 'plotly', 'plotly-gl'],
    interact: false,
    scroll: true,
    width: 300,
    height: 240,
    viewport: { width: 1920, height: 1080 },
  },
  {
    id: 'stream-10k',
    title: 'Streaming line, 10,000-sample window, 20 samples appended per frame',
    chart: { kind: 'stream', window: 10_000, perFrame: 20 },
    libraries: ALL_2D,
    interact: false,
  },
  {
    id: 'stream-1k-60s',
    title: 'Sustained stream, 1,000 samples per second in a 10,000-sample window',
    chart: { kind: 'stream', window: 10_000, perSecond: 1_000 },
    libraries: ALL_2D,
    interact: false,
    manual: true,
    streamMs: 60_000,
  },
];

/** Every library's label in the report. */
export const LIBRARY_LABELS: Record<LibraryId, string> = {
  holochart: 'Holochart',
  plotly: 'plotly.js',
  'plotly-gl': 'plotly.js (WebGL trace)',
  'd3-svg': 'd3 (SVG)',
  'd3-canvas': 'd3 (Canvas 2D)',
};
