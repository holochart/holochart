/**
 * Texts of a defaulted figure that depend on other parts of it: `%{meta…}` in titles, labels and
 * trace names, and the placeholder titles that Plotly's chart editor leaves in saved figures.
 */
import { getIn } from '../path/path.ts';
import { isPlainObject } from '../util/objects.ts';
import type { FullLayout, FullTrace } from './types.ts';

/** `Click to enter X2 axis title` and the like: Plotly shows these only while editing. */
const PLACEHOLDER = /^Click to enter (Plot|[XY]\d* axis|Colorscale) (sub)?title$/;

/** Containers of user values that are not texts of the figure. */
const OPAQUE = new Set(['meta', 'template', 'args', 'args2']);

/** Fill `%{key}` from `values`; what is not there becomes empty (Plotly's `templateString`). */
function fill(text: string, values: Readonly<Record<string, unknown>>): string {
  return text.replace(/%\{([^\s%{}]*)\}/g, (_match, path: string) => {
    let v: unknown;
    try {
      v = getIn(values, path);
    } catch {
      // Not a path (`%{}`, `%{a[}`): nothing to fill in.
    }
    return v == null ? '' : String(v);
  });
}

/** Fill every `text` and `label` in a container (titles, annotations, buttons, slider steps). */
function fillAll(node: unknown, values: Readonly<Record<string, unknown>>): void {
  if (Array.isArray(node)) for (const item of node) fillAll(item, values);
  else if (isPlainObject(node))
    for (const key in node) {
      const v = node[key];
      if (typeof v === 'string') {
        if ((key === 'text' || key === 'label') && v.includes('%{')) node[key] = fill(v, values);
      } else if (!key.startsWith('_') && !OPAQUE.has(key)) fillAll(v, values);
    }
}

function clearPlaceholder(owner: unknown, path: string): void {
  const title = getIn(owner, path);
  if (isPlainObject(title) && PLACEHOLDER.test(String(title['text']))) title['text'] = '';
}

/** Finish the texts of a figure, in place. */
export function supplyTexts(fullLayout: FullLayout, fullData: readonly FullTrace[]): void {
  clearPlaceholder(fullLayout, 'title');
  clearPlaceholder(fullLayout, 'title.subtitle');
  for (const key in fullLayout)
    if (/^[xy]axis\d*$/.test(key)) clearPlaceholder(fullLayout[key], 'title');
    else if (key.startsWith('coloraxis')) clearPlaceholder(fullLayout[key], 'colorbar.title');

  const layout = { meta: fullLayout['meta'] };
  let data: unknown[] | undefined;
  for (const [i, trace] of fullData.entries()) {
    clearPlaceholder(trace, 'colorbar.title');
    clearPlaceholder(trace, 'marker.colorbar.title');
    const own = trace['meta'];
    if (own) (data ??= [])[i] = { meta: own };
    if (!own && !layout.meta) continue;
    const values = { meta: own || layout.meta, layout };
    if (typeof trace.name === 'string') trace.name = fill(trace.name, values);
    for (const path of ['title', 'colorbar.title', 'marker.colorbar.title'])
      fillAll(getIn(trace, path), values);
  }
  if (data || layout.meta) fillAll(fullLayout, { ...layout, layout, data });
}
