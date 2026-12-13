import type { PointIndexPreparer } from '@mk7s/holochart-render';

/** Prepare a renderer point source on the shared basic calc worker. @experimental */
export const prepareBasicPointIndex: PointIndexPreparer = async (x, y, signal) => {
  const length = Math.min(x.length, y.length);
  const markerSize = 0;
  const { spatialInWorker } = await import('./client.ts');
  return (await spatialInWorker({ x, y, markerSize, length }, signal)).points;
};
