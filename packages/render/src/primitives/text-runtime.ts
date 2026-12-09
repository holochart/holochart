import { releaseReplacedTextBuffers } from './text-buffers.ts';

/** Load the engine on each attempt so a failed dependency load can still be retried. */
export async function loadTextRuntime(): Promise<typeof import('troika-three-text')> {
  const engine = await import('troika-three-text');
  class BatchedText extends engine.BatchedText {
    constructor() {
      super();
      releaseReplacedTextBuffers(this.geometry);
    }
  }
  return {
    Text: engine.Text,
    BatchedText,
    configureTextBuilder: engine.configureTextBuilder,
    preloadFont: engine.preloadFont,
  };
}
export { LATIN_REGULAR } from '../fonts/embedded-latin.ts';
