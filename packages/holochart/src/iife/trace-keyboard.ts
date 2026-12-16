import { companion } from './companion.ts';
import type { TraceA11yParts } from '@mk7s/holochart-runtime';

type Builder = (...deps: unknown[]) => TraceA11yParts;
const loader = companion<Record<string, Builder>>('keyboard', 'HolochartKeyboard');

export const provideTraceKeyboard = loader.provide;

export const lazyA11y =
  (part: string, ...deps: unknown[]) =>
  (): Promise<TraceA11yParts> =>
    loader.load().then((builders) => builders[part]!(...deps));

export const gridA11y = /* @__PURE__ */ lazyA11y('grid');
