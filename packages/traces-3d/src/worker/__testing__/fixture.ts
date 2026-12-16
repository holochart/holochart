import { supplyDefaults } from '@mk7s/holochart-core';
import { createChartRegistry, type CalcContext } from '@mk7s/holochart-runtime';
import { isosurface } from '../../isosurface/index.ts';
import { volume } from '../../volume/index.ts';
import { streamtube } from '../../streamtube/index.ts';
import { sceneComponent } from '../../scene/component.ts';

export function field(n = 5, order = 'xyz', descending = false) {
  const len = n * n * n;
  const data = {
    x: new Float32Array(len),
    y: new Float32Array(len),
    z: new Float32Array(len),
    value: new Float32Array(len),
  };
  const axes = ['x', 'y', 'z'] as const;
  for (let at = 0; at < len; at++) {
    for (const axis of axes) {
      const stride = n ** order.indexOf(axis);
      const i = Math.floor(at / stride) % n;
      data[axis][at] = descending ? n - 1 - i : i;
    }
    data.value[at] = data.x[at]! + data.y[at]! * 2 + data.z[at]! * 3;
  }
  return data;
}

export function fixture(
  data: Record<string, unknown> = {},
  layout: Record<string, unknown> = {},
  worker: boolean | 'auto' = false,
) {
  const registry = createChartRegistry().register(isosurface, volume, streamtube, sceneComponent);
  const full = supplyDefaults(
    {
      data: [{ type: 'isosurface', ...(data['type'] === 'streamtube' ? {} : field()), ...data }],
      layout: { template: 'none', ...layout },
      config: { worker },
    },
    registry.core,
  );
  return {
    trace: full.fullData[0]!,
    ctx: {
      fullLayout: full.fullLayout,
      index: 0,
      xaxis: undefined,
      yaxis: undefined,
      worker,
    } as CalcContext,
    registry,
    ...full,
  };
}

export function streamField(n = 5, order = 'xyz', descending = false) {
  const data = field(n, order, descending);
  return {
    x: data.x,
    y: data.y,
    z: data.z,
    u: Float64Array.from(data.x, (x) => 0.1 * x),
    v: Float64Array.from(data.y, (y) => 1 + 0.2 * y),
    w: Float64Array.from(data.z, (z) => 0.05 * z),
    maxdisplayed: 32,
  };
}
