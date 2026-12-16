import { isPlainObject, type Template } from '@mk7s/holochart-core';
import type { ChartState } from './state.ts';
import { hasVariables } from './template-candidates.ts';
import { ignoreRejection } from './errors.ts';

const VARIABLE = /^var\(\s*(--[^\s(),]+)\s*(?:,\s*([\s\S]*))?\)$/u;

export type TemplateSchedule = typeof import('./scheduler.ts').schedule;

export function redrawTemplate(runtime: ChartState, enqueue: TemplateSchedule): void {
  enqueue(runtime, (plan) => {
    plan.full = plan.layoutOther = true;
  }).catch(ignoreRejection);
}

export function removeTemplateListener(runtime: ChartState, off?: () => void): void {
  if (!off) return;
  runtime.rootListeners.splice(runtime.rootListeners.indexOf(off), 1);
  off();
}

/** Resolve template fields against the chart element, without changing the authored template. */
export function readCssTemplate(
  runtime: ChartState,
  template: Template | null,
): { template: Template; values: ReadonlyMap<string, string> } | undefined {
  const element = runtime.chart.element;
  const browser = element.ownerDocument.defaultView;
  if (!browser) return;
  if (!hasVariables(template)) return;

  let style: CSSStyleDeclaration | undefined;
  const values = new Map<string, string>();
  const copies = new WeakMap<object, object>();
  const resolve = (value: unknown): unknown => {
    if (typeof value === 'string') {
      const match = VARIABLE.exec(value.trim());
      if (!match) return value;
      const name = match[1]!;
      let computed = values.get(name);
      if (computed === undefined) {
        style ??= browser.getComputedStyle(element);
        computed = style.getPropertyValue(name).trim();
        values.set(name, computed);
      }
      return computed || resolve(match[2]);
    }
    if (!Array.isArray(value) && !isPlainObject(value)) return value;
    const previous = copies.get(value);
    if (previous) return previous;
    if (Array.isArray(value)) {
      const out = new Array<unknown>(value.length);
      copies.set(value, out);
      value.forEach((entry, index) => {
        out[index] = resolve(entry);
      });
      return out;
    }
    const out: Record<string, unknown> = {};
    copies.set(value, out);
    for (const [key, raw] of Object.entries(value)) {
      const resolved = resolve(raw);
      if (resolved !== undefined)
        Object.defineProperty(out, key, {
          value: resolved,
          configurable: true,
          writable: true,
          enumerable: true,
        });
    }
    return out;
  };
  const resolved = resolve(template) as Template;
  return values.size > 0 ? { template: resolved, values } : undefined;
}

/** Refresh defaults after a host style change, when it affects a variable this chart uses. */
export function syncCssTemplate(
  runtime: ChartState,
  values: ReadonlyMap<string, string> | undefined,
  enqueue: TemplateSchedule,
): void {
  if (!values) {
    removeTemplateListener(runtime, runtime.cssTemplate?.off);
    return;
  }
  if (runtime.cssTemplate) {
    runtime.cssTemplate.values = values;
    return;
  }
  const element = runtime.chart.element;
  const document = element.ownerDocument;
  const browser = document.defaultView;
  if (!browser) return;
  const refresh = () => {
    const state = runtime.cssTemplate;
    if (!state) return;
    const style = browser.getComputedStyle(element);
    const current = new Map(
      [...state.values.keys()].map((name) => [name, style.getPropertyValue(name).trim()]),
    );
    if ([...current].every(([name, value]) => state.values.get(name) === value)) return;
    state.values = current;
    redrawTemplate(runtime, enqueue);
  };
  const observer = new browser.MutationObserver(refresh);
  for (let ancestor: Element | null = element; ancestor;) {
    observer.observe(ancestor, { attributes: true, childList: true });
    const root = ancestor.getRootNode();
    ancestor = ancestor.parentElement ?? ('host' in root ? (root as ShadowRoot).host : null);
  }
  observer.observe(document.head, {
    attributes: true,
    childList: true,
    characterData: true,
    subtree: true,
  });
  const query = browser.matchMedia?.('(prefers-color-scheme: dark)');
  query?.addEventListener('change', refresh);
  browser.addEventListener('resize', refresh);
  const stylesheetLoaded = (event: Event) => {
    const link = event.target;
    if (link instanceof browser.HTMLLinkElement && link.relList.contains('stylesheet')) refresh();
  };
  document.addEventListener('load', stylesheetLoaded, true);
  const off = () => {
    observer.disconnect();
    query?.removeEventListener('change', refresh);
    browser.removeEventListener('resize', refresh);
    document.removeEventListener('load', stylesheetLoaded, true);
    runtime.cssTemplate = undefined;
  };
  runtime.rootListeners.push(off);
  runtime.cssTemplate = {
    values,
    off,
    exportLayout: () => ({
      ...runtime.figure.layout,
      template: runtime.full?.fullLayout.template,
    }),
  };
  refresh();
}
