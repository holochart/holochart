import {
  attr,
  getColorscale,
  isPlainObject,
  toRGBA,
  type FullTrace,
  type TraceDefaultsContext,
} from '@mk7s/holochart-core';
import { buildColorscaleLUT, sampleColorscale, type Colorscale } from '@mk7s/holochart-render';
import type { ColorbarSpec } from '@mk7s/holochart-runtime';
import {
  colorbarAttributes,
  rgbaToCss,
  supplyColorbarDefaults,
} from '@mk7s/holochart-traces-basic';

export const mapColorbarAttributes = {
  showscale: attr.boolean({
    dflt: true,
    editType: ['colorbars', 'layout'],
    description: 'Show a colorbar for this trace.',
  }),
  colorbar: colorbarAttributes,
};

export function supplyMapColorbarDefaults(coerce: TraceDefaultsContext['coerce']) {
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

export function palette(trace: FullTrace): Uint8Array {
  return buildColorscaleLUT(mapColorscale(trace));
}

export function mapColorbar(trace: FullTrace, cmin: number, cmax: number): ColorbarSpec | null {
  const attributes = trace['colorbar'];
  if (trace['showscale'] !== true || !isPlainObject(attributes) || cmin > cmax) return null;
  const scale = mapColorscale(trace);
  const colorscale =
    cmin === cmax
      ? [[0, rgbaToCss(sampleColorscale(scale, 128 / 255))] as const]
      : scale.map(([stop, color]) => [stop, rgbaToCss(color)] as const);
  return { colorscale, cmin, cmax, attributes };
}
