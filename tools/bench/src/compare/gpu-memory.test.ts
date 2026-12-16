import { expect, it } from 'vitest';
import { gpuMemoryBetween, residentGpuBytes } from './gpu-memory.ts';

it('deduplicates shared descriptors and prefers resident counts to AMD aliases', () => {
  const primary = `drm-driver:\tamdgpu
drm-client-id:\t4
drm-pdev:\t0000:03:00.0
drm-total-vram:\t32 MiB
drm-resident-vram:\t10 MiB
drm-memory-vram:\t12 MiB
drm-memory-gtt:\t2 KiB`;
  const secondary = `drm-driver:\tamdgpu
drm-client-id:\t4
drm-pdev:\t0000:17:00.0
drm-resident-vram:\t512
drm-memory-gtt:\t1 KiB
drm-resident-gtt:\t2 KiB`;
  expect(residentGpuBytes([primary, primary, secondary, 'flags:\t02'])).toEqual(
    new Map([
      ['vram', 10 * 2 ** 20 + 512],
      ['gtt', 4 * 2 ** 10],
    ]),
  );
});

it('reports only regions measured before and after first draw in the same GPU process', () => {
  const before = { pid: 2, regions: new Map([['memory', 110]]) };
  const after = {
    pid: 2,
    regions: new Map([
      ['memory', 130],
      ['vram', 200],
    ]),
  };
  expect(gpuMemoryBetween(before, after)).toEqual({
    memory: { beforeBytes: 110, firstDrawBytes: 130 },
  });
  expect(gpuMemoryBetween(before, { ...after, pid: 3 })).toBeUndefined();
  expect(gpuMemoryBetween(before, undefined)).toBeUndefined();
});
