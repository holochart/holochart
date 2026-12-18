import type { AnyFigure } from '@mk7s/holochart-core';
import type { ChartRegistry } from '../registry.ts';

/** Replaced in classic delivery. ESM traces are registered by the caller or its entry point. */
export const prepareTraceModules: (
  registry: ChartRegistry,
  data: AnyFigure['data'],
  doc: Document,
) => void | Promise<void> = () => undefined;
