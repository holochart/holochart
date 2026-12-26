/**
 * @mk7s/holochart-traces-stats — statistical trace types (plan E10, milestone M3): `histogram`,
 * `histogram2d`, `histogram2dcontour`, `box`, `violin`, `parcoords` and `parcats`. Register them like any trace module
 * (`register(...statsTraces)`); the `@mk7s/holochart` bundle registers them for you.
 */
import type { Registrable } from '@mk7s/holochart-runtime';
import { histogram } from './histogram/index.ts';
import { histogram2d } from './histogram2d/index.ts';
import { histogram2dcontour } from './histogram2dcontour/index.ts';
import { box } from './box/index.ts';
import { violin } from './violin/index.ts';
import { splom } from './splom/index.ts';
import { parcoords } from './parcoords/index.ts';
import { parcats } from './parcats/index.ts';
import { ridgeline } from './ridgeline/index.ts';
import { horizon } from './horizon/index.ts';
import { beeswarm } from './beeswarm/index.ts';

export { histogram, histogramAttributes } from './histogram/index.ts';
export type { HistogramCalc } from './histogram/index.ts';

export { histogram2d, histogram2dAttributes } from './histogram2d/index.ts';
export type { Histogram2dCalc, Histogram2dAxisBins } from './histogram2d/index.ts';
export { histogram2dcontour, histogram2dcontourAttributes } from './histogram2dcontour/index.ts';
export type { Histogram2dContourCalc } from './histogram2dcontour/index.ts';

export { box, boxAttributes, boxLayoutAttributes } from './box/index.ts';
export type { BoxCalc } from './box/index.ts';
export { violin, violinAttributes, violinLayoutAttributes } from './violin/index.ts';
export type { ViolinCalc } from './violin/index.ts';
export { parcoords, parcoordsAttributes } from './parcoords/index.ts';
export type { ParcoordsCalc, ParcoordsDimension } from './parcoords/index.ts';
export { parcats, parcatsAttributes } from './parcats/index.ts';
export type { ParcatsCalc } from './parcats/index.ts';
export { splom, splomAttributes } from './splom/index.ts';
export type { SplomCalc } from './splom/index.ts';
export { ridgeline, ridgelineAttributes } from './ridgeline/index.ts';
export type { RidgelineCalc, RidgelineRow } from './ridgeline/index.ts';
export { horizon, horizonAttributes } from './horizon/index.ts';
export type { HorizonCalc, HorizonRow } from './horizon/index.ts';
export {
  beeswarm,
  beeswarmAttributes,
  dodge as beeswarmDodge,
  dodgeSlots as beeswarmDodgeSlots,
} from './beeswarm/index.ts';
export type { BeeswarmCalc, BeeswarmRow, BeeswarmSide } from './beeswarm/index.ts';
export { strip } from './strip/strip.ts';
export type { StripData, StripFigure, StripFigureOptions } from './strip/strip.ts';

// Grid helpers shared with the `heatmap` and `image` traces of @mk7s/holochart-traces-sci (M4):
// the `z` colorscale, cell labels, cell hover text and gap filling.
export {
  cssStops,
  DEFAULT_Z_COLORSCALE,
  recordZExtent,
  supplyZColoraxisDefaults,
  supplyZColorscaleDefaults,
  zColorbar,
  zColorMapping,
  zColorscaleAttributes,
  zDomain,
} from './shared/grid/colorscale.ts';
export type { ZColorMapping } from './shared/grid/colorscale.ts';
export { heatmapLegendIcon } from './shared/grid/presentation.ts';
export { cellTextFont } from './shared/grid/attributes.ts';
export { supplyCellTextDefaults } from './shared/grid/defaults.ts';
export { heatmapRenderOrder } from './shared/grid/presentation.ts';
export { autoCellFontSize, cellLabels, labelFontOf } from './shared/grid/text.ts';
export type { CellText, CellTextGrid } from './shared/grid/text.ts';
export { axisHoverText, cellColor, dataValue, zText } from './shared/grid/hover.ts';
export { fillGaps } from './shared/contour-gaps.ts';
export { fillGapsMaybeAsync, type ContourGapOptions } from './shared/contour/gaps.ts';
export {
  computeContourMaybeAsync,
  type ContourWorkInput,
  type ContourWorkResult,
  type ContourValueStats,
} from './shared/contour/compute.ts';
// The keyboard cell cursor of grid traces, loaded on first use (backlog S2.14).
export { gridA11y } from './a11y-loader.ts';

// The contouring shared by `histogram2dcontour` and the `contour` trace of
// @mk7s/holochart-traces-sci (M4, E11.2): attributes, defaults, contouring (levels, constraints,
// gap masks), colors, colorbar, legend glyph and the renderer.
export { contourAttributes as contourCommonAttributes } from './shared/contour/attributes.ts';
export { supplyContourDefaults } from './shared/contour/defaults.ts';
export type { ContourStyleOptions } from './shared/contour/defaults.ts';
export {
  contourField,
  emptyContourField,
  levelsOf as contourLevelsOf,
} from './shared/contour/field.ts';
export type {
  ContourBounds,
  ContourConstraint,
  ContourField,
  ContourFieldGrid,
} from './shared/contour/field.ts';
export { createContourRenderer } from './shared/contour/renderer.ts';
export { levelText as contourLevelText } from './shared/contour/level-text.ts';
export type {
  ContourAxisGrid,
  ContourCalc,
  ContourRendererOptions,
} from './shared/contour/plot.ts';
export {
  contourColorbar,
  contourLegendIcon,
  contourMapping,
  isConstraint as isConstraintContour,
} from './shared/contour/style.ts';
export { presenceField as contourPresenceField } from './shared/contour-mask.ts';
export type { ContourLevels, ContourPath, ContourRegion } from './shared/contour.ts';

/** Every statistical trace module, for `register(...statsTraces)`. */
export const statsTraces: readonly Registrable[] = [
  histogram,
  histogram2d,
  histogram2dcontour,
  box,
  violin,
  splom,
  parcoords,
  parcats,
];

/**
 * The distribution traces of backlog V3-C2, `ridgeline`, `horizon` and `beeswarm`, for
 * `register(...tracesDistributions)`. Not in {@link statsTraces} and not in the `@mk7s/holochart`
 * bundle: import `@mk7s/holochart/distributions` to add them to it.
 */
export const tracesDistributions: readonly Registrable[] = [ridgeline, horizon, beeswarm];

/**
 * Figure input types of this package's traces (backlog S1.6): one per trace type (`BoxTrace`, …) and
 * their union, generated from the attribute schemas by `tools/schema-gen`.
 */
export type * from './generated/traces.ts';

export { setStatsWorkerUrl } from './worker/shared.ts';

// Pure cell grids shared with heatmap/contour, including standalone worker preparation.
export {
  MAX_CELLS as CELL_GRID_LIMIT,
  calcHeatmapGrid as calcCellGrid,
  emptyHeatmapCalc as emptyCellGrid,
  cleanZ as cleanCellValue,
  distinctValues as distinctCellValues,
  makeBoundArray as cellBoundArray,
  isEvenlySpaced as evenlySpacedCells,
  alignedCoordinates as alignCellCoordinates,
  heatmapZStats as cellValueStats,
  recordHeatmapZStats as recordCellValueStats,
} from './shared/grid/calc.ts';
export type {
  HeatmapCalc as CellGrid,
  HeatmapAxisCells as CellGridAxis,
  HeatmapSmoothing as CellGridSmoothing,
  HeatmapCalcOptions as CellGridOptions,
  BoundOptions as CellBoundOptions,
  HeatmapZStats as CellValueStats,
} from './shared/grid/calc.ts';

export { contourGridPoints } from './shared/grid/calc.ts';
export { prepareContourMaybeAsync, type ContourGridResult } from './shared/contour/grid.ts';
