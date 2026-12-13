import { prepareGraphSignal } from '../worker/shared.ts';
import type { LinkIndexInput } from './link-index-build.ts';
import {
  expandLinkIndex,
  linkIndices,
  movingLinkIndices,
  useLinkIndex,
  type LinkIndex,
} from './link-index.ts';

/** Prepare drawn link grids in the background. Stable frames can build a grid on early hover. */
export class LinkIndexPreparation {
  #geometry: LinkIndexInput | undefined;
  #abort: AbortController | undefined;
  #moving = false;
  #reference?: { geometry: LinkIndexInput; index: LinkIndex };

  update(geometry: LinkIndexInput | undefined, moving = false): void {
    if (this.#geometry === geometry && this.#moving === moving) return;
    const previous = this.#geometry;
    if (previous) movingLinkIndices.delete(previous);
    if (!moving || !this.#moving) {
      this.#abort?.abort();
      this.#abort = undefined;
      const grid = moving && previous ? linkIndices.get(previous) : undefined;
      this.#reference = grid && previous ? { geometry: previous, index: grid } : undefined;
    }
    this.#geometry = geometry;
    this.#moving = moving;
    if (!geometry) return;
    if (moving) {
      movingLinkIndices.set(geometry, (rx, ry) => this.#movingIndex(geometry, rx, ry));
    } else if (!linkIndices.has(geometry)) this.#start(geometry);
  }

  #movingIndex(geometry: LinkIndexInput, rx: number, ry: number): LinkIndex | undefined {
    if (this.#geometry !== geometry) return;
    const exact = linkIndices.get(geometry);
    if (exact) return exact;
    const reference = this.#reference;
    if (reference) {
      const index = expandLinkIndex(reference.geometry, geometry, reference.index, rx, ry);
      if (index) {
        linkIndices.set(geometry, index);
        return index;
      }
    }
    // Keep one snapshot in flight while the layout moves through more frames. Hover scans
    // until it can use a grid, so the pointer still sees the geometry of the displayed frame.
    if (!this.#abort) this.#start(geometry);
  }

  #start(geometry: LinkIndexInput): void {
    const abort = (this.#abort = new AbortController());
    const work = prepareGraphSignal(abort.signal);
    const { x, y, offsets } = geometry;
    void import('../worker/link-index-client.ts')
      .then(({ graphLinkIndexInWorker }) => {
        work.signal.throwIfAborted();
        return graphLinkIndexInWorker({ x, y, offsets }, work.signal);
      })
      .then((grid) => {
        if (work.signal.aborted) return;
        const index =
          (this.#moving ? undefined : linkIndices.get(geometry)) ??
          useLinkIndex(grid, offsets.length - 1);
        linkIndices.set(geometry, index);
        if (this.#moving) this.#reference = { geometry, index };
      })
      .catch((error: unknown) => {
        if (!work.signal.aborted)
          console.warn('[holochart] graph link index preparation failed', error);
      })
      .finally(() => {
        work.end();
        if (this.#abort !== abort) return;
        this.#abort = undefined;
        if (!this.#moving && !linkIndices.has(geometry)) this.#geometry = undefined;
      });
  }
}
