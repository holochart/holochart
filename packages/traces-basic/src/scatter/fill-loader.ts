import { lazyCode } from '../shared/lazy-code.ts';

const fill = /* @__PURE__ */ lazyCode(() => import('./fill-trace.ts'));

export function scatterFill() {
  return fill.code;
}

export function loadScatterFill(): Promise<unknown> | undefined {
  return fill.code ? undefined : fill.load();
}
