/** Save/restore a live chart in the share payload without replaying its active frame. */
import {
  decodeSharePayload,
  shareFigure,
  type SharePayload,
  type ShareTheme,
} from '@mk7s/holochart-core/share';
import { isPlainObject } from '@mk7s/holochart-core';
import { createChart, type Chart, type ChartOptions } from './chart.ts';
import { chartToJSON, type ChartToJSONOptions } from './json.ts';

export interface ChartToShareOptions extends ChartToJSONOptions {
  readonly holochart: string;
  readonly theme?: ShareTheme;
}

/** Save the current data and layout, with the last active frame name for viewer controls. */
export function chartToSharePayload(chart: Chart, options: ChartToShareOptions): SharePayload {
  const figure = chartToJSON(chart, options);
  const frame = chart.fullLayout?.['_currentFrame'];
  const original = isPlainObject(figure.layout) ? figure.layout['template'] : undefined;
  const template = original === undefined ? chart.registry.core.defaultTemplate : original;
  const theme =
    options.theme ??
    (typeof template === 'string' || isPlainObject(template)
      ? ({ mode: 'fixed', template } as ShareTheme)
      : undefined);
  return decodeSharePayload({
    v: 1,
    holochart: options.holochart,
    figure,
    ...(typeof frame === 'string' && { view: { frame } }),
    ...(theme !== undefined && { theme }),
  });
}

/** Restore an already validated-for-display payload. Theme-only payloads cannot create charts. */
export function fromSharePayload(el: HTMLElement, json: unknown, options?: ChartOptions): Chart {
  const payload = decodeSharePayload(json);
  const figure = shareFigure(payload);
  if (!figure) throw new TypeError('Holochart share: payload does not contain a chart');
  const frame = payload.view?.frame;
  return createChart(el, figure, {
    ...options,
    ...(frame !== undefined && { initialFrame: frame }),
  });
}
