import { createLatestQueue } from '@mk7s/holochart-runtime';

export interface DensityRead {
  readonly x: number;
  readonly y: number;
  readonly frame: string;
  readonly refresh: () => void;
}

export interface DensityCount {
  readonly count: number;
  readonly limited: boolean;
}

function sameBin(a: DensityRead | undefined, b: DensityRead): boolean {
  return a?.frame === b.frame && a.x === b.x && a.y === b.y;
}

/** A single read in flight, a single replacement, and a one-bin cache for rehover. */
export function createDensityReader(
  read: (request: DensityRead) => Promise<DensityCount | undefined>,
) {
  let pending: DensityRead | undefined;
  let completed: DensityRead | undefined;
  let count: DensityCount | undefined;
  const queue = createLatestQueue(read, (result, request) => {
    if (pending !== request) return;
    pending = undefined;
    completed = request;
    count = result;
    if (count) request.refresh();
  });
  return {
    get(request: DensityRead): DensityCount | undefined {
      if (sameBin(completed, request)) {
        if (pending) {
          pending = undefined;
          queue.cancel();
        }
        return count;
      }
      if (!sameBin(pending, request)) {
        pending = request;
        queue.push(request);
      }
      return undefined;
    },
    cancel(): void {
      pending = completed = count = undefined;
      queue.cancel();
    },
    dispose(): void {
      pending = completed = count = undefined;
      queue.dispose();
    },
  };
}
