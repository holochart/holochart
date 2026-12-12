import { prepareGraphSignal } from '../worker/shared.ts';
import type { LinkIndexInput } from './link-index-build.ts';
import { linkIndices, useLinkIndex } from './link-index.ts';

/** Prepare the drawn grid in the background. Early hover can still build the native grid. */
export class LinkIndexPreparation {
  #geometry: LinkIndexInput | undefined;
  #abort: AbortController | undefined;

  update(geometry: LinkIndexInput | undefined): void {
    if (this.#geometry === geometry) return;
    this.#abort?.abort();
    this.#abort = undefined;
    this.#geometry = geometry;
    if (!geometry || linkIndices.has(geometry)) return;
    const abort = (this.#abort = new AbortController());
    const work = prepareGraphSignal(abort.signal);
    const { x, y, offsets } = geometry;
    void import('../worker/link-index-client.ts')
      .then(({ graphLinkIndexInWorker }) => {
        work.signal.throwIfAborted();
        return graphLinkIndexInWorker({ x, y, offsets }, work.signal);
      })
      .then((grid) => {
        if (!work.signal.aborted && !linkIndices.has(geometry))
          linkIndices.set(geometry, useLinkIndex(grid, offsets.length - 1));
      })
      .catch((error: unknown) => {
        if (!work.signal.aborted)
          console.warn('[holochart] graph link index preparation failed', error);
      })
      .finally(() => {
        work.end();
        if (this.#abort !== abort) return;
        this.#abort = undefined;
        if (!linkIndices.has(geometry)) this.#geometry = undefined;
      });
  }
}
