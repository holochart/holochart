/**
 * What the script-tag build's add-ons need from the main script beyond the public API
 * (ADR-015, ADR-026): the `@internal` exports of core, traces-basic and components that the 3D
 * package, the 2.5D view and the geo package import. The add-on bundles none of these packages; it reads their exports from
 * `window.Holochart` (`scripts/build/iife-split.ts`), so `iife.ts` puts these names there next to
 * the public ones (`bundle-2d.ts`). They are not API: `@mk7s/holochart/global` does not type them,
 * and the ESM bundle does not export them.
 *
 * The add-on's build fails, naming the export, when 3D code imports a name of a shared package
 * that is neither public nor listed here.
 */
export {
  annotationItemAttributes,
  autorange,
  autoType,
  axisCategories,
  coerceContainer,
  coerceItems,
  colorscaleRegistryVersion,
  computeTicks,
  createScale,
  createTickFormatter,
  formatNumber,
  formatValue,
  getIn,
  getNodeAtPath,
  isArrayLike,
  isPlainObject,
  LIT_MATERIAL_TYPES,
  localeOf,
  localize,
  mayContainRichText,
  reducedMotion,
  resolveWithTemplate,
  sanitizeHref,
  richTextLabel,
  richTextToPlain,
  scaledFontSize,
  setIn,
  suggest,
  toNumber,
  warnOnce,
} from '@mk7s/holochart-core';
export {
  calcScatter,
  coloraxisLayoutSchema,
  colorscaleAttributes,
  hasColorscale,
  labelContent,
  mapColor,
  markerColorbar,
  markerStyle,
  numericExtent,
  prepareScatterInteraction,
  resolveColorMapping,
  resolveColorscale,
  rgbaToCss,
  scatterColorbar,
  scatterHoverPoints,
  scatterLegendIcon,
  scatterRenderer,
  scatterSelectPoints,
  supplyColoraxisDefaults,
  supplyColorbarDefaults,
  supplyColorscaleDefaults,
  supplyScatterDefaults,
} from '@mk7s/holochart-traces-basic';
export { axisGeometry, axisPlacement, axisTicks, buildAxesScene } from '@mk7s/holochart-components';

export { createLazyTraceRenderer } from '@mk7s/holochart-runtime/view';
