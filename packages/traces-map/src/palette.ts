import {
  attr,
  getColorscale,
  isPlainObject,
  toRGBA,
  type Children,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import { sampleColorscale, type Colorscale } from '@mk7s/holochart-render';
import type { ColorbarSpec } from '@mk7s/holochart-runtime';
import {
  coloraxisLayoutSchema,
  colorbarAttributes,
  numericExtent,
  resolveColorMapping,
  rgbaToCss,
  supplyColorbarDefaults,
  supplyColorscaleDefaults,
} from '@mk7s/holochart-traces-basic';
import { mapAttributes, supplyMapLayout } from './layout.ts';
import { densityExtent } from './density-data.ts';

export const shadedMapLayoutSchema: Children = /* @__PURE__ */ (() => ({
  map: mapAttributes,
  ...coloraxisLayoutSchema,
}))();

export function supplyShadedMapLayout(
  input: Readonly<Record<string, unknown>>,
  layout: FullLayout,
  ctx: LayoutDefaultsContext,
) {
  supplyMapLayout(input, layout, ctx);
  for (const trace of ctx.fullData) {
    const id = trace['coloraxis'];
    if (trace.visible === false || typeof id !== 'string') continue;
    let extent: readonly [number, number];
    switch (trace.type) {
      case 'densitymap':
      case 'densitymapbox':
        extent = densityExtent(trace);
        break;
      case 'choroplethmap':
      case 'choroplethmapbox':
        extent = numericExtent((trace['z'] as ArrayLike<unknown> | undefined) ?? []);
        break;
      default:
        continue;
    }
    const axisInput = input[id];
    supplyColorscaleDefaults(
      isPlainObject(axisInput) ? axisInput : undefined,
      ctx.coerce,
      `${id}.`,
      { inTrace: false, showscale: true },
    );
    const axis = layout[id];
    if (isPlainObject(axis)) {
      axis['_min'] = Math.min(extent[0], Number(axis['_min'] ?? Infinity));
      axis['_max'] = Math.max(extent[1], Number(axis['_max'] ?? -Infinity));
    }
  }
}

export const mapColorbarAttributes = {
  coloraxis: attr.subplotId({
    dflt: 'coloraxis',
    editType: ['style', 'layout'],
    description: 'Share a colorscale, range and colorbar through a layout color axis.',
  }),
  showscale: attr.boolean({
    dflt: true,
    editType: ['colorbars', 'layout'],
    description: 'Show a colorbar for this trace.',
  }),
  colorbar: colorbarAttributes,
};

export function supplyMapColorbarDefaults(
  input: Readonly<Record<string, unknown>>,
  coerce: TraceDefaultsContext['coerce'],
) {
  if (input['coloraxis'] !== undefined && coerce('coloraxis', null)) return;
  if (coerce('showscale')) supplyColorbarDefaults(coerce, '');
}

function mapColorscale(trace: FullTrace): Colorscale {
  const name = trace['colorscale'];
  const reverse = trace['reversescale'] === true;
  const input = Array.isArray(name)
    ? name
    : (getColorscale(typeof name === 'string' ? name : 'Viridis') ?? [
        [0, '#440154'],
        [1, '#fde725'],
      ]);
  const scale: Colorscale = input.flatMap((row) => {
    if (!Array.isArray(row) || typeof row[0] !== 'number' || typeof row[1] !== 'string') return [];
    const color = toRGBA(row[1]);
    if (!color) return [];
    const position = reverse ? 1 - row[0] : row[0];
    const stop = Number.isFinite(position) ? Math.max(0, Math.min(1, position)) : 0;
    return [[stop, color] as const];
  });
  return scale.length ? scale : [[0, [0.12, 0.36, 0.72, 1]]];
}

export function mapColorMapping(trace: FullTrace, layout: FullLayout, cmin: number, cmax: number) {
  const id = trace['coloraxis'];
  if (typeof id === 'string') {
    const axis = layout[id];
    const mapping = resolveColorMapping({ color: [cmin, cmax], coloraxis: id }, layout);
    if (mapping && isPlainObject(axis)) {
      const { colorscale, reversescale, cmin, cmax } = mapping;
      const scale: Colorscale = reversescale
        ? colorscale.map(([stop, color]) => [1 - stop, color] as const).reverse()
        : colorscale;
      return { cmin, cmax, scale, owner: axis, coloraxis: id };
    }
  }
  return { cmin, cmax, scale: mapColorscale(trace), owner: trace };
}

export function mapColorbar(mapping: ReturnType<typeof mapColorMapping>): ColorbarSpec | null {
  const { owner, scale, cmin, cmax, coloraxis } = mapping;
  const attributes = owner['colorbar'];
  if (owner['showscale'] !== true || !isPlainObject(attributes) || cmin > cmax) return null;
  const colorscale =
    cmin === cmax
      ? [[0, rgbaToCss(sampleColorscale(scale, 128 / 255))] as const]
      : scale.map(([stop, color]) => [stop, rgbaToCss(color)] as const);
  return { colorscale, cmin, cmax, attributes, ...(coloraxis ? { coloraxis } : {}) };
}
