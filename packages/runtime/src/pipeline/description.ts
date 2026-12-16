import { ignoreRejection } from './errors.ts';
import type { ChartState } from './state.ts';
import { defaults, isUntrusted } from './run.ts';
import { describeChart, type ChartDescription } from '../a11y/describe.ts';
import { loadChartSummary } from '../a11y/features.ts';
import { schedule } from './scheduler.ts';
import { fontsChanged } from './update-plan.ts';

/** The accessible name and trace summaries, from defaults alone (no GPU), for the fallback. */
export function fallbackText(runtime: ChartState): string[] {
  // No chart is running to guard the input. Keep the host's generic WebGL fallback instead.
  if (isUntrusted(runtime.figure)) return [];
  try {
    const { fullLayout, fullData, fullConfig } = defaults(runtime, runtime.figure, false);
    const { label, traces } = describeChart({
      fullLayout,
      fullData,
      fullConfig,
      axes: new Map(),
      module: () => undefined,
      calc: () => undefined,
      summarize: null,
      tables: false,
    });
    return [label, ...traces];
  } catch {
    return [];
  }
}

export function onFontsChanged(runtime: ChartState): void {
  if (runtime.destroyed) return;
  schedule(runtime, fontsChanged).catch(ignoreRejection);
}

export function describe(runtime: ChartState, maxRows?: number): ChartDescription | undefined {
  const full = runtime.full;
  if (!full) return undefined;
  const a11y = full.fullConfig.a11y;
  return describeChart({
    fullLayout: full.fullLayout,
    fullData: full.fullData,
    fullConfig: full.fullConfig,
    axes: runtime.axes,
    module: (i) => runtime.traces[i]?.module,
    calc: (i) => {
      const slot = runtime.traces[i];
      return slot?.hasCalc ? { value: slot.calc } : undefined;
    },
    summarize: a11y.summaries ? runtime.summarize : null,
    onPending: () => loadSummary(runtime),
    // A trace's `describe` is still loading: describe the chart again when it is there.
    onParts: (load) => {
      runtime.partsLoad = Promise.all([runtime.partsLoad, load]).then(
        () => runtime.destroyed || runtime.a11y?.update(),
      );
    },
    tables: maxRows !== undefined || a11y.dataTable !== false,
    maxRows,
  });
}

/** Load the summary code (E17.2), then describe the chart again. */
export function loadSummary(runtime: ChartState): void {
  runtime.summaryLoad ??= loadChartSummary().then(
    (m) => {
      runtime.summarize = m.summarizeChart;
      if (!runtime.destroyed) runtime.a11y?.update();
    },
    (error: unknown) => {
      runtime.summarize = null;
      console.warn('holochart: loading the chart summary failed', error);
    },
  );
}
