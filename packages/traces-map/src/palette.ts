import {
  getIn,
  isArrayLike,
  isPlainObject,
  type Children,
  type FullLayout,
  type FullTrace,
  type LayoutDefaultsContext,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import type { Colorscale } from '@mk7s/holochart-render';
import type { LegendIconContext } from '@mk7s/holochart-runtime';
import {
  coloraxisLayoutSchema,
  colorscaleAttributes,
  markerColorbar,
  numericExtent,
  resolveColorMapping,
  supplyColorscaleDefaults,
} from '@mk7s/holochart-traces-basic';
import { mapAttributes, supplyMapLayout } from './layout.ts';
import { densityExtent } from './density-data.ts';

export { mapColor, resolveColorscale } from '@mk7s/holochart-traces-basic';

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
    const id =
      trace.type === 'scattermap' || trace.type === 'scattermapbox'
        ? getIn(trace, 'marker.coloraxis')
        : trace['coloraxis'];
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
      case 'scattermap':
      case 'scattermapbox': {
        const colors = getIn(trace, 'marker.color');
        if (!isArrayLike(colors)) continue;
        extent = numericExtent(colors);
        break;
      }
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

/** Plotly's `z` spelling of the shared colorscale attributes, for a trace colored by its `z`. */
export const mapColorscaleAttributes = /* @__PURE__ */ (() => {
  const { cauto, cmin, cmax, cmid, ...shared } = colorscaleAttributes({
    colorAttr: 'z',
    showscale: true,
    showscaleDflt: true,
    coloraxis: true,
  });
  const bound = (spec: typeof cmin, end: string) => ({
    ...spec,
    editType: ['style', 'layout'] as const,
    description: `Value at the ${end} of the colorscale. Used on its own, the other end follows the data.`,
  });
  return {
    ...shared,
    zauto: {
      ...cauto,
      description: 'Take the color range from the data. Defaults to false with `zmin` or `zmax`.',
    },
    zmin: bound(cmin, 'bottom'),
    zmax: bound(cmax, 'top'),
    zmid: { ...cmid, description: 'With `zauto`, center the color range on this value.' },
  };
})();

const Z_NAMES: Readonly<Record<string, string>> = {
  cauto: 'zauto',
  cmin: 'zmin',
  cmax: 'zmax',
  cmid: 'zmid',
};

export function supplyMapColorscaleDefaults(
  input: Readonly<Record<string, unknown>>,
  coerce: TraceDefaultsContext['coerce'],
) {
  // Plotly wants both bounds before it leaves the automatic range. Holochart also takes one.
  const bounded = [input['zmin'], input['zmax']].some(Number.isFinite);
  supplyColorscaleDefaults(
    { ...input, cmin: undefined },
    (path, fallback) => coerce(Z_NAMES[path] ?? path, path === 'cauto' ? !bounded : fallback),
    '',
    { inTrace: true, showscale: true },
  );
}

export function orderedScale(colorscale: Colorscale, reverse: boolean): Colorscale {
  return reverse
    ? colorscale.map(([stop, color]) => [1 - stop, color] as const).reverse()
    : colorscale;
}

/** The trace's colorscale attributes under the names that the shared color helpers read. */
function colorContainer(trace: FullTrace, extent: readonly [number, number]) {
  return {
    ...trace,
    color: extent,
    cauto: trace['zauto'],
    cmin: trace['zmin'],
    cmax: trace['zmax'],
    cmid: trace['zmid'],
  };
}

/** The mapping from `z` to colors, over `extent` when the range is automatic. */
export function mapColorMapping(
  trace: FullTrace,
  layout: FullLayout,
  extent: readonly [number, number],
): ReturnType<typeof resolveColorMapping> {
  return resolveColorMapping(colorContainer(trace, extent), layout);
}

export function mapColorbar(
  trace: FullTrace,
  layout: FullLayout,
  extent: readonly [number, number],
) {
  return markerColorbar({ ...trace, marker: colorContainer(trace, extent) }, layout);
}

export const scatterMapColorbar = (trace: FullTrace, { fullLayout }: LegendIconContext) =>
  markerColorbar(trace, fullLayout);
