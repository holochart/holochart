/**
 * DOM helpers for the hurricanes demo: the shared look and `mount` of the other demos, and
 * `mountViews` for a chart with a toggle above it.
 *
 * A `.mts` file, so the example registry does not treat it as an example.
 */
import { createChart, type FigureInput } from '@mk7s/holochart';
import type { ExampleHandle } from '../../_lib/types.ts';
import { chartConfig, frame, isNarrow, segmented, settled } from '../openrouter/ui.mts';

export { LOOK } from '../openrouter/ui.mts';
export { mount } from '../tirzepatide/ui.mts';

/** A chart with a segmented toggle: each view is a whole figure, applied with `chart.react`. */
export function mountViews<T extends string>(
  el: HTMLElement,
  label: string,
  views: readonly { value: T; text: string }[],
  build: (view: T, narrow: boolean) => FigureInput,
): ExampleHandle {
  const { chartEl, toolbar, dispose } = frame(el);
  const narrow = isNarrow(el);
  const figure = (view: T): FigureInput => ({
    ...build(view, narrow),
    config: chartConfig(narrow),
  });
  const chart = createChart(chartEl, figure(views[0]!.value));
  segmented(toolbar, label, views, (view) => void chart.react(figure(view)));
  return {
    ready: settled(chart),
    renderer: chart.three.renderer,
    dispose: () => {
      chart.destroy();
      dispose();
    },
  };
}
