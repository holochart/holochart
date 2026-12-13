import { expect, it, vi } from 'vitest';
import * as worker from '../worker/link-index-client.ts';
import { linkIndices, linkIndexForHover } from './link-index.ts';
import {
  prepareLinkIndexSteps,
  type LinkIndexGrid,
  type LinkIndexInput,
} from './link-index-build.ts';
import { LinkIndexPreparation } from './prepare-link-index.ts';

function frame(x: number): LinkIndexInput {
  return { x: Float64Array.of(x, x + 10), y: Float64Array.of(0, 0), offsets: Uint32Array.of(0, 2) };
}

function packed(geometry: LinkIndexInput) {
  const job = prepareLinkIndexSteps(geometry);
  let step = job.next();
  while (!step.done) step = job.next();
  return step.value;
}

it('keeps one moving-frame request alive and uses its grid for a newer frame', async () => {
  const requests: {
    geometry: LinkIndexInput;
    signal: AbortSignal;
    resolve(grid: LinkIndexGrid | null): void;
  }[] = [];
  const spy = vi
    .spyOn(worker, 'graphLinkIndexInWorker')
    .mockImplementation(
      (geometry, signal) => new Promise((resolve) => requests.push({ geometry, signal, resolve })),
    );
  const preparation = new LinkIndexPreparation();
  try {
    const initial = frame(0);
    preparation.update(initial, true);
    expect(linkIndexForHover(initial, 2, 2)).toBeUndefined();
    await vi.waitFor(() => expect(requests).toHaveLength(1));

    const next = frame(3);
    preparation.update(next, true);
    expect(linkIndexForHover(next, 2, 2)).toBeUndefined();
    expect(requests[0]?.signal.aborted).toBe(false);
    requests[0]!.resolve(packed(initial));
    await vi.waitFor(() =>
      expect([...linkIndexForHover(next, 2, 2)!.near(13, 0, 2, 2)]).toEqual([0]),
    );
    expect(spy).toHaveBeenCalledTimes(1);

    const far = frame(100);
    preparation.update(far, true);
    await vi.waitFor(() => {
      expect(linkIndexForHover(far, 2, 2)).toBeUndefined();
      expect(requests).toHaveLength(2);
    });
    preparation.update(undefined);
    expect(requests[1]?.signal.aborted).toBe(true);
    requests[1]!.resolve(packed(far));
    await Promise.resolve();
    expect(linkIndices.has(far)).toBe(false);
  } finally {
    preparation.update(undefined);
    spy.mockRestore();
  }
});
