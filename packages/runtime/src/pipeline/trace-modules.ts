import type { AnyFigure, SupplyDefaultsResult } from '@mk7s/holochart-core';
import type { ChartRegistry } from '../registry.ts';

/**
 * Fetch the registry's on-demand modules a figure needs before its defaults
 * (`ChartRegistry.onDemand`). The classic build replaces this module with its loader of trace
 * family scripts.
 */
export function prepareModules(
  registry: ChartRegistry,
  figure: AnyFigure,
  _doc: Document,
): void | Promise<void> {
  return registry.onDemand?.forFigure(registry, figure);
}

/** Fetch the modules only the defaulted figure tells about. Defaults run again after them. */
export function completeModules(
  registry: ChartRegistry,
  full: SupplyDefaultsResult,
): void | Promise<void> {
  return registry.onDemand?.forDefaults(registry, full);
}
