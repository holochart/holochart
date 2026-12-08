/** An opt-in classic script. Only the small element is evaluated until a chart activates. */
import { registerElement } from './element/controller.ts';
import { mountFigure, neededModules } from './element/modules.ts';
import type { IIFEHost } from './iife/host.ts';

const script = document.currentScript as HTMLScriptElement | null;
if (!script?.src) throw new Error('Load holochart-element.iife.min.js as an external script');
const { src, nonce, crossOrigin, referrerPolicy } = script;
const loaded = new Map<string, Promise<void>>();
type Global = typeof import('./index.ts') & { __iife: IIFEHost; tracesGeo?: unknown };
const api = () => (window as unknown as { Holochart?: Global }).Holochart;

function sibling(file: string): Promise<void> {
  const cached = loaded.get(file);
  if (cached) return cached;
  const pending = new Promise<void>((resolve, reject) => {
    const element = document.createElement('script');
    element.src = new URL(file, src).href;
    if (nonce) element.nonce = nonce;
    if (crossOrigin !== null) element.crossOrigin = crossOrigin;
    if (referrerPolicy) element.referrerPolicy = referrerPolicy;
    element.onload = () => resolve();
    element.onerror = () => {
      element.remove();
      reject(new Error(`holo-chart: could not load ${file}`));
    };
    document.head.append(element);
  }).catch((error: unknown) => {
    loaded.delete(file);
    throw error;
  });
  loaded.set(file, pending);
  return pending;
}

registerElement(async (figure) => {
  const needed = neededModules(figure);
  if (!api()) await sibling('holochart.iife.min.js');
  const loaded = api();
  if (loaded?.__iife?.version !== __HOLOCHART_VERSION__)
    throw new Error(
      'holo-chart: the chart element and the classic Holochart runtime must have the same version',
    );
  if (needed.threeD && !loaded.registry.getTrace('scatter3d'))
    await sibling('holochart-3d.iife.min.js');
  if (needed.geo && !loaded.tracesGeo) await sibling('holochart-geo.iife.min.js');
  return mountFigure(loaded, figure, needed.types);
});
