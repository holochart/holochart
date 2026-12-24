import { releaseReplacedTextBuffers } from './text-buffers.ts';

export { FONT_MODULES } from '../fonts/font-modules.ts';
export { loadFontFace } from './text-font-load.ts';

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
    addFont: engine.addFont,
    configureTextBuilder: engine.configureTextBuilder,
    preloadFont: engine.preloadFont,
  };
}
