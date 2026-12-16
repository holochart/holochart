import {
  isPlainObject,
  resolveTemplate,
  type AnyFigure,
  type SupplyDefaultsOptions,
  type Template,
} from '@mk7s/holochart-core';
import type { ChartState } from './state.ts';
import {
  readCssTemplate,
  redrawTemplate,
  removeTemplateListener,
  syncCssTemplate,
  type TemplateSchedule,
} from './template-css.ts';

type Guard = typeof import('@mk7s/holochart-core/untrusted').guardUntrusted;

function darkPreference(runtime: ChartState): MediaQueryList | undefined {
  return runtime.chart.element.ownerDocument.defaultView?.matchMedia?.(
    '(prefers-color-scheme: dark)',
  );
}

function preferredTemplate(runtime: ChartState): string {
  const query = runtime.autoTemplate?.query ?? darkPreference(runtime);
  return query?.matches === false ? 'plotly-classic' : 'holochart';
}

/** Resolve auto for this chart without replacing the user's template in the figure. */
export function withAutoTemplate(runtime: ChartState, figure: AnyFigure): AnyFigure {
  const { layout } = figure;
  if (!isPlainObject(layout) || layout['template'] !== 'auto') return figure;
  return { ...figure, layout: { ...layout, template: preferredTemplate(runtime) } };
}

/** Check URLs supplied by CSS after resolving an untrusted figure's template. */
export function browserTemplate(
  runtime: ChartState,
  figure: AnyFigure,
  template: Template | null | undefined,
  guard?: Guard,
) {
  const selected =
    template === undefined
      ? resolveTemplate(preferredTemplate(runtime), runtime.registry.core).template
      : template;
  const host = readCssTemplate(runtime, selected);
  if (!host) return;
  let resolved = host.template;
  if (guard) {
    const { figure: checked, issues } = guard({
      layout: { template: resolved },
      config: figure.config,
    });
    for (const issue of issues) runtime.registry.core.warnOnce(issue);
    resolved = checked.layout.template;
  }
  // Validate resolved inline values and preserve registered template names.
  const layout = isPlainObject(figure.layout) ? figure.layout : {};
  if (isPlainObject(layout['template']))
    figure = { ...figure, layout: { ...layout, template: resolved } };
  return { figure, template: resolved, values: host.values };
}

/** Sample the same host defaults for synchronous consumers such as animation targets. */
export function applyBrowserDefaults(
  runtime: ChartState,
  figure: AnyFigure,
  options: SupplyDefaultsOptions,
  guard: Guard | undefined,
): AnyFigure {
  if (options.resolvedTemplate !== undefined) return figure;
  const selected = withAutoTemplate(runtime, figure);
  const untrusted = (selected.config as { untrusted?: unknown } | undefined)?.untrusted === true;
  if (untrusted && !guard) return selected;
  const layout = isPlainObject(selected.layout) ? selected.layout : undefined;
  const { template } = resolveTemplate(layout?.['template'], runtime.registry.core);
  const host = browserTemplate(runtime, selected, template, untrusted ? guard : undefined);
  options.resolvedTemplate = host?.template;
  return host?.figure ?? selected;
}

/** Recalculate the defaults on a system change, using the regular chart transaction. */
export function syncAutoTemplate(
  runtime: ChartState,
  enabled: boolean,
  enqueue: TemplateSchedule,
): void {
  if (!enabled) {
    removeTemplateListener(runtime, runtime.autoTemplate?.off);
  } else if (!runtime.autoTemplate) {
    const query = darkPreference(runtime);
    if (!query) return;
    const change = () => redrawTemplate(runtime, enqueue);
    query.addEventListener('change', change);
    const off = () => {
      query.removeEventListener('change', change);
      runtime.autoTemplate = undefined;
    };
    runtime.rootListeners.push(off);
    runtime.autoTemplate = { query, off };
  }
}

export function syncTemplates(
  runtime: ChartState,
  auto: boolean,
  host: ReturnType<typeof browserTemplate>,
  enqueue: TemplateSchedule,
): void {
  syncAutoTemplate(runtime, auto, enqueue);
  syncCssTemplate(runtime, host?.values, enqueue);
}
