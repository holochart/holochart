import { readdirSync, readFileSync } from 'node:fs';
import type { Browser } from '@playwright/test';
import type { RunResult } from './types.ts';

interface GpuSnapshot {
  pid: number;
  regions: Map<string, number>;
}

/** Linux DRM resident buffer bytes, counted once for each client and device. */
export function residentGpuBytes(descriptors: Iterable<string>): Map<string, number> {
  // https://www.kernel.org/doc/html/latest/gpu/drm-usage-stats.html
  const clients = new Set<string>();
  const totals = new Map<string, number>();
  for (const fdinfo of descriptors) {
    const driver = /^drm-driver:[\t ]*(\S+)/m.exec(fdinfo)?.[1];
    const client = /^drm-client-id:[\t ]*(\d+)/m.exec(fdinfo)?.[1];
    if (!driver || client === undefined) continue;
    const device = /^drm-pdev:[\t ]*(\S+)/m.exec(fdinfo)?.[1] ?? '';
    const identity = `${driver}/${device}/${client}`;
    if (clients.has(identity)) continue;
    clients.add(identity);

    const regions = new Map<string, number>();
    for (const [, kind, region, value, unit] of fdinfo.matchAll(
      /^drm-(resident|memory)-([\w-]+):[\t ]*(\d+)(?:[\t ]+(KiB|MiB))?[\t ]*$/gm,
    )) {
      if (kind === 'memory' && (driver !== 'amdgpu' || regions.has(region!))) continue;
      regions.set(
        region!,
        Number(value) * (unit === 'MiB' ? 2 ** 20 : unit === 'KiB' ? 2 ** 10 : 1),
      );
    }
    for (const [region, bytes] of regions) totals.set(region, (totals.get(region) ?? 0) + bytes);
  }
  return totals;
}

/** The benchmark launches a fresh Chromium process per run. Read that browser's GPU process. */
export async function gpuSnapshot(browser: Browser): Promise<GpuSnapshot | undefined> {
  if (process.platform !== 'linux') return;
  const session = await browser.newBrowserCDPSession().catch(() => undefined);
  if (!session) return;
  try {
    const { processInfo } = await session.send('SystemInfo.getProcessInfo');
    const gpu = processInfo.find(({ type }) => type === 'GPU');
    if (!gpu) return;
    const dir = `/proc/${gpu.id}/fdinfo`;
    const descriptors = readdirSync(dir).flatMap((fd) => {
      try {
        return [readFileSync(`${dir}/${fd}`, 'utf8')];
      } catch {
        // A descriptor may close between the directory listing and the read.
        return [];
      }
    });
    const regions = residentGpuBytes(descriptors);
    if (regions.size) return { pid: gpu.id, regions };
  } catch {
    // Drivers and process sandboxes can omit or restrict these counters.
  } finally {
    await session.detach().catch(() => undefined);
  }
}

export function gpuMemoryBetween(
  before: GpuSnapshot,
  after: GpuSnapshot | undefined,
): RunResult['gpuMemory'] {
  if (after?.pid !== before.pid) return;
  const regions = [...after.regions].flatMap(([region, firstDrawBytes]) => {
    const beforeBytes = before.regions.get(region);
    return beforeBytes === undefined ? [] : [[region, { beforeBytes, firstDrawBytes }] as const];
  });
  if (regions.length) return Object.fromEntries(regions);
}
