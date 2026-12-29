/**
 * Which package each built-in trace type ships in, so an unregistered type can say what to
 * install (backlog S2.4). Core cannot import the trace packages; `@mk7s/holochart`'s tests check
 * this table against what they register (`index.test.ts`, and `geo.test.ts` and `graph.test.ts`
 * for the geo and graph packages).
 */
const TRACE_PACKAGES: Readonly<Record<string, string>> = {
  basic: 'scatter bar pie table quiver',
  stats: 'histogram histogram2d histogram2dcontour box violin splom parcoords parcats',
  sci: 'heatmap image contour contourcarpet carpet scattercarpet scatterpolar barpolar scatterternary',
  finance: 'ohlc candlestick waterfall funnel funnelarea indicator',
  hier: 'sunburst treemap icicle sankey',
  '3d': 'scatter3d surface mesh3d cone bar3d streamtube isosurface volume',
  geo: 'scattergeo choropleth',
  graph: 'graph graph3d chord',
};

/**
 * The packages above that `@mk7s/holochart` does not register (ADR-026, ADR-029), and the import
 * that registers each on top of it.
 */
const ADD_ON_IMPORTS: Readonly<Record<string, string>> = {
  geo: '@mk7s/holochart/geo',
  graph: '@mk7s/holochart/graph',
};

/** The key of {@link TRACE_PACKAGES} whose package has `type`. */
function packageKey(type: string): string | undefined {
  return Object.keys(TRACE_PACKAGES).find((name) =>
    TRACE_PACKAGES[name]!.split(' ').includes(type),
  );
}

/**
 * The npm package that exports the trace module of `type`, or undefined for an unknown type.
 * @internal
 */
export function tracePackage(type: string): string | undefined {
  const name = packageKey(type);
  return name === undefined ? undefined : `@mk7s/holochart-traces-${name}`;
}

/**
 * The import that adds the package of `type` to the full bundle (`'@mk7s/holochart/geo'`,
 * `'@mk7s/holochart/graph'`), for a built-in type the full bundle leaves out; undefined for every
 * other type.
 */
export function traceAddOnImport(type: string): string | undefined {
  return ADD_ON_IMPORTS[packageKey(type) ?? ''];
}

/** The subplot containers of `layout` that the geo package defines: `geo`, `geo2`, … */
const GEO_KEY = /^geo([2-9]|[1-9]\d+)?$/;

/**
 * For a `layout` key that a built-in package defines (`geo` and `geo2` are the geo package's): that
 * package, and the import that adds it to the full bundle when the full bundle leaves it out.
 * Undefined for every other key.
 * @internal
 */
export function layoutKeyPackage(
  key: string,
): { pkg: string; addOn: string | undefined } | undefined {
  return GEO_KEY.test(key)
    ? { pkg: '@mk7s/holochart-traces-geo', addOn: ADD_ON_IMPORTS['geo'] }
    : undefined;
}
