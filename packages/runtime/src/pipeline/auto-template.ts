import { isPlainObject, type AnyFigure } from '@mk7s/holochart-core';
import { ignoreRejection } from './errors.ts';
import { schedule } from './scheduler.ts';
import type { ChartState } from './state.ts';

function darkPreference(runtime: ChartState): MediaQueryList | undefined {
  return runtime.chart.element.ownerDocument.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );
}

/** Resolve auto for this chart without replacing the user's template in the figure. */
export function withAutoTemplate(runtime: ChartState, figure: AnyFigure): AnyFigure {
  const { layout } = figure;
  if (!isPlainObject(layout) || layout['template'] !== 'auto') return figure;
  const query = runtime.autoTemplate?.query ?? darkPreference(runtime);
  const template = query?.matches === false ? 'plotly-classic' : 'holochart';
  return { ...figure, layout: { ...layout, template } };
}

/** Recalculate the defaults on a system change, using the regular chart transaction. */
export function syncAutoTemplate(runtime: ChartState, enabled: boolean): void {
  if (!enabled) {
    runtime.autoTemplate?.off();
    runtime.autoTemplate = undefined;
  } else if (!runtime.autoTemplate) {
    const query = darkPreference(runtime);
    if (!query) return;
    const change = () => {
      schedule(runtime, (plan) => {
        plan.full = plan.layoutOther = true;
      }).catch(ignoreRejection);
    };
    query.addEventListener('change', change);
    runtime.autoTemplate = { query, off: () => query.removeEventListener('change', change) };
  }
}
